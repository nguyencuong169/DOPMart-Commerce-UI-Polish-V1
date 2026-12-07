import { execFileSync } from 'node:child_process';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const base = process.argv[2] || 'HEAD';
const head = process.argv[3] || 'HEAD';
const root = 'apps/storefront/src/';
const literal = /#[0-9a-f]{8}\b|#[0-9a-f]{6}\b|#[0-9a-f]{4}\b|#[0-9a-f]{3}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\(\s*(?!var\()/gi;
const diff = git('diff', '--no-ext-diff', '--unified=0', base, head, '--', root);
let file = '', line = 0, violations = [];
for (const row of diff.split('\n')) {
  if (row.startsWith('+++ b/')) { file = row.slice(6); continue; }
  if (row.startsWith('+++ /dev/null')) { file = ''; continue; }
  const hunk = row.match(/^@@ .* \+(\d+)(?:,\d+)? @@/);
  if (hunk) { line = Number(hunk[1]); continue; }
  if (!row.startsWith('+') || row.startsWith('+++')) continue;
  const value = row.slice(1), current = line++;
  if (!/\.(css|scss|vue|ts|tsx|js|jsx)$/.test(file)) continue;
  // Ignore comments, fragment selectors and SVG URL references; inspect declarations and inline attributes.
  if (/^\s*(?:\/\/|\/\*|\*|<!--)/.test(value)) continue;
  const candidate = value.replace(/url\([^)]*\)/gi, '').replace(/(?:href|id)\s*=\s*["'][^"']*["']/gi, '');
  const matches = [...candidate.matchAll(literal)].filter(m => {
    if (!m[0].startsWith('#')) return true;
    const tail = candidate.slice(m.index + m[0].length);
    return !/^\s*(?:[.{:#>~+]|\[)/.test(tail);
  });
  if (matches.length) violations.push(file + ':' + current + ' — ' + matches.map(m => m[0]).join(', '));
}
if (violations.length) {
  console.error('New raw Storefront colors detected. Reuse existing semantic CSS tokens; palette changes require explicit review.\n' + violations.join('\n'));
  process.exitCode = 1;
} else console.log('Storefront color token diff check passed.');
