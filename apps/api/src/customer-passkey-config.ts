export function customerPasskeyConfig(env:NodeJS.ProcessEnv=process.env) {
 const raw=env.CUSTOMER_PASSKEY_ORIGIN?.trim(),rpId=env.CUSTOMER_PASSKEY_RP_ID?.trim().toLowerCase();
 if(!raw||!rpId)return null;
 try{
  const origin=new URL(raw);
  if(origin.origin!==raw||origin.hostname!==rpId||origin.username||origin.password||
     (origin.protocol!=='https:'&&!(origin.protocol==='http:'&&['localhost','127.0.0.1'].includes(origin.hostname)&&env.NODE_ENV!=='production')))return null;
  return {origin:origin.origin,rpId};
 }catch{return null;}
}
