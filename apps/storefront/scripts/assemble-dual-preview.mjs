import { cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const at = (name) => fileURLToPath(new URL(name, root));
const required = ['dist/index.html','dist/assets','dist-v2/index.html','dist-v2/assets-v2'];
if (!required.every((file) => existsSync(at(file)))) {
  throw new Error('Run npm run build -w @dopmart/storefront from the repo root to generate both versions.');
}
// Keep the original build outputs intact. Public artwork comes from the same
// source directory in both builds; only V2's generated assets need adding.
rmSync(at('dist-dual'), {recursive:true, force:true});
cpSync(at('dist'), at('dist-dual'), {recursive:true});
cpSync(at('dist-v2/assets-v2'), at('dist-dual/assets-v2'), {recursive:true});

cpSync(at('dist-v2/index.html'), at('dist-dual/index-v2.html'));
