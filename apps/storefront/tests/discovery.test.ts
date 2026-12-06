import {describe,it,expect,beforeEach} from 'vitest';
import {discovery,recordProductView,recordSearch,clearViewed,clearSearchHistory,clearDiscovery} from '../src/stores/discovery';
beforeEach(clearDiscovery);
describe('discovery activity',()=>{
  it('deduplicates, keeps most recent first and caps entries',()=>{
    for(let i=0;i<15;i++)recordProductView('p'+i);
    recordProductView('p8');
    expect(discovery.viewed[0]).toBe('p8');
    expect(discovery.viewed).toHaveLength(12);
    expect(new Set(discovery.viewed).size).toBe(12);
  });
  it('keeps only submitted nonempty search terms and allows independent clearing',()=>{
    recordSearch('  pepsi  ');recordSearch('');recordSearch('mi ly');recordSearch('pepsi');
    expect(discovery.queries).toEqual(['pepsi','mi ly']);
    recordProductView('p1');clearViewed();
    expect(discovery.viewed).toEqual([]);
    expect(discovery.queries).toHaveLength(2);
    clearSearchHistory();expect(discovery.queries).toEqual([]);
  });
});

it('deduplicates Vietnamese search history regardless of case, accents and punctuation',()=>{
  recordSearch('Hảo Hảo');recordSearch('hao hao');recordSearch('HẢO-HAO');
  expect(discovery.queries).toEqual(['HẢO-HAO']);
});
