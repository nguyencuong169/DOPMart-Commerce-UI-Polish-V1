# Public deployment checklist

The current default build continues to package V1/V2/V3 and retain their chooser.
It is not an access-control boundary. Select a single public UI only when approved.

## Local LAN development vs public production

Development retains its existing LAN access via the computer's local IP.
Use `DOP_DEV_LAN=0` when a localhost-only session is desired. For a custom DNS name,
set `DOP_DEV_ALLOWED_HOSTS` to comma-separated **exact** hostnames; wildcard and
URL values are refused. For PowerShell:

```powershell
$env:DOP_DEV_ALLOWED_HOSTS = "dopmart-dev.office.example"
npm run dev
# Close the services when finished; remove the custom hostname setting if not needed.
Remove-Item Env:DOP_DEV_ALLOWED_HOSTS
```

Allow the test ports in the local firewall only on the trusted network if needed.
Do not publish ports 5173, 5174, 5175 or 3000 to the public internet. Preview
is a testing service, not a production web server.

## Release artifact and runtime

- Build with `npm run build`; run `npm start` with `NODE_ENV=production`,
  an explicit strong JWT secret and the production database connection injected
  into the API process only. Do not run a demo reset or expose the checkout folder.
- Root `npm start` serving built Storefront defaults to production; production API binds loopback unless `API_HOST` is explicitly set to a private service interface. Keep API and PostgreSQL private, reachable only by the reverse proxy / API
  respectively. Run the service with least-privilege credentials; do not grant
  CREATEDB to the day-to-day service role.
- Use the supplied nginx example as an **http-context include**, with a verified
  real domain/certificate, and run `nginx -t`. The direct proxy example assumes
  a loopback proxy and firewall protection of port 3000; set
  `TRUST_PROXY_CIDRS=127.0.0.1/32` only when that is the verified proxy address. For CDN/proxy chains, configure
  verified ingress addresses and trusted real-IP processing rather than blindly
  trusting arbitrary forwarding headers. The API rejects legacy nonzero `TRUST_PROXY_HOPS`.
- Production storefront is served from its build by Nest so all variant cookies,
  dynamic entry selection, API routes, uploads and SSE continue working.
  Admin and V43 should be separately served only from their built static artifact
  roots, with the same HTTPS, headers and API proxy policy (restrict Admin to
  corporate VPN/SSO or trusted ingress if possible).
- Disable Swagger on public interfaces; never enable development API docs on a
  public domain. Explicit production environment is required.
- Nginx provides coarse IP and shared-ingress API throttling and caps realtime connections.
  Tune per-operation IP/global quotas via `API_RATE_<BUDGET>_IP`,
  `API_RATE_<BUDGET>_GLOBAL` and `API_RATE_TOTAL_GLOBAL` (positive per-minute
  integers) using measured office-NAT workloads; no global CAPTCHA or blanket SSE
  buffering. The coarse process-local IP/route/global budgets are independent of the verified write quota. Existing Redis user quota windows and recovery are retained (local fallback is instance-local; do not assume Redis outage preserves cluster-wide caps). Auth uses the current parsed valid target and failed/in-flight reservation, not raw bearer identity. Guest admission defaults: 40 unaccepted orders, 1,000 pending physical units, 600 physical units per order; override with `GUEST_MAX_PENDING_ORDERS`, `GUEST_MAX_PENDING_BASE_UNITS`, `GUEST_MAX_ORDER_BASE_UNITS` after measuring real workload. Unconfirmed DOP guest orders expire after 60 minutes by default (`GUEST_PENDING_EXPIRY_MINUTES=0` disables), atomically release stock/quota and notify staff. Confirmed guest orders remain actionable; no automatic cancellation of confirmed no-shows. Optional managed WAF/CDN should block malicious traffic at the
  edge before the origin; paid subscription/change of DNS is not part of this patch.
- Keep financial/user data responses private and honor API cache-control.
  Only immutable hashed assets may receive long cache lifetimes. Root production build removes private build manifests and checks an allowlist for compiled artifacts; `npm run security:check` validates runtime audits, build, typecheck, unit tests and public artifact boundaries. Live stock, totals and checkout remain uncached. The sample compresses public JS/CSS/SVG, never private API or SSE.
- The sample CSP initially reports in browser console, not enforced; validate
  styles, media, images, auth, clipboard, notifications and any external API
  origins, then enforce an appropriate policy at the edge. TLS/HSTS must only
  be enabled once HTTPS works on the configured domain.
- `robots.txt` requests that all cooperative bots do not crawl. It cannot prevent
  malicious bots, direct downloads or AI training on already public source.

Production emits bounded one-minute API budget aggregates (request count, 429, 5xx, aborts, p95 upper latency bucket) with no IPs or individual request data. SSE counts exclude stream duration from latency. Set `API_METRICS_LOG=false` only if an equivalent monitoring layer is configured. Probe `/api/health/live` for process liveness and `/api/health` for schema-validated database readiness. Production fails startup if DB/schema is unavailable. Health queries are coalesced and bounded; never automatically reset a database to resolve a readiness failure.

## Optional reduced public artifacts (not default)

For an approved single Storefront variant, build one of the following and publish
**only** its chosen output folder through a static host with SPA fallback,
trusted API/upload proxy and equivalent edge controls:

```bash
npm exec -w @dopmart/storefront -- vite build                 # dist (V1)
npm exec -w @dopmart/storefront -- vite build --mode storefront-v3 # dist-v3 (V3)
```

Do not replace the default multivariant Nest artifact until the chooser and
legacy links are intentionally retired. Keep QA bundles separate. V43 can be
built without offline reference HTML, ZIP, image previews or videos:

```bash
cd prototypes/storefront-v43
npm exec -- vite build --mode public-release
```

Publish only `prototypes/storefront-v43/dist-public` in that case. Default V43
`npm run build:v43` keeps the existing demo/download behavior and is for QA.
Public-release hides its resource download UI and removes those static
reference files; it does not change the shopping logic or claim to obfuscate JS.

## Source and secret privacy

- The public GitHub repository is itself a source disclosure. The owner has chosen to keep
  it public; prior clones/forks/caches cannot be recalled. Review publication
  history and rotate any previously exposed secrets.
- Never deploy `.git`, `.env*`, `graphify-out`, SQL, backups, test fixtures,
  original Vue/TS or generated password reports. Graphify may remain intentionally
  published in the public repository, but must not be deployed by the website;
  keep production identities, credentials and runtime configuration out of public artifacts. Source map generation is explicitly
  disabled unless separately configured through a private diagnostics pipeline.
- No sensitive value may be named `VITE_*`; client environment variables and all
  browser-delivered JS can be read. Financial rules and access control must remain
  server-authoritative. Minification is not an anti-AI security mechanism.

Customer history is bounded by default (20 rows, maximum 100 per request). The Storefront variants and V43 request 5-row pages with server filtering/search/sorting and metadata counts; exact older order or checkout attempt is found with scoped id/key lookup, including deep links. Legacy clients must page to access older orders; no complete-array escape hatch. Group join
allows existing members to rejoin a full room; default maximum is 100 members,
configurable with GROUP_MAX_MEMBERS. Review actual usage before lowering it.

## Tested edge perimeter and quotas

The nginx example defaults to report-only CSP and a declared-crawler block.
Its normalized, case-insensitive API path classification ignores query strings.
All worker processes behind **one ingress** share the aggregate and route zones,
including when the ingress load-balances several API replicas. The global key is
constant across hostnames, not caller input. Limits apply before proxying the
request. Empty keys exclude non-API resources. Starting budgets:

| API lane | Per IP / minute | Shared ingress / minute | Burst IP / shared |
|---|---:|---:|---:|
| All API traffic | 3600 | 15000 | 120 / 300 |
| Login | 60 | 600 | 20 / 100 |
| Registration | 20 | 120 | 6 / 20 |
| Refresh | 180 | 1800 | 30 / 180 |
| Guest checkout | 30 | 300 | 10 / 50 |
| Guest status/recovery | 120 | 1200 | 24 / 120 |
| Checkout/quote/prepaid | 180 | 1800 | 30 / 180 |
| Upload/import | 180 | 600 | 20 / 100 |
| Expensive catalog/history reads | 360 | 3600 | 60 / 300 |
| SSE connection attempts | 180 | 1800 | 30 / 180 |

These ingress leaky-bucket rates are independent of the application's rolling
request budgets. Bursts are deliberately allowed for coworkers behind one NAT.
SSE connections have separate concurrent limits 100/IP and 400 total, with
stream buffering and compression disabled. A rejected edge request returns
HTTP 429, Retry-After and a JSON message; checkout clients should not immediately
retry. Review traffic measurements and concurrent office logins before changing
the thresholds. Do not apply a broad CAPTCHA to auth APIs, payment writes or SSE.

For several API replicas, keep a **single shared ingress**, add their verified
private addresses to `upstream dopmart_api`, allow origin ports only from that
ingress, and set each API's `TRUST_PROXY_CIDRS` to the ingress's *actual* address
or dedicated private subnet. Replicas must share the proper production DB,
signing secret, image storage, and realtime event transport. Never hardcode
replica credentials in nginx. Multiple independent ingress **machines** do not
share nginx memory zones; multiple Cloudflare data centers can also have separate
counters. For a strict cluster-wide quota, use one logical centralized ingress
or a separately designed shared limiter (such as Redis or an appropriate managed
gateway) with fail-safe behavior. Do not assume per-replica or Cloudflare Free
counters alone enforce a cluster-wide limit.

Use these reproducible local tests, after installing nginx and OpenSSL from a
trusted distribution and building the frontend artifacts:

```bash
NGINX_BIN=/usr/sbin/nginx python3 apps/storefront/deploy/verify-nginx.py
NGINX_BIN=/usr/sbin/nginx CHROMIUM_BIN=/path/to/chromium \
  python3 apps/storefront/deploy/verify-csp.py
```

Tests create ephemeral local TLS certificates and isolated loopback HTTP fixtures;
never point them at the production origin. The first tests actual nginx syntax,
forwarding, cache headers, edge quota responses and SSE timing across two mock
upstream replicas. The second needs Python Playwright and verifies browser
resource loads from compiled UI variants behind enforced CSP with mock data;
it does **not** establish real authentication, financial flows, device clients
or production network compatibility. Results are environment-specific, not production capacity guarantees.
Keep CSP report-only on real hosts until real flows pass. To enforce per verified hostname, change its entry in the
`$dopmart_csp_mode` map from `report` to `enforce` and validate/reload.
The policy permits Vue/GSAP inline CSS but not arbitrary inline/eval scripts;
Google Fonts is allowed because Admin imports it. Host API/upload endpoints
on the same origin; explicitly review any future external sources. Never add
unsafe-eval simply to suppress diagnostics.

The example is an http-context include. Ensure `variables_hash_max_size 2048;`
in the enclosing http block if nginx warns about variable hash capacity. Keep
private URLs/tokens out of access logs; the sample logs the normalized path
without its query. Protect log read permissions and retention, particularly if
a path itself contains an identifier. The legacy Storefront Dockerfile is not
a standalone production deployment for this HTTPS proxy: it supplies neither
TLS credentials nor the required Nest backend. Use the documented non-Docker
built Nest service + nginx rather than exposing that image.

## Optional Cloudflare Free edge (requires a verified owned domain and approval)

No deployed hostname, firewall, certificates, tunnel or CDN configuration was
verified in the repo; the example hostname is deliberately not a live domain.
A public GitHub repository remains public source even with Cloudflare. The
following is a deployment runbook, not a change to DNS or a subscription.

**Preferred if exposing the origin is undesirable:** use a named Cloudflare
Tunnel, not a temporary Quick Tunnel. In the Cloudflare dashboard, onboard the
approved domain (Free plan; do not purchase add-ons), create a named tunnel
and install its connector on the origin using Cloudflare's official instructions.
Store the connector token as a protected service secret, outside this repo.
Publish the chosen hostname to the nginx HTTPS service on loopback, e.g.
`https://127.0.0.1:443`; set Origin Server Name and HTTP Host Header to the
actual hostname covered by the certificate and keep TLS verification enabled.
Use DNS-validated certificates if the origin is not publicly reachable.
Bind nginx only to loopback (remove/disable any public HTTP listener) and allow
only the connector's required outbound tunnel traffic. Do not open inbound
ports 80/443/3000/5432 for this tunnel topology. If the connector is in a separate
container/host, use a dedicated private interface and firewall allowlist instead.
See [named tunnel setup](https://developers.cloudflare.com/tunnel/get-started/).

For a **same-machine connector only**, replace the direct public TLS listener
with `listen 127.0.0.1:443 ssl;` and add these directives to that server after
ensuring no untrusted local process/network client can reach the listener:

```nginx
set_real_ip_from 127.0.0.1/32;
real_ip_header CF-Connecting-IP;
real_ip_recursive off;
```

Nginx then overwrites X-Forwarded-For from its validated visitor address; the API
continues trusting only nginx, not arbitrary Cloudflare/header input. Adjust
the exact trusted connector address if it uses another private interface.
Do not enable the real-IP snippet on the direct public listener. Test actual
client addresses and forged forwarding headers from outside before release.

If using a conventional public proxied DNS record instead of a tunnel, enable
Full (strict) TLS only after installing a matching valid origin certificate.
Restrict 443 at the firewall to verified Cloudflare IPv4 and IPv6 ranges and
update the allowlist when those ranges change; ensure origin management/SSH stays
separately accessible. Require zone-/hostname-specific authenticated origin pulls
with a dedicated client certificate where supported and configured. A shared
Cloudflare IP or shared AOP certificate alone does not identify your zone.
Only trust CF-Connecting-IP from the configured, authenticated ingress.
Never fall back to Flexible TLS or expose the backend. See [origin protection](https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/),
[Cloudflare IP ranges](https://www.cloudflare.com/ips/),
[Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/)
and [authenticated origin pulls](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/).

Free-plan WAF settings (verify dashboard options before activating):

1. Enable the Free Managed Ruleset and review Security Events for false positives.
   Prefer block actions for clearly malicious path probes; do not blanket-block
   offices, mobile user agents, or authenticated group-order traffic.
2. In AI Crawl Control, set **Training = Block**, and for an internal employee
   shop also Search and Agent = Block if that matches the owner's discoverability
   policy. Enable managed robots directives if desired. A declared-crawler
   fallback is configured in nginx: change `$dopmart_crawl_policy` hostname entry
   to `allow` to disable just that block. `robots.txt` is editable advisory
   policy; malicious bots may lie about identity. Public repo history cannot be
   protected by a website bot setting.
3. Free currently supports one rate-limit rule. Use it only for the login URLs
   (Path equals `/api/auth/login` OR `/api/customer/login`; include recognized
   case/trailing-slash variants if needed). Select source IP, a starting threshold
   of 30 requests per 10 seconds and Block for the shortest available duration;
   review office-wide traffic. Leave the finer guest/status, checkout, upload,
   expensive reads, SSE and aggregate limits to the single shared nginx ingress.
   Cloudflare Free throttles per data center/IP, not as one strict global counter.
4. Leave generic Bot Fight Mode off initially: on Free it can challenge mobile/API
   clients and cannot be skipped by a WAF rule. Enable only following a separate
   real-device/SSE/checkout compatibility test. Do not add mandatory Turnstile
   or inject challenge scripts into the JSON API. If a future interactive browser
   challenge is needed, scope it to a verified login form and validate server-side.
5. Do not use Cache Everything. Bypass CDN cache on `/api` and HTML/variant
   entrypoints; respect origin Cache-Control and cache immutable hashed public
   assets only. Verify SSE arrives without buffering and does not get cached.
   Monitor for WAF false positives and confirm actual TLS/no mixed content.

References: [Free bot features](https://developers.cloudflare.com/bots/plans/free/),
[AI traffic policy](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/),
[WAF plan capabilities](https://developers.cloudflare.com/waf/),
[rate limiting configuration](https://developers.cloudflare.com/waf/rate-limiting-rules/),
[rate counter semantics](https://developers.cloudflare.com/waf/rate-limiting-rules/request-rate/)
and [Bot Fight Mode compatibility](https://developers.cloudflare.com/bots/get-started/bot-fight-mode/).

**No Cloudflare/domain required:** deploy directly behind the tested nginx
configuration with a valid certificate and firewall rules, exposing only
80 (HTTPS redirect) and 443, API/DB loopback, management via separately secured
access. For an employee-only site, VPN or verified identity gateway provides
stronger access protection than a public User-Agent filter.

### Optional static Admin/V43 vhosts

The Nest Storefront remains the default multivariant host. If independently
hosting Admin or V43, copy **only the TLS server block** in the same http context
(the rate maps/zones/upstream above it must be declared once). Replace its
hostname in `server_name`, Host check, certificate paths and CSP/crawler maps,
and set `root` to the absolute approved static artifact path. Remove its last
asset-compression proxy location and final generic `location /` proxy; replace
them with:

```nginx
# Example only, use the real installed artifact path:
root /srv/dopmart/admin-dist;
include /etc/nginx/snippets/dopmart-static-frontend-locations.conf;
```

Copy the included file from `apps/storefront/deploy`. It serves only built
assets, preserves API and SSE routing, proxies verified public product images,
never falls back to SPA HTML for missing source/download files, and gives
year-long cache only to hashed assets. The generic fallback/HTML uses
revalidation. Add a matching HTTP redirect server for that hostname only if
using direct public TLS. Keep Admin access behind the corporate VPN or approved
identity gateway; do not publish its host simply for testing. For V43 set
the root to the approved `dist-public`, not its normal QA bundle. V43 native hash URLs work on a static host; its
Vite-only compatibility redirects for older /live/... URLs are not automatically
provided by a generic static host. Preserve the existing redirect service or
explicitly validate/migrate those old bookmarks before replacing it.
