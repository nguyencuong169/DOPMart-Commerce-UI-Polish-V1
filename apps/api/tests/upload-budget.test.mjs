import assert from 'node:assert/strict';
import test from 'node:test';
import {UploadBudget} from '../src/upload-budget.ts';
test('upload concurrency limits actor and process, release is safe and reusable',()=>{
 const b=new UploadBudget(2,3), a1=b.acquire('a'),a2=b.acquire('a'),x=b.acquire('x');
 assert.ok(a1&&a2&&x);
 assert.equal(b.acquire('a'),undefined);
 assert.equal(b.acquire('other'),undefined);
 a1();a1();
 const other=b.acquire('other');assert.ok(other);
 assert.equal(b.acquire('a'),undefined);
 x();const retry=b.acquire('a');assert.ok(retry);
 retry();a2();other();
 assert.ok(b.acquire('a'));
});
