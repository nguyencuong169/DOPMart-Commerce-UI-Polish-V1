import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('keeps Deals V1 typography and width limits on the semantic scale', () => {
  const css = readFileSync(new URL('../src/assets/styles/pages/deals.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const unstamped: string[] = [];
  for (const [, selector, declarations] of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
    if (!selector?.includes('#deals-view')) continue;
    for (const [, property, value] of declarations!.matchAll(/(?:^|;)\s*(font(?:-size)?|max-(?:width|inline-size))\s*:\s*([^;]+)/g)) {
      if (/\b\d+(?:\.\d+)?(?:px|rem|ch)\b/.test(value!)) {
        unstamped.push(selector.trim() + ' — ' + property + ': ' + value!.trim());
      }
    }
  }
  expect(unstamped).toEqual([]);
});
