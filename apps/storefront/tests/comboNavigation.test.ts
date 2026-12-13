import { describe, expect, it } from 'vitest';
import { adjacentComboIds } from '../src/utils/comboNavigation';

describe('combo navigation', () => {
  const items = [
    { id:'a',category:'combo' }, { id:'p',category:'drinks' },
    { id:'b',category:'combo' }, { id:'b',category:'combo' },
    { id:'c',category:'combo' },
  ];
  it('preserves order, skips non-combos and deduplicates IDs',()=>{
    expect(adjacentComboIds(items,'b')).toEqual({previous:'a',next:'c'});
  });
  it('does not wrap at either end',()=>{
    expect(adjacentComboIds(items,'a')).toEqual({previous:undefined,next:'b'});
    expect(adjacentComboIds(items,'c')).toEqual({previous:'b',next:undefined});
  });
  it('handles a missing or sole combo',()=>{
    expect(adjacentComboIds(items,'p')).toEqual({previous:undefined,next:undefined});
    expect(adjacentComboIds([], 'a')).toEqual({previous:undefined,next:undefined});
    expect(adjacentComboIds([items[0]!], 'a')).toEqual({previous:undefined,next:undefined});
  });
});
