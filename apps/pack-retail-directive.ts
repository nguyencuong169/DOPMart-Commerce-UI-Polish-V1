import type { Directive } from 'vue';
import { retailMoney, validPackRetail, type PackRetailPrice } from './combo-retail-comparison';

// Keep the original card link/button. A mouse click still opens the combo;
// on touch the first tap reveals the pack's price, the next opens the combo.
// Labels are presentational and use each storefront's own stylesheet.
type State={label:HTMLElement;caption:HTMLElement;amount:HTMLElement;pointer:string;down:(e:PointerEvent)=>void;click:(e:MouseEvent)=>void};
const states=new WeakMap<HTMLElement,State>();
const documents=new WeakMap<Document,{count:number;listener:(event:PointerEvent)=>void}>();
function registerDoc(doc:Document){
  let entry=documents.get(doc);
  if(!entry){
    const listener=(event:PointerEvent)=>{
      doc.querySelectorAll('[data-pack-retail-open]').forEach(el=>{
        if(!(event.target instanceof Node)||!el.contains(event.target))el.removeAttribute('data-pack-retail-open');
      });
    };
    entry={count:0,listener};documents.set(doc,entry);doc.addEventListener('pointerdown',listener,true);
  }
  entry.count++;
}
function releaseDoc(doc:Document){
  const entry=documents.get(doc);if(!entry)return;
  if(--entry.count===0){doc.removeEventListener('pointerdown',entry.listener,true);documents.delete(doc)}
}
function remove(el:HTMLElement){
  const state=states.get(el);if(!state)return;
  el.removeEventListener('pointerdown',state.down);el.removeEventListener('click',state.click);
  el.removeAttribute('data-pack-retail');el.removeAttribute('data-pack-retail-open');
  releaseDoc(el.ownerDocument);states.delete(el);state.label.remove();
}
function install(el:HTMLElement):State{
  const doc=el.ownerDocument;const label=doc.createElement('span');
  label.className='combo-pack-price';label.setAttribute('aria-hidden','true');
  const caption=doc.createElement('span'),amount=doc.createElement('span');
  caption.className='combo-pack-caption';amount.className='combo-pack-amount';
  label.append(amount,caption);
  const state:State={label,caption,amount,pointer:'',down:event=>{state.pointer=event.pointerType},click:event=>{
    if(!el.hasAttribute('data-pack-retail')||event.detail===0||!['touch','pen'].includes(state.pointer))return;
    if(el.hasAttribute('data-pack-retail-open')){el.removeAttribute('data-pack-retail-open');return}
    event.preventDefault();event.stopPropagation();el.setAttribute('data-pack-retail-open','');
  }};
  states.set(el,state);registerDoc(doc);el.addEventListener('pointerdown',state.down);el.addEventListener('click',state.click);
  return state;
}
function update(el:HTMLElement,price:PackRetailPrice|undefined|null){
  if(!validPackRetail(price)){remove(el);return}
  const state=states.get(el)??install(el);
  el.setAttribute('data-pack-retail',String(price.unitPrice));
  state.caption.textContent='Giá lẻ'+(price.unit?' · '+price.unit:'');
  state.amount.textContent=retailMoney(price.unitPrice);
  if(state.label.parentNode!==el)el.append(state.label);
}
export const vPackRetail:Directive<HTMLElement,PackRetailPrice|undefined|null>={
  mounted(el,binding){update(el,binding.value)},
  updated(el,binding){update(el,binding.value)},
  beforeUnmount:remove,
};
