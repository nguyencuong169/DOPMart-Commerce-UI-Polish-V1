// Compatibility entry point for older launchers that still invoke server.ts.
// All supported startup paths now use the same Nest commerce/reporting API.
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('./apps/api/', import.meta.url)));
process.argv.push('--serve-storefront');
void import('./apps/api/dist/src/main.js').catch((error: unknown) => {
  console.error('Cannot start DOP Mart. Build the applications with npm run build.', error);
  process.exitCode = 1;
});
