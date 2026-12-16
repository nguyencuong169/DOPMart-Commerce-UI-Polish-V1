import 'reflect-metadata';
import { extname, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response, NextFunction } from 'express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { RateLimiter } from './rate-limit';
import { ProductImageStorage } from './product-image-storage';
import { CategoryImageStorage } from './category-image-storage';
import { apiOrigins } from './cors';
import { AppModule } from './app.module';
async function bootstrap(){
 if (!process.env.DATABASE_URL?.trim()) throw new Error("Configure DATABASE_URL on the DOP Mart API; all storefront and admin features use this connection.");
 const app=await NestFactory.create<NestExpressApplication>(AppModule);
 app.useBodyParser('json',{limit:'512kb'});
 if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('Configure JWT_SECRET');
 app.setGlobalPrefix('api');
 const origins = apiOrigins(process.env.CORS_ORIGINS, process.env.NODE_ENV);
 app.enableCors({origin:origins,methods:['GET','POST','PUT','PATCH','DELETE','OPTIONS'],allowedHeaders:['Content-Type','Authorization']});
 const limiter=new RateLimiter();
 app.use((req:any,res:any,next:()=>void)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');
  if(req.path.startsWith('/api/'))res.setHeader('Cache-Control','no-store');
  if(req.method==='POST'&&/^\/api\/(auth\/(login|refresh)|customer\/(login|register))\/?$/i.test(req.path)&&!limiter.take(req.socket.remoteAddress||'unknown')){res.setHeader('Retry-After','60');return res.status(429).json({message:'Too many requests'});}
  next();
 });
 app.useStaticAssets(new ProductImageStorage().root,{prefix:'/uploads/products/',dotfiles:'ignore'});
 app.useStaticAssets(new CategoryImageStorage().root,{prefix:'/uploads/categories/'});
 const contentFolder = [resolve(__dirname,'../../uploads/content'),resolve(__dirname,'../uploads/content')].find(existsSync);
 if(contentFolder)app.useStaticAssets(contentFolder,{prefix:'/uploads/content/'});
 // One supported API for both root startup and the workspace. Root startup also
 // serves the built storefront without handing API or upload errors to the SPA.
 if(process.argv.includes('--serve-storefront')){
  const candidates=[
   resolve(__dirname,'../../../storefront/dist'),
   resolve(__dirname,'../../../../dist'),
  ];
  const storefront=candidates.find(dir=>existsSync(resolve(dir,'index.html')));
  if(!storefront)throw new Error('Storefront build missing. Run npm run build before npm start.');
  app.useStaticAssets(storefront,{index:false});
  const entry=resolve(storefront,'index.html');
  app.use((req:Request,res:Response,next:NextFunction)=>{
   if((req.method!=='GET'&&req.method!=='HEAD')||
      /^\/(?:api|uploads|docs(?:-json|-yaml)?|assets)(?:\/|$)/i.test(req.path)||
      extname(req.path)||
      !req.accepts('html'))return next();
   res.sendFile(entry,{headers:{'Cache-Control':'no-cache'}},error=>{if(error)next(error)});
  });
 }
 app.enableShutdownHooks();
 const config=new DocumentBuilder().setTitle('DOP Mart API').setVersion('18.0.0').addBearerAuth().build();
 if(process.env.NODE_ENV!=='production'||process.env.ENABLE_SWAGGER==='true')SwaggerModule.setup('docs',app,SwaggerModule.createDocument(app,config));
  await app.listen(Number(process.env.PORT||3000),'0.0.0.0');
}
bootstrap().catch(e=>{console.error(e);process.exitCode=1});
