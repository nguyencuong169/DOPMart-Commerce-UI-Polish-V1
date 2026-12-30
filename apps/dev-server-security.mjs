import { resolve } from 'node:path';

// Preserve the established trusted-LAN development workflow and IP access.
// Set DOP_DEV_LAN=0 to bind loopback; never publish Vite to the internet.
export function devServerSecurity(env = process.env) {
  const host = env.DOP_DEV_LAN === '0' ? '127.0.0.1' : '0.0.0.0';
  const allowedHosts = (env.DOP_DEV_ALLOWED_HOSTS ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (allowedHosts.some(s => !/^[a-z0-9][a-z0-9.-]*$/.test(s))) {
    throw new Error('DOP_DEV_ALLOWED_HOSTS must contain exact hostnames, not wildcards or URLs');
  }
  return { host, allowedHosts };
}

// Custom Storefront HTTP entry handles documents before Vite's host middleware.
export function isTrustedDevHost(header, policy = devServerSecurity()) {
  if (typeof header !== 'string') return false;
  try {
    const url = new URL('http://' + header);
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return false;
    const name = url.hostname.toLowerCase();
    if (name === 'localhost' || name.endsWith('.localhost') || name === '[::1]') return true;
    // IP literals are automatically accepted by Vite; only LAN mode needs remote IPs.
    if (/^\d+\.\d+\.\d+\.\d+$/.test(name)) return name === '127.0.0.1' || policy.host === '0.0.0.0';
    if (name.startsWith('[') && name.endsWith(']')) return policy.host === '0.0.0.0';
    return policy.allowedHosts.includes(name);
  } catch { return false; }
}

// Only browser-safe shared modules; never allow the entire monorepo or apps/api.
export function frontendSharedFiles(apps) {
  return [
    'clipboard-copy.ts', 'combo-card-packshots.ts', 'combo-retail-comparison.ts',
    'commerce-seller-label.ts', 'pack-retail-directive.ts', 'packshot-white-matte.ts',
    'prepaid-commerce.ts', 'product-artwork-variants.ts', 'product-image-path.ts', 'product-image-revision.ts', 'product-photo-size.ts',
    'realtime-notifications.ts', 'request-timeout.ts', 'use-header-popover.ts',
    'storefront-404-designs.ts',
    ...['dop-404.webp', 'dop-404-smart.webp', 'dop-404-snack.webp', 'dop-404-store.webp'].map(file => 'storefront/src/assets/images/' + file),
  ].map(file => resolve(apps, file));
}
export function importWorkbookFiles(apps) {
 return ['productImportTemplate.ts','productImportWorkbook.ts','productImportFormat.ts']
  .map(file => resolve(apps,'admin/src/utils',file));
}
