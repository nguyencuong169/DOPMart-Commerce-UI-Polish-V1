import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { packColorFromPixels, packFamily, packPaint, stageTone, stageTones } from '../src/design-v3/packTone';
import { fillComboRows } from '../src/utils/comboRows';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const v2 = join(src, 'assets', 'styles-v3');
const shared = fileURLToPath(new URL('../../use-header-popover.ts', import.meta.url));
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const walk = (dir: string, match: RegExp): string[] => readdirSync(dir, { recursive: true, encoding: 'utf8' })
  .filter(file => match.test(file)).map(file => join(dir, file));

const sheets = walk(v2, /\.css$/).map(file => ({ name: relative(v2, file).replaceAll('\\', '/'), css: stripComments(readFileSync(file, 'utf8')) }));
const stageTokens = stripComments(readFileSync(join(v2, 'tokens', 'stage-v2.css'), 'utf8'));
const tokens = new Map([...sheets.filter(s => /^(tokens|overrides)\//.test(s.name)).map(s => s.css).join('\n')
  .matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));

function hex(name: string): string {
  const value = tokens.get(name);
  const alias = value && /^var\((--[\w-]+)\)$/.exec(value);
  if (alias) return hex(alias[1]);
  if (!value || !/^#([\da-f]{3}|[\da-f]{6})$/i.test(value)) throw new Error(`${name} is not a solid color: ${value}`);
  return value.length === 4 ? '#' + [...value.slice(1)].map(c => c + c).join('') : value;
}
function luminance(color: string) {
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
}
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(hex(a)), luminance(hex(b))].sort((x, y) => y - x);
  return (hi + .05) / (lo + .05);
}
const stage = (names: string) => names.split(' ').map(name => '--v2-stage-' + name);

describe('V3 Color Stage design system', () => {
  it.each([
    ...stage('navy night purple dop-red deals deep-red wine forest').map(ground => ['--v2-accent-on-deep', ground]),
    ...stage('primary green community').map(ground => ['--v2-accent-on-vivid', ground]),
    ...stage('cream mint blush shelf-paper green-paper community-paper').map(ground => ['--v2-accent-on-paper', ground]),
    ['--v2-accent-on-paper', '--commerce-paper'],
    ...stage('navy purple dop-red deals primary green forest community shelf-leaf').map(ground => ['--commerce-paper', ground]),
    ...stage('yellow sun orange gold coral cream').map(ground => ['--v2-stage-pepper', ground]),
    ['--v2-stage-night', '--v2-stage-ice'],
    ['--v2-stage-wine', '--v2-stage-shelf-milk'],
    ['--v2-stage-forest', '--v2-stage-mint-deep'],
    ['--v2-stage-cocoa', '--v2-stage-cream-dark'],
    ['--v2-stage-wine', '--v2-stage-community-paper'],
  ])('%s stays readable on %s', (ink, ground) => {
    expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('paints every hue in full colour with readable ink', () => {
    const pepper = luminance(hex('--v2-stage-pepper'));
    for (let hue = 0; hue < 360; hue += 5) for (const light of [30, 55, 80]) {
      const paint = packPaint({ hue, light });
      const paper = luminance(paint['--v2-tone-paper']!);
      const ink = paint['--v2-tone-ink'] === 'white' ? 1 : pepper;
      expect((Math.max(ink, paper) + .05) / (Math.min(ink, paper) + .05), `hue ${hue}, light ${light}`).toBeGreaterThanOrEqual(4.5);
      const channels = [1, 3, 5].map(i => parseInt(paint['--v2-tone-paper']!.slice(i, i + 2), 16));
      expect(Math.max(...channels) - Math.min(...channels), `hue ${hue}, light ${light}`).toBeGreaterThan(120);
    }
  });

  it('keeps the saturated V3 base readable with white ink and a brighter artwork color', () => {
    for (let hue = 0; hue < 360; hue += 3) for (const light of [30, 60, 88]) {
      const paint = packPaint({ hue, light });
      const base = paint['--v3-tone-base']!;
      const gleam = paint['--v3-tone-light']!;
      expect(1.05 / (luminance(base) + .05), `white on hue ${hue}`).toBeGreaterThanOrEqual(4.9);
      expect(luminance(gleam)).toBeGreaterThan(luminance(base) * 1.5);
      const rgb = [1, 3, 5].map(i => parseInt(base.slice(i, i + 2), 16));
      expect((Math.max(...rgb) - Math.min(...rgb)) / Math.max(...rgb), `RGB saturation at hue ${hue}`).toBeGreaterThan(.5);
    }
  });

  it('paints a card in the colour of its own pack and never two equal papers side by side', () => {
    const pack = (sku: string) => ({ imagePath: `uploads/products/${sku}/${['sku-00334','sku-00457'].includes(sku) ? 'studio-product' : 'packshot'}.webp` });
    const families = { 'sku-00058': 'blue', 'sku-00334': 'purple', 'sku-00457': 'red', 'sku-03188': 'yellow', 'sku-23352': 'green', 'sku-26122': 'orange' };
    for (const [sku, family] of Object.entries(families)) expect(packFamily(pack(sku))).toBe(family);
    const papers = stageTones(['sku-12255', 'sku-12880', 'sku-42276', 'sku-00058'].map(pack)).map(paint => paint['--v2-tone-paper']);
    papers.slice(1).forEach((paper, i) => expect(paper).not.toBe(papers[i]));
    expect(papers[0]).toBe(stageTone(pack('sku-12255'))['--v2-tone-paper']);
    expect(stageTone(null)).toEqual({});
  });

  it('reads the printed colour of a pack and ignores its white and clear areas', () => {
    const pixels = (...runs: [number, number[]][]) => runs.flatMap(([count, rgba]) => Array.from({ length: count }, () => rgba).flat());
    const white = [250, 250, 250, 255], clear = [255, 0, 0, 0];
    const hue = (...runs: [number, number[]][]) => packColorFromPixels(pixels(...runs))?.hue;
    const blue = hue([60, white], [20, [20, 90, 210, 255]], [80, clear])!;
    expect(blue).toBeGreaterThan(250); expect(blue).toBeLessThan(270);
    const green = hue([10, [200, 20, 30, 255]], [60, [30, 140, 60, 255]])!;
    expect(green).toBeGreaterThan(140); expect(green).toBeLessThan(160);
    expect(hue([80, white])).toBeUndefined();
  });

  it('closes every combo row when the sizes allow it and keeps every card', () => {
    const rows = (sizes: number[], columns: number) => fillComboRows(sizes, size => size, columns);
    expect(rows([2, 3, 3, 4], 6)).toEqual([2, 4, 3, 3]);
    expect(rows([3, 2, 2, 2, 3], 6)).toEqual([3, 3, 2, 2, 2]);
    expect(rows([2, 3, 2, 4], 4)).toEqual([2, 2, 3, 4]);
    // Mixed shelf: singles take three of twelve tracks, combos two per product.
    expect(rows([3, 3, 4, 4, 6, 6, 8, 8, 6, 3, 3], 12).reduce((sum, size) => sum + size, 0)).toBe(54);
    expect(rows([3, 3, 4, 6, 8], 12)).toEqual([3, 3, 6, 4, 8]);
  });

  it('never reads a custom property that nothing declares', () => {
    const scripts = [...walk(src, /\.(vue|ts)$/), shared].map(file => {
      const code = readFileSync(file, 'utf8');
      // V3 swaps shared scoped styles for its own sheets, so those blocks declare nothing here.
      return file.includes('design-v3') ? code : code.replace(/<style[\s\S]*?<\/style>/g, '');
    });
    const declared = new Set([...sheets.map(s => s.css), ...scripts].join('\n').match(/--[\w-]+(?=['"]?\s*:|['"]\s*,)/g));
    const missing = sheets.flatMap(({ name, css }) => [...css.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)]
      .filter(m => !declared.has(m[1])).map(m => `${name}: ${m[1]}`));
    expect([...new Set(missing)]).toEqual([]);
  });

  it('has no unused stage token', () => {
    const used = [...sheets.map(s => s.css), ...walk(src, /\.(vue|ts)$/).map(file => readFileSync(file, 'utf8'))].join('\n');
    // StageMood builds its scene color from these names at runtime.
    const dynamic = new Set(stage('yellow purple orange sun'));
    const unused = [...stageTokens.matchAll(/(--v2-[\w-]+)\s*:/g)].map(m => m[1])
      .filter(name => !dynamic.has(name) && !new RegExp(`var\\(\\s*${name}[\\s,)]`).test(used));
    expect(unused).toEqual([]);
  });

  it('keeps labels in V3 stage sheets at 12px or larger', () => {
    const small = sheets.filter(s => /stage|group-studio|pages\/commerce\.css|commerce-ui|sfc\/pages\//.test(s.name) && !s.name.startsWith('tokens/'))
      .flatMap(({ name, css }) => [...css.matchAll(/(?<![\w-])font(?:-size)?\s*:([^;}]*)/g)].flatMap(m => {
        const size = /(?<![\w.-])(\d*\.?\d+)(px|rem)/.exec(m[1].replace(/clamp\(\s*/g, ''));
        const px = size ? Number(size[1]) * (size[2] === 'rem' ? 16 : 1) : 12;
        return px < 12 ? [`${name}: ${px}px`] : [];
      }));
    // No exception: the five-tab mobile bar also keeps the 12px floor.
    expect(small).toEqual([]);
  });
});

describe('V3 type scale guard', () => {
  it('uses only the 400/600/700 weights outside @font-face', () => {
    const offScale = sheets.filter(s => s.name !== 'base/storefront-fonts.css').flatMap(s =>
      [...s.css.matchAll(/(?:font-weight\s*:\s*|font\s*:\s*(?:italic\s+)?)(\d{3})\b/g)]
        .filter(m => !['400', '600', '700'].includes(m[1])).map(m => `${s.name}: ${m[0]}`));
    expect(offScale).toEqual([]);
  });
  it('keeps display tracking at -0.02em or looser', () => {
    const value = /--v3-tracking-display\s*:\s*(-?\.?\d*\.?\d+)em/.exec(stageTokens)?.[1];
    expect(Number(value)).toBeGreaterThanOrEqual(-0.02);
  });
});

describe('V3 radius and motion tokens', () => {
  const vueStyles = walk(join(src, 'design-v3'), /\.vue$/).map(file => ({
    name: relative(src, file).replaceAll('\\', '/'),
    css: stripComments([...readFileSync(file, 'utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n')),
  }));
  const all = [...sheets.filter(s => s.name !== 'base/storefront-fonts.css'), ...vueStyles];
  it('takes every radius of 8px or more from the radius scale (fluid clamp() and elliptical radii excepted)', () => {
    const raw = all.flatMap(s => [...s.css.matchAll(/(?<![\w-])border(?:-[a-z-]+)?-radius\s*:\s*([^;}{]+)/g)]
      .filter(m => !/clamp\(|calc\(|min\(|max\(|\//.test(m[1]) && [...m[1].matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px/g)].some(n => +n[1] >= 8))
      .map(m => `${s.name}: ${m[0].trim()}`));
    expect(raw).toEqual([]);
  });
  it('keeps UI transitions on 120/150/200/300 ms', () => {
    const ok = new Set([0, 0.01, 45, 120, 150, 200, 300]);
    const raw = all.flatMap(s => [...s.css.matchAll(/(?<![\w-])(?:transition|animation)(?:-duration)?\s*:\s*([^;}{]+)/g)]
      .flatMap(m => [...m[1].matchAll(/(?<![\w.(-])(\d*\.?\d+)(ms|s)\b/g)].map(d => ({ ms: d[2] === 'ms' ? +d[1] : +d[1] * 1000, text: `${s.name}: ${m[0].trim()}` })))
      .filter(d => d.ms <= 400 && !ok.has(Math.round(d.ms * 100) / 100)).map(d => d.text));
    expect(raw).toEqual([]);
  });
});
