import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// A page that renders the stage group hub must load group-studio.css itself.
// It used to arrive only through GroupStudioShell, so dropping the shell left
// /group-orders unstyled in V2 and V3.
const pages = fileURLToPath(new URL('../src/pages/', import.meta.url));
const vue = readdirSync(pages).filter(f => f.endsWith('.vue'));

describe('stage group hub styles', () => {
  it('every page with the stage group hub imports group-studio.css', () => {
    const missing = vue.filter(f => {
      const source = readFileSync(join(pages, f), 'utf8');
      return /class="v2-group-hub[\s"]/.test(source)
        && !source.includes("import '@storefront-group-studio.css'")
        && !source.includes('GroupStudioShell');
    });
    expect(missing).toEqual([]);
  });
});
