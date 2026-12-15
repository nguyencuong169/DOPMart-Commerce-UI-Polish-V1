import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(name)=>readFileSync(new URL(`../prisma/${name}`,import.meta.url),'utf8');
const seed=read('dml-products.sql');
const patch=read('updates/20261215_short_catalog_names.sql');
const rows=Array.from(seed.split('INSERT INTO "Inventory"')[0].matchAll(/^  \('(sku-\d+)', '([^']+)', '([^']+)',/gm));
const migrations=Array.from(patch.matchAll(/^    \('(sku-\d+)', '([^']+)', '([^']+)'\)/gm));

test('name-only patch covers each current catalog SKU with its canonical seed name',()=>{
  assert.equal(rows.length,29);
  assert.equal(migrations.length,29);
  const targetBySku=new Map(migrations.map(([,sku, ,next])=>[sku,next]));
  assert.equal(targetBySku.size,29);
  for (const [,sku,name,unit] of rows) {
    assert.equal(targetBySku.get(sku),name,sku);
    assert.doesNotMatch(name,/\b\d+\s*(?:g|kg|ml|l|cây|hộp|lon)\b|^(?:lô|lốc|gói|thùng|hũ)\b/iu,sku);
    assert.ok(unit.trim(),sku);
  }
  assert.ok(migrations.every(([, ,prior,next])=>prior!==next));
  const one=rows.find(([,sku])=>sku==='sku-00362');
  const two=rows.find(([,sku])=>sku==='sku-00355');
  assert.equal(one[2],'TH true MILK ít đường');
  assert.equal(one[2],two[2]);
  assert.equal(one[3],'Lốc 4 hộp 110ml');
  assert.equal(two[3],'Lốc 4 hộp 180ml');
});

test('catalog rename is the only database write and protects customized/archived rows',()=>{
  const executable=patch.replaceAll(/^--.*$/gm,'');
  assert.equal(executable.match(/\bUPDATE\b/g)?.length,1);
  assert.match(executable,/UPDATE "Product" AS p\s+SET "name" = names\.catalog_name\s+FROM names\s+WHERE p\."id" = names\.sku\s+AND p\."active"\s+AND p\."name" = names\.previous_name/);
  assert.doesNotMatch(executable,/\b(?:INSERT|DELETE|TRUNCATE|ALTER|DROP)\b/);
});
