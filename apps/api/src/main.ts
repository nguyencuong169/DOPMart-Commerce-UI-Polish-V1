import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { RateLimiter } from './rate-limit';
import { AppModule } from './app.module';
import { resolve } from 'node:path';
function stripLegacyImageData(value:any):any {
 if(Array.isArray(value)){for(const item of value)stripLegacyImageData(item);return value;}
 if(value&&typeof value==='object'&&!(value instanceof Date)){
  delete value.imageData;
  for(const item of Object.values(value))stripLegacyImageData(item);
 }
 return value;
}
async function bootstrap(){
 const app=await NestFactory.create<NestExpressApplication>(AppModule);
 app.use((req:any,res:any,next:()=>void)=>{const json=res.json.bind(res);res.json=(body:any)=>json(stripLegacyImageData(body));next();});
 app.useBodyParser('json',{limit:'512kb'});
 if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('Configure JWT_SECRET');
 app.setGlobalPrefix('api');
 const origins=(process.env.CORS_ORIGINS||'http://localhost:5173,http://localhost:5174').split(',').map(s=>s.trim()).filter(Boolean);
 if(origins.includes('*'))throw new Error('Wildcard CORS is not allowed');
 app.enableCors({origin:origins,methods:['GET','POST','PUT','PATCH','DELETE','OPTIONS'],allowedHeaders:['Content-Type','Authorization']});
 const limiter=new RateLimiter();
 app.use((req:any,res:any,next:()=>void)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');
  if(req.path.startsWith('/api/'))res.setHeader('Cache-Control','no-store');
  if(req.method==='POST'&&/^\/api\/(auth\/(login|refresh)|customer\/(login|register))\/?$/i.test(req.path)&&!limiter.take(req.socket.remoteAddress||'unknown')){res.setHeader('Retry-After','60');return res.status(429).json({message:'Too many requests'});}
  next();
 });
 const productImageRoot=resolve(process.env.PRODUCT_IMAGES_ROOT||'uploads/products');
 app.useStaticAssets(productImageRoot,{prefix:'/uploads/products/'});
 app.enableShutdownHooks();
 const config=new DocumentBuilder().setTitle('DOP Mart API').setVersion('18.0.0').addBearerAuth().build();
 if(process.env.NODE_ENV!=='production'||process.env.ENABLE_SWAGGER==='true')SwaggerModule.setup('docs',app,SwaggerModule.createDocument(app,config));
  await app.listen(Number(process.env.PORT||3000),'0.0.0.0');
}
bootstrap().catch(e=>{console.error(e);process.exitCode=1});
