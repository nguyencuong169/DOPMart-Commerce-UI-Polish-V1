import 'reflect-metadata';
import { basename, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { RateLimiter, clientIp, UserRateLimiter, AuthRateLimiter, authRateLimitScope, isApiPath } from './rate-limit';
import { httpCompression } from './http-compression';
import { ProductImageStorage } from './product-image-storage';
import { CategoryImageStorage } from './category-image-storage';
import { apiOrigins } from './cors';
import { storefrontHtml } from './storefront-documents';
import { AppModule } from './app.module';
import { applyDatabaseProfile } from './database-profile';
import { PrismaService } from './prisma.service';

function resolveTrustProxy(raw?: string): boolean | number {
 const value = (raw ?? '').trim().toLowerCase();
 if (!value || value === 'false' || value === '0') return false;
 if (value === 'true') return 1;
 const hops = Number(value);
 return Number.isSafeInteger(hops) && hops > 0 ? hops : false;
}

const CHECKOUT_OR_PREPAID_POST = /^\/api\/commerce\/(checkout|quote|guest\/(checkout|quote)|group-orders\/[^/]+\/(checkout|quote)|prepaid\/(purchases|claim|claim-preview))\/?$/i;
const UPLOAD_POST = /^\/api\/(commerce\/classifieds\/[^/]+\/images|seller\/products\/(import\/(preview|commit)|[^/]+\/image)|admin\/(products\/import-row|(products|categories)\/[^/]+\/images))\/?$/i;
const SSE_GET = /^\/api\/(commerce\/(notifications\/events|group-orders\/[^/]+\/events)|admin\/notifications\/events)\/?$/i;

async function bootstrap(){
 applyDatabaseProfile();
 if (!process.env.DATABASE_URL?.trim()) throw new Error("Configure DATABASE_URL on the DOP Mart API; all storefront and admin features use this connection.");
 const app=await NestFactory.create<NestExpressApplication>(AppModule);
 app.disable('x-powered-by');
 const trustProxy = resolveTrustProxy(process.env.TRUST_PROXY_HOPS);
 if (trustProxy) app.set('trust proxy', trustProxy);
 app.useBodyParser('json',{limit:'512kb'});
 if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('Configure JWT_SECRET');
 app.setGlobalPrefix('api');
 const origins = apiOrigins(process.env.CORS_ORIGINS, process.env.NODE_ENV);
 app.enableCors({origin:origins,methods:['GET','POST','PUT','PATCH','DELETE','OPTIONS'],allowedHeaders:['Content-Type','Authorization']});
 app.use(httpCompression());
  const authLimiter=new AuthRateLimiter();
  const guestCheckoutLimiter=new RateLimiter(30,60_000,10_000,'reject');
  const checkoutLimiter=new RateLimiter(180,60_000,10_000,'evict');
  const uploadLimiter=new RateLimiter(180,60_000,10_000,'evict');
  const sseLimiter=new RateLimiter(180,60_000,10_000,'evict');
  const db=app.get(PrismaService);
  const writeLimiter=new UserRateLimiter(900,300,60_000,10_000,process.env.REDIS_URL,
   hash=>db.customerSession.findUnique({where:{hash},select:{customerId:true,expiresAt:true}}),
   sid=>db.staffSession.findUnique({where:{id:sid},select:{staffId:true,expiresAt:true,revokedAt:true,staff:{select:{active:true,role:true}}}}));
  const rejectTooMany=(res:any)=>{
   res.setHeader('Retry-After','60');
   return res.status(429).json({message:'Too many requests',retryAfter:60});
  };
  app.use((req:any,res:any,next:()=>void)=>{
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');
   if(isApiPath(req.path)){
    res.setHeader('Cache-Control','no-store');
    // User-Agent is self-declared and also describes legitimate QA/office clients.
    // Enforce verified auth and bounded endpoint/IP/account quotas, not UA hard blocks.
    const ip = clientIp(req);
    const authScope = req.method==='POST' ? authRateLimitScope(req.path) : null;
    if(authScope){
     const settle=authLimiter.begin(authScope,req);
     if(!settle)return rejectTooMany(res);
     res.once('finish',()=>settle(res.statusCode));
     res.once('close',()=>settle());
    }
    if(req.method==='POST'&&/^\/api\/commerce\/guest\/checkout\/?$/i.test(req.path)&&!guestCheckoutLimiter.take(ip))return rejectTooMany(res);
    if(req.method==='POST'&&CHECKOUT_OR_PREPAID_POST.test(req.path)&&!checkoutLimiter.take(ip))return rejectTooMany(res);
    if(req.method==='POST'&&UPLOAD_POST.test(req.path)&&!uploadLimiter.take(ip))return rejectTooMany(res);
    if(req.method==='GET'&&SSE_GET.test(req.path)&&!sseLimiter.take(ip))return rejectTooMany(res);
    if((req.method==='POST'||req.method==='PUT'||req.method==='PATCH'||req.method==='DELETE')){
     (async()=>{
      const r=await writeLimiter.take(req);
      if(!r.allowed)return rejectTooMany(res);
      next();
     })().catch(()=>{
      // Never bypass all limits on an unexpected internal error.
      console.error('rate limiter error');
      res.setHeader('Retry-After','1');
      res.status(503).json({message:'Temporarily unavailable',retryAfter:1});
     });
     return;
    }
   }
   next();
  });
 // Legacy UUID uploads are immutable; stable SKU covers must be requested again.
 const uploadHeaders=(res:any,filePath:string)=>{
  const immutable=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:webp|png|jpe?g)$/i.test(basename(filePath));
  res.setHeader('Cache-Control',basename(filePath).startsWith('cover.')?'no-store':immutable?'public, max-age=604800, immutable':'public, max-age=0, must-revalidate');
 };
 // Existing URLs are stable. Prefer persistent uploads, then read-only bundled/legacy artwork.
 for(const root of new ProductImageStorage().readRoots)
  app.useStaticAssets(root,{prefix:'/uploads/products/',dotfiles:'ignore',setHeaders:uploadHeaders});
 app.useStaticAssets(new CategoryImageStorage().root,{prefix:'/uploads/categories/',setHeaders:uploadHeaders});
 const contentFolder = [resolve(__dirname,'../../uploads/content'),resolve(__dirname,'../uploads/content')].find(existsSync);
 if(contentFolder)app.useStaticAssets(contentFolder,{prefix:'/uploads/content/',maxAge:0});
 // One supported API for both root startup and the workspace. Root startup also
 // serves the built storefront without handing API or upload errors to the SPA.
 if(process.argv.includes('--serve-storefront')){
  const candidates=[
   resolve(__dirname,'../../../../dist'),
   resolve(__dirname,'../../../storefront/dist-dual'),
   resolve(__dirname,'../../../storefront/dist'),
  ];
  const storefront=candidates.find(dir=>existsSync(resolve(dir,'index.html')));
  if(!storefront)throw new Error('Storefront build missing. Run npm run build before npm start.');
  app.use(storefrontHtml(storefront));
  app.useStaticAssets(storefront,{
   index:false,
   setHeaders:(res:any,filePath:string)=>{
    if(/[\\/]assets(?:-v[23])?[\\/]/.test(filePath) && /-[\w-]{8}\.[\w]+$/.test(basename(filePath))){
     res.setHeader('Cache-Control','public, max-age=31536000, immutable');
    }else if(!filePath.endsWith('.html')){
     res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
    }
   },
  });
 }
 app.enableShutdownHooks();
 const config=new DocumentBuilder().setTitle('DOP Mart API').setVersion('18.0.0').addBearerAuth().build();
 if(process.env.NODE_ENV!=='production'||process.env.ENABLE_SWAGGER==='true')SwaggerModule.setup('docs',app,SwaggerModule.createDocument(app,config));
 const server = await app.listen(Number(process.env.PORT||3000),'0.0.0.0');
 server.once('close', () => writeLimiter.close());
 server.keepAliveTimeout = 65_000;
 server.headersTimeout = 66_000;
 server.requestTimeout = 60_000;
}
bootstrap().catch(e=>{console.error(e);process.exitCode=1});
