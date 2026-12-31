import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
const lifecycle=vi.hoisted(()=>({mount:[] as (()=>void)[],unmount:[] as (()=>void)[]}));
vi.mock('vue',()=>({onMounted:(fn:()=>void)=>lifecycle.mount.push(fn),onBeforeUnmount:(fn:()=>void)=>lifecycle.unmount.push(fn)}));
import {useVisibleRefresh} from '../src/composables/useVisibleRefresh';
const event=(name:string)=>new Event(name);
function mount(){lifecycle.mount.forEach(fn=>fn())}
function unmount(){lifecycle.unmount.forEach(fn=>fn())}
describe('common visibility refresh lifecycle',()=>{
 beforeEach(()=>{lifecycle.mount.length=lifecycle.unmount.length=0;vi.useFakeTimers();vi.stubGlobal('window',new EventTarget());vi.stubGlobal('document',new EventTarget())});
 afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});
 it('subscribes only on mount, forwards event types and unsubscribes on unmount',()=>{
  const fn=vi.fn();useVisibleRefresh(fn);
  window.dispatchEvent(event('focus'));expect(fn).not.toHaveBeenCalled();
  mount();document.dispatchEvent(event('visibilitychange'));window.dispatchEvent(event('focus'));window.dispatchEvent(event('online'));
  expect(fn.mock.calls.map(c=>c[0].type)).toEqual(['visibilitychange','focus','online']);
  unmount();document.dispatchEvent(event('visibilitychange'));window.dispatchEvent(event('online'));expect(fn).toHaveBeenCalledTimes(3)
 });
 it('routes online to its own callback without duplicate default call',()=>{
  const fn=vi.fn(),online=vi.fn();useVisibleRefresh(fn,{onOnline:online,focus:false});
  mount();window.dispatchEvent(event('focus'));window.dispatchEvent(event('online'));expect(fn).not.toHaveBeenCalled();expect(online).toHaveBeenCalledOnce();
  document.dispatchEvent(event('visibilitychange'));expect(fn).toHaveBeenCalledOnce();unmount();window.dispatchEvent(event('online'));expect(online).toHaveBeenCalledOnce()
 });
 it('keeps optional polling separate and cleans up timer',()=>{
  const fn=vi.fn(),tick=vi.fn();useVisibleRefresh(fn,{online:false,intervalMs:2500,onInterval:tick});mount();
  window.dispatchEvent(event('online'));expect(fn).not.toHaveBeenCalled();
  vi.advanceTimersByTime(5000);expect(tick).toHaveBeenCalledTimes(2);expect(fn).not.toHaveBeenCalled();
  unmount();vi.advanceTimersByTime(5000);expect(tick).toHaveBeenCalledTimes(2)
 });
 it('disabled mode binds no listeners or timer',()=>{
  const fn=vi.fn();useVisibleRefresh(fn,{enabled:false,intervalMs:100});mount();window.dispatchEvent(event('focus'));document.dispatchEvent(event('visibilitychange'));vi.advanceTimersByTime(1000);expect(fn).not.toHaveBeenCalled()
 });
 it('default interval is removed and repeated page mounts do not leak',()=>{
  const a=vi.fn();useVisibleRefresh(a,{intervalMs:1000});mount();vi.advanceTimersByTime(1000);unmount();
  lifecycle.mount.length=lifecycle.unmount.length=0;const b=vi.fn();useVisibleRefresh(b,{intervalMs:1000});mount();window.dispatchEvent(event('focus'));vi.advanceTimersByTime(1000);
  expect(a).toHaveBeenCalledTimes(1);expect(b).toHaveBeenCalledTimes(2);unmount()
 })
});