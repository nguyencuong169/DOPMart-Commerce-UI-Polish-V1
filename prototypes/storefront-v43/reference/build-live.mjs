import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const storefront = resolve(root, '../../apps/storefront')
const requireStorefront = createRequire(resolve(storefront, 'package.json'))
const vite = resolve(dirname(requireStorefront.resolve('vite/package.json')), 'bin/vite.js')
const env = loadEnv(process.argv[2] || 'production', root, 'VITE_')
const result = spawnSync(process.execPath, [
 vite, 'build', '--base', '/live/', '--outDir', resolve(root, 'public/live'), '--emptyOutDir',
], {
 cwd: storefront,
 env: { ...process.env, VITE_API_BASE_URL: env.VITE_V43_API_BASE_URL || '/api' },
 stdio: 'inherit',
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
