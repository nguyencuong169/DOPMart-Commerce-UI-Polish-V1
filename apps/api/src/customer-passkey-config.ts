export function customerPasskeyConfig(env:NodeJS.ProcessEnv=process.env) {
 const raw=env.CUSTOMER_PASSKEY_ORIGIN?.trim(),rpId=env.CUSTOMER_PASSKEY_RP_ID?.trim().toLowerCase();
 // npm run dev invokes Nest through npm on Windows and Unix. Only that development entry point
 // (or explicit NODE_ENV=development) gets the fixed loopback default, never an arbitrary request origin.
 const localDev=env.NODE_ENV==='development'||(!env.NODE_ENV&&env.npm_lifecycle_event==='dev');
 if(!raw&&!rpId&&localDev)return {origin:'http://localhost:5173',rpId:'localhost'};
 if(!raw||!rpId)return null;
 try{
  const origin=new URL(raw);
  if(origin.origin!==raw||origin.hostname!==rpId||origin.username||origin.password||
     (origin.protocol!=='https:'&&!(origin.protocol==='http:'&&['localhost','127.0.0.1'].includes(origin.hostname)&&env.NODE_ENV!=='production')))return null;
  return {origin:origin.origin,rpId};
 }catch{return null;}
}
