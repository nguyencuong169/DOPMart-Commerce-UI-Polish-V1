import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const v2 = join(src, 'assets', 'styles-v2');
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

describe('V2 Color Stage design system', () => {
  it.each([
    ...stage('navy night purple dop-red deals deep-red wine forest').map(ground => ['--v2-accent-on-deep', ground]),
    ...stage('primary green community').map(ground => ['--v2-accent-on-vivid', ground]),
    ...stage('cream mint blush shelf-paper green-paper community-paper').map(ground => ['--v2-accent-on-paper', ground]),
    ['--v2-accent-on-paper', '--commerce-paper'],
    ...stage('navy purple dop-red deals primary green forest community shelf-leaf').map(ground => ['--commerce-paper', ground]),
    ...stage('yellow sun orange gold coral rose olive cream').map(ground => ['--v2-stage-pepper', ground]),
    ['--v2-stage-night', '--v2-stage-ice'],
    ['--v2-stage-wine', '--v2-stage-shelf-milk'],
  ])('%s stays readable on %s', (ink, ground) => {
    expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('never reads a custom property that nothing declares', () => {
    const scripts = [...walk(src, /\.(vue|ts)$/), shared].map(file => {
      const code = readFileSync(file, 'utf8');
      // V2 swaps shared scoped styles for its own sheets, so those blocks declare nothing here.
      return file.includes('design-v2') ? code : code.replace(/<style[\s\S]*?<\/style>/g, '');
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

  it('keeps labels in V2 stage sheets at 12px or larger', () => {
    const small = sheets.filter(s => /stage|group-studio|pages\/commerce\.css|commerce-ui|sfc\/pages\//.test(s.name) && !s.name.startsWith('tokens/'))
      .flatMap(({ name, css }) => [...css.matchAll(/(?<![\w-])font(?:-size)?\s*:([^;}]*)/g)].flatMap(m => {
        const size = /(?<![\w.-])(\d*\.?\d+)(px|rem)/.exec(m[1].replace(/clamp\(\s*/g, ''));
        const px = size ? Number(size[1]) * (size[2] === 'rem' ? 16 : 1) : 12;
        return px < 12 ? [`${name}: ${px}px`] : [];
      }));
    // The five-tab mobile bar at 320px is the single documented exception.
    expect(small).toEqual(['components/stage-type-floor-v2.css: 11px']);
  });
});
