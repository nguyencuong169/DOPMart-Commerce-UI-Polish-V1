import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const app = resolve(repo, 'apps/storefront/src');
const v43 = resolve(repo, 'prototypes/storefront-v43/src');
const styles = ['assets/styles', 'assets/styles-v2', 'assets/styles-v3'].map(path => resolve(app, path));
const isIn = (file: string, root: string) => {
  const path = relative(root, file).replaceAll('\\', '/');
  return path !== '..' && !path.startsWith('../');
};

function read(file: string) { return readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); }
function files(root: string) {
  return readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter(file => /\.(css|vue|[jt]s)$/.test(file))
    .map(file => resolve(root, file));
}

function stylesheetReferences(file: string) {
  const source = read(file);
  return Array.from(source.matchAll(
    /(?:@import\s+(?:url\(\s*)?|\b(?:import\s+(?:[^'";\n]+\s+from\s+)?|import\(\s*|src\s*=\s*))['"]([^'"]+\.css)(?:\?[^'"]*)?['"]/g,
  )).map(([, name]) => name).filter(name => name.startsWith('.'))
    .map(name => resolve(dirname(file), name));
}

describe('Storefront design CSS ownership', () => {
  it.each([['V1', styles[0], undefined], ['V2', styles[1], 'design-v2'], ['V3', styles[2], 'design-v3']] as const)(
    '%s design sheets and components never import another version’s CSS',
    (_, styleRoot, componentRoot) => {
      const owned = componentRoot
        ? [...files(styleRoot), ...files(resolve(app, componentRoot))]
        : files(app).filter(file => !['design-v2', 'design-v3', 'assets/styles-v2', 'assets/styles-v3']
          .some(path => isIn(file, resolve(app, path))));
      const foreign = [...styles.filter(path => path !== styleRoot), v43];
      for (const file of owned) {
        for (const target of stylesheetReferences(file)) {
          expect(foreign.some(root => isIn(target, root)), `${relative(repo, file)} → ${relative(repo, target)}`).toBe(false);
        }
      }
    },
  );

  it('keeps every approved V1 responsive layer reachable in the reviewed cascade order', () => {
    const entry = resolve(styles[0], 'main.css');
    const ordered = [
      'components/commerce-system.css',
      'theme/v1-common.css',
      'overrides/v1-awning.css',
      'pages/a11y-floor.css',
      'pages/mobile-layout.css',
      'pages/smart-layout.css',
      'pages/desktop-layout.css',
      'pages/ux-pro-polish.css',
    ].map(file => resolve(styles[0], file));
    const imports = stylesheetReferences(entry);
    for (const file of ordered) {
      expect(imports.filter(target => target === file), relative(repo, file)).toHaveLength(1);
      expect(readFileSync(file, 'utf8').length, relative(repo, file)).toBeGreaterThan(0);
    }
    expect(imports.filter(file => ordered.includes(file))).toEqual(ordered);
    for (const root of styles.slice(1)) {
      for (const target of stylesheetReferences(resolve(root, 'main.css'))) {
        expect(ordered.includes(target), relative(repo, target)).toBe(false);
      }
    }
  });

  it('V43 CSS stays within V43, and its shared seller controls do not carry styles', () => {
    for (const file of files(v43)) {
      for (const target of stylesheetReferences(file)) {
        expect(isIn(target, app), `${relative(repo, file)} → ${relative(repo, target)}`).toBe(false);
      }
    }
    const seller = resolve(app, 'components/seller');
    for (const file of files(seller)) {
      const source = read(file);
      expect(source, relative(repo, file)).not.toMatch(/<style\b|['"][^'"]+\.css(?:\?[^'"]*)?['"]/);
    }
  });
});
