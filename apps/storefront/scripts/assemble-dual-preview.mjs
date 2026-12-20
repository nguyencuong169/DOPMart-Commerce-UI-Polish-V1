import { cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const at = (name) => fileURLToPath(new URL(name, root));
const required = ['dist/index.html','dist/assets','dist-v2/index.html','dist-v2/assets-v2','dist-v3/index.html','dist-v3/assets-v3'];
if (!required.every((file) => existsSync(at(file)))) {
  throw new Error('Run npm run build -w @dopmart/storefront from the repo root to generate every version.');
}
// Keep the original build outputs intact. Public artwork comes from the same
// source directory in every build; only the generated assets of V2 and V3 need adding.
rmSync(at('dist-dual'), {recursive:true, force:true});
cpSync(at('dist'), at('dist-dual'), {recursive:true});
for (const version of ['v2', 'v3']) {
  cpSync(at(`dist-${version}/assets-${version}`), at(`dist-dual/assets-${version}`), {recursive:true});
  cpSync(at(`dist-${version}/index.html`), at(`dist-dual/index-${version}.html`));
}
