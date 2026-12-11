import assert from 'node:assert/strict';
import test from 'node:test';
import { parseNutritionLabel, publicNutritionLabel } from '../src/nutrition-label.ts';
import { sanitizePublicProduct } from '../src/commerce-domain.ts';

const when=new Date('2026-12-11T18:00:00Z');
const fixture={basis:'100 ml',source:'Nội bộ: ảnh vỏ lô kiểm thử',verifiedOn:'2026-12-12',energyKcal:'0',sugarG:'<0,1',caffeineMg:'',ingredients:'Nước',allergens:null};
test('preserves explicit zero, decimal limits and null unknowns without guessing',()=>{
 const result=parseNutritionLabel(fixture,when);
 assert.equal(result.energyKcal,'0');
 assert.equal(result.sugarG,'<0.1');
 assert.equal(result.caffeineMg,null);
 assert.equal(result.allergens,null);
 assert.equal(parseNutritionLabel(null,when),null);
});
test('requires valid basis, source, at least one value and a nonfuture calendar date',()=>{
 for(const change of [{basis:''},{source:''},{verifiedOn:'2026-12-13'},{verifiedOn:'2026-02-30'},{energyKcal:'-1'},{sugarG:'0 g'}])
  assert.throws(()=>parseNutritionLabel({...fixture,...change},when));
 assert.throws(()=>parseNutritionLabel({...fixture,energyKcal:'',sugarG:'',ingredients:''},when));
});
test('public detail strips source; other public serializers omit the raw label',()=>{
 const label={...fixture,verifiedOn:'2025-12-11'};
 const clean=publicNutritionLabel(label);
 assert.equal(clean.basis,'100 ml');
 assert.equal(clean.source,undefined);
 assert.equal(publicNutritionLabel({...label,source:null}),null);
 assert.deepEqual(sanitizePublicProduct({id:'sku',nutritionLabel:label,costPrice:99}),{id:'sku'});
});
