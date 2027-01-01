import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';

const styles=readFileSync(new URL('../src/assets/styles/design-tokens.css',import.meta.url),'utf8');
const tokens=new Map([...styles.matchAll(/(--[\w-]+)\s*:\s*(#[\da-f]{3,6}|var\(--[\w-]+\))\s*;/gi)].map(m=>[m[1],m[2]]));
function tokenColor(name:string):string {
  const value=tokens.get(name);
  if(!value) throw new Error('Missing color token '+name);
  return value.startsWith('var(')?tokenColor(value.slice(4,-1)):value;
}
function luminance(hex:string){
  const raw=hex.slice(1);
  const full=raw.length===3?[...raw].map(ch=>ch+ch).join(''):raw;
  const rgb=[0,2,4].map(i=>parseInt(full.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
function contrast(a:string,b:string){
  const values=[luminance(tokenColor(a)),luminance(tokenColor(b))].sort((x,y)=>y-x);
  return (values[0]+.05)/(values[1]+.05);
}
describe('V2.35 commerce palette',()=>{
  it.each([
    ['--commerce-action','--commerce-paper'],
    ['--commerce-action','--commerce-neutral'],
    ['--commerce-disabled-ink','--commerce-disabled-bg'],
    ['--commerce-status-warning','--commerce-status-warning-bg'],
    ['--commerce-status-info','--commerce-status-info-bg'],
    ['--commerce-success','--commerce-success-bg'],
  ])('%s stays readable on %s',(ink,bg)=>{
    expect(contrast(ink,bg)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(['--commerce-action-hover','--commerce-focus','--error','--cta-primary-bg','--cta-secondary-text','--v1-brand','--v1-gift-ruby-deep','--v1-gift-ruby-light'])('%s uses the V1 cart red',(name)=>{
    expect(tokenColor(name)).toBe(tokenColor('--commerce-action'));
  });
  it.each(['--commerce-field-line','--commerce-focus'])('%s is distinguishable against white',(ink)=>{
    expect(contrast(ink,'--commerce-paper')).toBeGreaterThanOrEqual(3);
  });
});
