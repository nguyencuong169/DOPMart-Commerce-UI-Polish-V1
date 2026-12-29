import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const styleDir = new URL('../src/assets/', import.meta.url);
const layoutOrder = ['a11y-floor', 'mobile-layout', 'smart-layout', 'desktop-layout', 'ux-pro-polish'] as const;
const cssImports = (entry: string) =>
  Array.from(readFileSync(new URL(entry, styleDir), 'utf8').matchAll(/^\s*@import\s+['"]([^'"]+)['"]/gm), match => match[1]);

describe('V1 approved layout cascade', () => {
  it('loads each approved refinement exactly once, after the accessibility floor and in order', () => {
    const imports = cssImports('styles/main.css');
    let last = -1;
    for (const name of layoutOrder) {
      const relative = './pages/' + name + '.css';
      expect(imports.filter(item => item === relative)).toHaveLength(1);
      const index = imports.indexOf(relative);
      expect(index).toBeGreaterThan(last);
      expect(readFileSync(fileURLToPath(new URL('styles/pages/' + name + '.css', styleDir)), 'utf8').trim()).not.toBe('');
      last = index;
    }
  });

  it('loads the V1 visual contract and approved F navigation last, once and only in V1', () => {
    const visual = './theme/v1-visual-system.css';
    const imports = cssImports('styles/main.css');
    expect(imports.filter(item => item === visual)).toHaveLength(1);
    const nav = './theme/v1-navigation.css';
    expect(imports.filter(item => item === nav)).toHaveLength(1);
    expect(imports.slice(-3)).toEqual(['./theme/v1-form-controls.css', visual, nav]);
    for (const version of ['v2', 'v3']) {
      expect(cssImports('styles-' + version + '/main.css').some(item => item.includes('v1-visual-system.css') || item.includes('v1-navigation.css') || item.includes('v1-form-controls.css'))).toBe(false);
    }
  });

  it('does not import the V1 refinement sheets from V2 or V3', () => {
    for (const version of ['v2', 'v3']) {
      const imports = cssImports('styles-' + version + '/main.css');
      for (const name of layoutOrder.slice(1)) {
        expect(imports.some(item => item.includes('/styles/pages/' + name + '.css'))).toBe(false);
      }
    }
  });
});
