import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(name)=>readFileSync(new URL(`../prisma/${name}`,import.meta.url),'utf8');
const seed=read('dml.sql');
const rows=Array.from(seed.split('INSERT INTO "Inventory"')[0].matchAll(/^  \('(sku-\d+)', '([^']+)', '([^']+)',/gm));

test('canonical DML keeps catalog names short and distinguishes sale units',()=>{
  assert.equal(rows.length,29);
  assert.equal(new Set(rows.map(([,sku])=>sku)).size,29);
  for (const [,sku,name,unit] of rows) {
    assert.doesNotMatch(name,/\b\d+\s*(?:g|kg|ml|l|cây|hộp|lon)\b|^(?:lô|lốc|gói|thùng|hũ)\b/iu,sku);
    assert.ok(unit.trim(),sku);
  }
  const one=rows.find(([,sku])=>sku==='sku-00362');
  const two=rows.find(([,sku])=>sku==='sku-00355');
  assert.equal(one[2],'TH true MILK ít đường');
  assert.equal(one[2],two[2]);
  assert.equal(one[3],'Lốc 4 hộp 110ml');
  assert.equal(two[3],'Lốc 4 hộp 180ml');
});
