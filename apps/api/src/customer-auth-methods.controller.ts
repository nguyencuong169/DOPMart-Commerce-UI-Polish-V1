import { BadRequestException, Body, ConflictException, ForbiddenException, Controller, Get, Headers, HttpException, HttpStatus, NotFoundException, Post, UnauthorizedException } from '@nestjs/common';
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticationResponseJSON, type RegistrationResponseJSON, type AuthenticatorTransport } from '@simplewebauthn/server';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';
import { digest, randomToken, verifyPasswordAsync, PasswordWorkBusy } from './security';
import { customerPasskeyConfig } from './customer-passkey-config';
import { isGuestCustomer } from './guest-checkout';

const CHALLENGE_TTL=5*60_000;
const idPattern=/^[A-Za-z0-9_-]{43}$/;
const credentialPattern=/^[A-Za-z0-9_-]{1,2048}$/;
const transportsAllowed=new Set(['ble','cable','hybrid','internal','nfc','smart-card','usb']);
const invalid=()=>new UnauthorizedException('Không xác thực được. Vui lòng thử lại.');
const ceremonyError=()=>new BadRequestException('Xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.');
type Owner={customerId:string;sessionHash:string};
type Purpose='passkey-register'|'passkey-login';

function config(){const c=customerPasskeyConfig();if(!c)throw new NotFoundException('Passkey chưa được bật.');return c;}
function text(v:unknown,max:number){if(typeof v!=='string'||!v.trim()||v.length>max)throw new BadRequestException('Thông tin không hợp lệ.');return v.trim();}
function response<T>(v:unknown):T{
 if(!v||typeof v!=='object'||!('id' in v)||typeof v.id!=='string'||!credentialPattern.test(v.id))throw invalid();
 return v as T;
}
async function authenticatePassword(password:unknown,hash:string|null){
 try{if(!await verifyPasswordAsync(text(password,128),hash))throw new ForbiddenException('Mật khẩu chưa đúng.');}
 catch(e){if(e instanceof PasswordWorkBusy)throw new HttpException('Bạn thao tác quá nhanh.',HttpStatus.TOO_MANY_REQUESTS);throw e;}
}

@Controller('customer/auth-methods')
export class CustomerAuthMethodsController {
 constructor(private readonly db:PrismaService){}
 @Get() methods(){const config=customerPasskeyConfig();return {passkey:Boolean(config),origin:config?.origin??null};}
 private async owner(header:string|undefined):Promise<Owner>{
  const token=header?.startsWith('Bearer ')?header.slice(7):'';
  if(!idPattern.test(token))throw invalid();
  const sessionHash=digest(token);
  const session=await this.db.customerSession.findUnique({where:{hash:sessionHash}});
  if(!session||session.expiresAt<=new Date()||isGuestCustomer(session.customerId))throw invalid();
  return {customerId:session.customerId,sessionHash};
 }
 private async reauth(header:string|undefined,password:unknown){
  const owner=await this.owner(header),c=await this.db.customer.findUnique({where:{id:owner.customerId}});
  if(!c)throw invalid();await authenticatePassword(password,c.passwordHash);
  return {owner,c};
 }
 private async challenge(purpose:Purpose,challenge:string,owner?:Owner,context?:Prisma.InputJsonValue){
  const requestId=randomToken(),now=new Date();
  await this.db.customerAuthChallenge.deleteMany({where:{expiresAt:{lte:now}}});
  await this.db.customerAuthChallenge.create({data:{id:digest(requestId),purpose,challenge,customerId:owner?.customerId,sessionHash:owner?.sessionHash,context,expiresAt:new Date(now.getTime()+CHALLENGE_TTL)}});
  return requestId;
 }
 private async consume(requestId:unknown,purpose:Purpose,owner?:Owner){
  if(typeof requestId!=='string'||!idPattern.test(requestId))throw ceremonyError();
  const where={id:digest(requestId),purpose,customerId:owner?.customerId??null,sessionHash:owner?.sessionHash??null,expiresAt:{gt:new Date()}};
  const row=await this.db.customerAuthChallenge.findFirst({where});
  if(!row||(await this.db.customerAuthChallenge.deleteMany({where})).count!==1)throw ceremonyError();
  return row;
 }
 @Get('passkeys') async list(@Headers('authorization') h?:string){
  const {rpId}=config(),owner=await this.owner(h);
  return this.db.customerPasskey.findMany({where:{customerId:owner.customerId,rpId},select:{id:true,label:true,createdAt:true,lastUsedAt:true},orderBy:{createdAt:'desc'}});
 }
 @Post('passkeys/enroll/options') async enrollOptions(@Headers('authorization') h:string|undefined,@Body() b:{password?:unknown;label?:unknown}){
  const c=config(),{owner,c:customer}=await this.reauth(h,b?.password);
  const label=text(b?.label,80);
  const existing=await this.db.customerPasskey.findMany({where:{customerId:owner.customerId,rpId:c.rpId},select:{id:true}});
  if(existing.length>=10)throw new ConflictException('Tối đa 10 passkey.');
  const options=await generateRegistrationOptions({rpName:'DOP Mart',rpID:c.rpId,userID:new TextEncoder().encode(customer.id),userName:customer.email,userDisplayName:customer.name,attestationType:'none',authenticatorSelection:{residentKey:'required',userVerification:'required'},excludeCredentials:existing.map(x=>({id:x.id}))});
  return {options,requestId:await this.challenge('passkey-register',options.challenge,owner,{label,rpId:c.rpId,origin:c.origin})};
 }
 @Post('passkeys/enroll/verify') async enrollVerify(@Headers('authorization') h:string|undefined,@Body() b:{requestId?:unknown;response?:unknown}){
  const c=config(),owner=await this.owner(h),row=await this.consume(b?.requestId,'passkey-register',owner);
  const context=row.context as {label:string;rpId:string;origin:string};
  if(context?.rpId!==c.rpId||context.origin!==c.origin)throw ceremonyError();
  let r:RegistrationResponseJSON;try{r=response<RegistrationResponseJSON>(b?.response);}catch{throw ceremonyError();}
  let result:Awaited<ReturnType<typeof verifyRegistrationResponse>>;
  try{result=await verifyRegistrationResponse({response:r,expectedChallenge:row.challenge,expectedOrigin:c.origin,expectedRPID:c.rpId,requireUserVerification:true});}catch{throw ceremonyError();}
  if(!result.verified)throw ceremonyError();
  const credential=result.registrationInfo.credential;
  try{
   return await this.db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM "Customer" WHERE id=${owner.customerId} FOR UPDATE`;
    const session=await tx.customerSession.findUnique({where:{hash:owner.sessionHash}});
    if(!session||session.customerId!==owner.customerId||session.expiresAt<=new Date())throw invalid();
    if(await tx.customerPasskey.count({where:{customerId:owner.customerId,rpId:c.rpId}})>=10)throw new ConflictException('Tối đa 10 passkey.');
    return tx.customerPasskey.create({data:{id:credential.id,customerId:owner.customerId,rpId:c.rpId,publicKey:Buffer.from(credential.publicKey),counter:BigInt(credential.counter),transports:(credential.transports??[]).filter(t=>transportsAllowed.has(t)),label:context.label},select:{id:true,label:true,createdAt:true,lastUsedAt:true}});
   });
  }catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002')throw new ConflictException('Passkey này đã được đăng ký.');throw e;}
 }
 @Post('passkeys/login/options') async loginOptions(){
  const c=config();
  const options=await generateAuthenticationOptions({rpID:c.rpId,userVerification:'required'});
  return {options,requestId:await this.challenge('passkey-login',options.challenge,undefined,{rpId:c.rpId,origin:c.origin})};
 }
 @Post('passkeys/login/verify') async loginVerify(@Body() b:{requestId?:unknown;response?:unknown}){
  const c=config(),row=await this.consume(b?.requestId,'passkey-login'),context=row.context as {rpId:string;origin:string};
  if(context?.rpId!==c.rpId||context.origin!==c.origin)throw invalid();
  const r=response<AuthenticationResponseJSON>(b?.response);
  const saved=await this.db.customerPasskey.findUnique({where:{id:r.id}});
  if(!saved||saved.rpId!==c.rpId||isGuestCustomer(saved.customerId)||r.response?.userHandle!==Buffer.from(saved.customerId).toString('base64url'))throw invalid();
  let verified:Awaited<ReturnType<typeof verifyAuthenticationResponse>>;
  try{verified=await verifyAuthenticationResponse({response:r,expectedChallenge:row.challenge,expectedOrigin:c.origin,expectedRPID:c.rpId,requireUserVerification:true,credential:{id:saved.id,publicKey:new Uint8Array(saved.publicKey),counter:Number(saved.counter),transports:saved.transports as AuthenticatorTransport[]}});}catch{throw invalid();}
  if(!verified.verified||!verified.authenticationInfo.userVerified||verified.authenticationInfo.credentialID!==saved.id)throw invalid();
  const token=randomToken();
  await this.db.$transaction(async tx=>{
   const updated=await tx.customerPasskey.updateMany({where:{id:saved.id,customerId:saved.customerId,rpId:c.rpId,counter:saved.counter},data:{counter:BigInt(verified.authenticationInfo.newCounter),lastUsedAt:new Date()}});
   if(updated.count!==1)throw invalid();
   await tx.customerSession.create({data:{hash:digest(token),customerId:saved.customerId,expiresAt:new Date(Date.now()+86400000)}});
  });
  return {token};
 }
 @Post('passkeys/revoke') async revoke(@Headers('authorization') h:string|undefined,@Body() b:{id?:unknown;password?:unknown}){
  const {rpId}=config(),{owner}=await this.reauth(h,b?.password);
  const id=text(b?.id,2048);
  if((await this.db.customerPasskey.deleteMany({where:{id,customerId:owner.customerId,rpId}})).count!==1)throw new NotFoundException('Passkey không tồn tại.');
  return {ok:true};
 }

}
