import 'reflect-metadata';
import { basename, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ApiRatePolicy, apiBudgetName, clientIp, UserRateLimiter, AuthRateLimiter, authRateLimitScope, isApiPath, resolveTrustProxy } from './rate-limit';
import { httpCompression } from './http-compression';
import { ApiRequestMetrics } from './request-metrics';
import { decodedPublicPath, publicRasterFile } from './public-file-policy';
import { ProductImageStorage } from './product-image-storage';
import { findProductThumbnail, productThumbnailWidth } from './product-thumbnails';
import { CategoryImageStorage } from './category-image-storage';
import { apiOrigins } from './cors';
import { storefrontHtml } from './storefront-documents';
import { AppModule } from './app.module';
import { applyDatabaseProfile } from './database-profile';
import { PrismaService } from './prisma.service';

async function bootstrap(){
 if (process.argv.includes('--serve-storefront') && !process.env.NODE_ENV) process.env.NODE_ENV = 'production';
 applyDatabaseProfile();
 if (!process.env.DATABASE_URL?.trim()) throw new Error("Configure DATABASE_URL on the DOP Mart API; all storefront and admin features use this connection.");
 const app=await NestFactory.create<NestExpressApplication>(AppModule,new ExpressAdapter(),{abortOnError:false});
 let closeRateLimiter: (()=>void)|undefined;
 try {
 app.disable('x-powered-by');
 const trustProxy = resolveTrustProxy();
 if (trustProxy) app.set('trust proxy', trustProxy);
 if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('Configure JWT_SECRET');
 app.setGlobalPrefix('api');
 const origins = apiOrigins(process.env.CORS_ORIGINS, process.env.NODE_ENV);
 app.enableCors({origin:origins,methods:['GET','POST','PUT','PATCH','DELETE','OPTIONS'],allowedHeaders:['Content-Type','Authorization']});
 app.use(httpCompression());
  const authLimiter=new AuthRateLimiter();
  const ratePolicy=new ApiRatePolicy();
  const metrics=new ApiRequestMetrics();
  const db=app.get(PrismaService);
  const writeLimiter=new UserRateLimiter(900,300,60_000,10_000,process.env.REDIS_URL,
   hash=>db.customerSession.findUnique({where:{hash},select:{customerId:true,expiresAt:true}}),
   sid=>db.staffSession.findUnique({where:{id:sid},select:{staffId:true,expiresAt:true,revokedAt:true,staff:{select:{active:true,role:true}}}}));
  closeRateLimiter=()=>writeLimiter.close();
  const rejectTooMany=(res:any)=>{
   res.setHeader('Retry-After','60');
   return res.status(429).json({code:'RATE_LIMITED',message:'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',retryAfter:60});
  };
  // Coarse process-wide budgets run before JSON parsing or account database work.
  // Keep the latest target/in-flight auth reservation and verified-user Redis
  // limiter below; neither is replaced with the anonymous IP/route policy.
  app.use((req:any,res:any,next:()=>void)=>{
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');
   if(isApiPath(req.path)){
    res.setHeader('Cache-Control','no-store');
    const started=performance.now(), label=apiBudgetName(req.method,req.path);
    let recorded=false;
    const record=(status:number)=>{if(!recorded){recorded=true;metrics.record(label,status,performance.now()-started)}};
    res.once('finish',()=>record(res.statusCode));
    res.once('close',()=>record(res.writableFinished?res.statusCode:499));
    if(!ratePolicy.take(req.method,req.path,clientIp(req)))return rejectTooMany(res);
   }
   next();
  });
  app.useBodyParser('json',{limit:'512kb'});
  app.use((req:any,res:any,next:()=>void)=>{
   if(isApiPath(req.path)){
    // Auth target keys require a parsed bounded body. Preserve existing
    // finish/close reservation semantics and Redis verified-user write limits.
    const authScope = req.method==='POST' ? authRateLimitScope(req.path) : null;
    if(authScope){
     const settle=authLimiter.begin(authScope,req);
     if(!settle)return rejectTooMany(res);
     res.once('finish',()=>settle(res.statusCode));
     res.once('close',()=>settle());
    }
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
 // Serve the exact validated file from the first safe root; a symlink or
 // disallowed runtime entry must never be served in place of bundled artwork.
 const serveRaster=(prefix:string,roots:readonly string[],headers=uploadHeaders)=>{
  app.use((req:any,res:any,next:()=>void)=>{
   if(!req.path.toLowerCase().startsWith(prefix))return next();
   if(!['GET','HEAD'].includes(req.method))return res.sendStatus(404);
   const relative=decodedPublicPath(req.path.slice(prefix.length));
   if(!relative || relative.startsWith('/'))return res.sendStatus(404);
   void (async ()=>{
    for(const root of roots){
     if(!await publicRasterFile(root,req.path.slice(prefix.length)))continue;
     headers(res,relative);
     return res.sendFile(relative,{root,dotfiles:'deny',cacheControl:false},(err:unknown)=>{
      if(err&&!res.headersSent){res.setHeader('Cache-Control','no-store');res.sendStatus(404);}
      else if(err&&!res.destroyed)res.destroy();
     });
    }
    return res.sendStatus(404);
   })().catch(()=>{if(!res.headersSent)res.sendStatus(404);});
  });
 };
 const productImageRoots=new ProductImageStorage().readRoots;
 app.use((req:any,res:any,next:()=>void)=>{
  if ((req.method!=='GET'&&req.method!=='HEAD')||!req.path.startsWith('/uploads/products/')) return next();
  const width=productThumbnailWidth(req.query.w);
  if(!width)return next();
  void findProductThumbnail(productImageRoots,req.path.slice('/uploads/products/'.length),width).then(file=>{
   if(!file)return next();
   res.type('webp');
   res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
   res.setHeader('ETag','\"'+basename(file)+'\"'); // generation-specific validator
   res.setHeader('X-Content-Type-Options','nosniff');
   res.sendFile(file,{cacheControl:false,dotfiles:'allow',lastModified:false},(error:any)=>{
    if(error&&!res.headersSent){res.removeHeader('ETag');res.removeHeader('Cache-Control');res.removeHeader('Content-Type');next();}
    else if(error)res.destroy(error);
   });
  }).catch(()=>next());
 });
 serveRaster('/uploads/products/',productImageRoots);
 serveRaster('/uploads/categories/',[new CategoryImageStorage().root]);
 const contentFolder = [resolve(__dirname,'../../uploads/content'),resolve(__dirname,'../uploads/content')].find(existsSync);
 if(contentFolder)serveRaster('/uploads/content/',[contentFolder],(res)=>res.setHeader('Cache-Control','public, max-age=0, must-revalidate'));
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
 const host=process.env.API_HOST?.trim() || (process.env.NODE_ENV!=='production' && process.env.DOP_DEV_LAN!=='0'?'0.0.0.0':'127.0.0.1');
 const server = await app.listen(Number(process.env.PORT||3000),host);
 server.once('close', () => writeLimiter.close());
 server.keepAliveTimeout = 65_000;
 server.headersTimeout = 66_000;
 server.requestTimeout = 60_000;
 if(process.env.NODE_ENV==='production' && process.env.API_METRICS_LOG!=='false'){
  const timer=setInterval(()=>{const data=metrics.drain();if(Object.keys(data).length)console.log('[DOP Mart API metrics] '+JSON.stringify(data));},60_000);
  timer.unref?.();server.once('close',()=>clearInterval(timer));
 }
 }catch(error){
  closeRateLimiter?.();
  await app.close().catch(()=>{});
  throw error;
 }
}
bootstrap().catch(()=>{console.error('[DOP Mart] API startup failed. Check database readiness, API configuration and port.');process.exitCode=1});
