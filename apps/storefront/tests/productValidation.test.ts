import {describe,it,expect} from 'vitest';
import {validateProducts} from '../src/services/productValidation';
import {PRODUCTS} from '../src/data/mockData';
describe('remote product validation',()=>{it('accepts empty catalog',()=>expect(validateProducts([])).toEqual([]));it('rejects duplicates',()=>expect(()=>validateProducts([PRODUCTS[0],PRODUCTS[0]])).toThrow());it('rejects negative prices',()=>expect(()=>validateProducts([{...PRODUCTS[0],price:-1}])).toThrow());});
