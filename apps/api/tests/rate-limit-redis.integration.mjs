// Optional real Redis integration. Starts/stops only a private loopback process
// supplied by the QA runner; never connects to an existing/production Redis.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { RedisRateLimiter } from '../src/rate-limit.ts';

assert.equal(process.env.DOP_REDIS_FIXTURE,'1');
assert.ok(process.env.DOP_REDIS_SERVER,'Pass the local redis-server binary for this disposable test');
const socket=createServer();
socket.listen(0,'127.0.0.1');
await once(socket,'listening');
const port=socket.address().port;
await new Promise(resolve=>socket.close(resolve));
const directory=await mkdtemp(join(tmpdir(),'dop-redis-rate-'));
const url='redis://127.0.0.1:'+port;
let child, output='';
async function until(condition,label) {
 for(let i=0;i<200;i++){
  if(condition())return;
  await delay(50);
 }
 throw new Error(label+' timed out: '+output.slice(-1000));
}
async function start(){
 output='';
 child=spawn(process.env.DOP_REDIS_SERVER,['--bind','127.0.0.1','--port',String(port),'--protected-mode','yes','--save','','--appendonly','no','--dir',directory,'--loglevel','notice'],{stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',b=>output+=b);
 child.stderr.on('data',b=>output+=b);
 await until(()=>output.includes('Ready to accept connections'),'Redis startup');
}
async function stop(){
 if(!child)return;
 const proc=child;
 child=undefined;
 if(proc.exitCode===null&&proc.signalCode===null){proc.kill('SIGTERM');await once(proc,'exit');}
}
const a=new RedisRateLimiter(3,60000,'test:distributed',url,50);
const b=new RedisRateLimiter(3,60000,'test:distributed',url,50);
try {
 // No Redis when clients start: local fallback is immediately bounded.
 assert.deepEqual(await a.take('user','startup'),{allowed:true,remaining:2});
 await start();
 await until(()=>a.client?.status==='ready'&&b.client?.status==='ready','Redis connection');
 assert.deepEqual(await a.take('user','account'),{allowed:true,remaining:2});
 assert.deepEqual(await a.take('user','account'),{allowed:true,remaining:1});
 assert.deepEqual(await b.take('user','account'),{allowed:true,remaining:0});
 assert.deepEqual(await b.take('user','account'),{allowed:false,remaining:0});
 // A second API joins near the end of a window started by the first.
 // Shorten only this fixture key so the test need not wait a full minute.
 const key='test:distributed:user:late';
 await a.take('user','late');
 await a.take('user','late');
 assert.equal(await a.client.pexpire(key,600),1);
 assert.deepEqual(await b.take('user','late'),{allowed:true,remaining:0});
 assert.deepEqual(await b.take('user','late'),{allowed:false,remaining:0});
 await delay(750);
 assert.equal(await a.client.exists(key),0);
 assert.deepEqual(await b.take('user','late'),{allowed:true,remaining:2});
 assert.equal(await a.client.get(key),'1');
 // Failover retains the local shadow; a cannot consume three new local tokens.
 await stop();
 await until(()=>a.client.status!=='ready'&&b.client.status!=='ready','Redis disconnect');
 assert.deepEqual(await a.take('user','account'),{allowed:true,remaining:0});
 assert.deepEqual(await a.take('user','account'),{allowed:false,remaining:0});
 // b already observed a shared denial; reconnecting must never grant it one more.
 assert.deepEqual(await b.take('user','account'),{allowed:false,remaining:0});
 await start();
 await until(()=>a.client?.status==='ready'&&b.client?.status==='ready','Redis reconnect');
 assert.deepEqual(await a.take('user','account'),{allowed:false,remaining:0});
 assert.equal((await a.take('user','fresh')).allowed,true);
 assert.equal((await b.take('user','fresh')).allowed,true);
 assert.equal((await b.take('user','fresh')).allowed,true);
 assert.equal((await a.take('user','fresh')).allowed,false);
 // Redis TCP stays open but stops serving commands. Bound command latency and
 // keep the reserved local quota, not an unbounded queued request.
 await a.client.call('CLIENT','PAUSE','3500','ALL');
 const stalledAt=Date.now();
 assert.deepEqual(await a.take('user','paused'),{allowed:true,remaining:2});
 assert.ok(Date.now()-stalledAt<3200,'Redis command timeout must return before the pause ends');
 await delay(Math.max(0,3700-(Date.now()-stalledAt)));
 assert.equal((await a.take('user','paused')).allowed,true);
 console.log('PASS real Redis startup fallback, shared quota on two clients, observed denial retained, outage/reconnect, bounded command timeout');
} finally {
 a.close();b.close();
 await stop();
 await rm(directory,{recursive:true,force:true});
}
