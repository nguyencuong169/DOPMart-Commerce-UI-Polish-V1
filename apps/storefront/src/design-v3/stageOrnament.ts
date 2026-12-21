import type { Product } from '../types';

export type StageOrnament = 'sky' | 'corn' | 'crisp' | 'gummy' | 'bubbles' | 'leaf' | 'ripple';

// Select a visual vocabulary, not a brand, SKU, or copy of the pack artwork.
export function stageOrnament(product: Pick<Product, 'name' | 'category'>): StageOrnament {
  const name = product.name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd');
  if (product.category === 'drinks' && /\b(?:sua|milk)\b/.test(name) && !/\bsua chua\b|\byogurt\b/.test(name)) return 'sky';
  if (/\b(?:bap|corn|popcorn)\b/.test(name)) return 'corn';
  if (/\b(?:keo deo|gummy|jelly)\b/.test(name)) return 'gummy';
  if (/\b(?:bac ha|mint|tra xanh|matcha)\b/.test(name)) return 'leaf';
  if (/\b(?:chip|chips|snack|khoai tay|banh gao)\b/.test(name) || product.category === 'snacks') return 'crisp';
  if (product.category === 'drinks') return 'bubbles';
  return 'ripple';
}
