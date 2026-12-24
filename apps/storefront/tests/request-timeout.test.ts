import {afterEach,describe,expect,it,vi} from 'vitest';
import {withTimeoutSignal} from '../../request-timeout';
import {request} from '../src/services/customer';
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});
describe('request deadlines',()=>{
 it('preserves external abort reason and cancels its timer',()=>{
  vi.useFakeTimers();
  const external=new AbortController();
  const {signal,cleanup}=withTimeoutSignal(external.signal,100);
  const reason=new Error('superseded');
  external.abort(reason);
  expect(signal.reason).toBe(reason);
  cleanup();
  expect(vi.getTimerCount()).toBe(0);
 });
 it('times out and cleans up',()=>{
  vi.useFakeTimers();
  const {signal,cleanup}=withTimeoutSignal(undefined,10);
  vi.advanceTimersByTime(11);
  expect(signal.aborted).toBe(true);
  expect(signal.reason.name).toBe('TimeoutError');
  cleanup();
 });
 it('keeps cancellation through response body parsing, not just headers',async()=>{
  const external=new AbortController();
  let started!:()=>void;
  const fetching=new Promise<void>(resolve=>{started=resolve});
  vi.stubGlobal('fetch',vi.fn(async(_url:string, init:RequestInit)=>{
   const signal=init.signal!;
   const stream=new ReadableStream({start(controller){
    signal.addEventListener('abort',()=>controller.error(signal.reason),{once:true});
    started();
   }});
   return new Response(stream,{status:200,headers:{'Content-Type':'application/json'}});
  }));
  const result=request('/products','GET',undefined,external.signal);
  const verification=expect(result).rejects.toMatchObject({name:'AbortError'});
  await fetching;
  external.abort();
  await verification;
 });
});
