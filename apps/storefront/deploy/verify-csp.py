#!/usr/bin/env python3
"""Browser CSP smoke against compiled frontend artifacts and local JSON fixtures.

Run after builds, with Playwright for Python available:
NGINX_BIN=/path/to/nginx CHROMIUM_BIN=/path/to/chromium python3 apps/storefront/deploy/verify-csp.py
No production APIs or external URLs are contacted. A local TLS fixture is used.
This is a route/asset-policy smoke, not an end-to-end authentication/commerce test.
"""
import http.server
import json
import mimetypes
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import threading
import time
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeout

DEPLOY = Path(__file__).resolve().parent
REPO = DEPLOY.parents[2]
PRODUCT = {
    "id": "qa-item", "sku": "QA-ITEM", "name": "Sữa QA", "category": "drinks", "price": 12000, "oldPrice": None,
    "badge": "", "isNew": True, "isFeatured": True, "desc": "Fixture", "unit": "Hộp", "brand": "QA",
    "origin": "", "shelfLife": "", "calories": "", "sugar": "", "sodium": "", "protein": "",
    "inventory": {"quantity": 20}, "imagePath": "/uploads/products/sku-00058/studio-carton.webp",
}
STAFF = {"id":"qa-staff","name":"QA","email":"qa@example.invalid","role":"SUPER_ADMIN"}


class FrontendFixture(http.server.BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        if path.startswith("/api/"):
            data, status, mime = [], 200, "application/json"
            if path == "/api/products":
                data = [PRODUCT]
            elif path == "/api/products/qa-item":
                data = PRODUCT
            elif path == "/api/categories":
                data = [{"id": "drinks", "name": "Đồ uống"}]
            elif path == "/api/auth/session":
                data = STAFF
            elif path.endswith("/events"):
                data, mime = b": fixture\n\n", "text/event-stream"
            elif "/customer/" in path:
                data, status = {}, 401
            body = data if isinstance(data, bytes) else json.dumps(data).encode()
        elif path.startswith("/uploads/"):
            image = (REPO / "apps/api" / path.lstrip("/")).resolve()
            if not image.is_relative_to(REPO / "apps/api/uploads") or not image.is_file():
                status, body, mime = 404, b"", "text/plain"
            else:
                status, body, mime = 200, image.read_bytes(), mimetypes.guess_type(image)[0] or "image/webp"
        else:
            root = self.server.artifact
            file = (root / path.lstrip("/")).resolve()
            if path == "/" or not file.is_file() and not Path(path).suffix:
                remembered = next((part.strip().split("=",1)[1] for part in self.headers.get("Cookie","").split(";") if part.strip().startswith("dop_storefront_ui=")), "v1")
                version = parse_qs(urlsplit(self.path).query).get("ui", [remembered])[0]
                version = version if version in ("v1", "v2", "v3") else "v1"
                name = f"index-{version}.html" if root.name == "dist-dual" and version != "v1" else "index.html"
                file = root / name
            if not file.is_relative_to(root) or not file.is_file():
                status, body, mime = 404, b"", "text/plain"
            else:
                status, body, mime = 200, file.read_bytes(), mimetypes.guess_type(file)[0] or "application/octet-stream"
                if root.name == "dist-dual" and file.suffix == ".html":
                    body = body.replace(b"</head>", b'<meta name="dop-storefront-switch" content="enabled"></head>')
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def run():
    binary = os.environ.get("NGINX_BIN") or shutil.which("nginx")
    chromium = os.environ.get("CHROMIUM_BIN")
    if not binary or not chromium:
        raise SystemExit("Set NGINX_BIN and CHROMIUM_BIN")
    artifacts = [REPO / "apps/storefront/dist-dual", REPO / "apps/admin/dist", REPO / "prototypes/storefront-v43/dist-public"]
    fixtures = []
    try:
        for path in artifacts:
            assert (path / "index.html").is_file(), f"Build artifact missing: {path.name}"
            fixture = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FrontendFixture)
            fixture.artifact = path.resolve()
            threading.Thread(target=fixture.serve_forever, daemon=True).start()
            fixtures.append(fixture)
        with tempfile.TemporaryDirectory(prefix="dop-csp-") as tmp:
            temp = Path(tmp)
            crt, key = temp / "cert.pem", temp / "key.pem"
            subprocess.run(["openssl","req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=localhost",
                            "-addext","subjectAltName=DNS:localhost,IP:127.0.0.1","-keyout",str(key),"-out",str(crt)],
                           check=True, capture_output=True)
            ports = [free_port() for _ in fixtures]
            config = DEPLOY.joinpath("nginx.conf").read_text().replace("mart.example.com", "localhost")
            config = config.replace("listen 80;", f"listen 127.0.0.1:{free_port()};")
            config = config.replace("listen 443 ssl;", f"listen 127.0.0.1:{ports[0]} ssl;")
            config = config.replace("/etc/letsencrypt/live/localhost/fullchain.pem",str(crt))
            config = config.replace("/etc/letsencrypt/live/localhost/privkey.pem",str(key))
            config = config.replace("/var/log/nginx/dopmart-access.log",str(temp/"access.log"))
            config = config.replace("localhost report;", "localhost enforce;")
            config = config.replace("server 127.0.0.1:3000;",f"server 127.0.0.1:{fixtures[0].server_port};")
            block = config[config.rfind("\nserver {"):]
            for i in [1,2]:
                name = f"dopmart_fixture_{i}"
                config += f"\nupstream {name} {{ server 127.0.0.1:{fixtures[i].server_port}; }}\n"
                # Exercise the optional production static-host stanza itself.
                static = DEPLOY.joinpath("nginx-static-frontend-locations.conf").read_text()
                static = static.replace("http://dopmart_api", f"http://{name}")
                prefix = block[:block.index("  # Compress public compiled assets only.")]
                prefix = prefix.replace(f":{ports[0]} ssl", f":{ports[i]} ssl").replace("http://dopmart_api", f"http://{name}")
                config += prefix + f"\nroot {artifacts[i]};\n" + static + "\n}\n"
            for folder in ["body","proxy","fastcgi","uwsgi","scgi"]:
                (temp/folder).mkdir()
            wrapper = temp / "nginx.conf"
            wrapper.write_text(f"""worker_processes 2;
error_log {temp}/error.log notice;
pid {temp}/nginx.pid;
events {{ worker_connections 1024; }}
http {{ access_log off; variables_hash_max_size 2048;
types {{ text/html html; application/javascript js; text/css css; application/json json; image/svg+xml svg;
image/webp webp; image/png png; image/jpeg jpg jpeg; font/woff2 woff2; font/woff woff; text/plain txt; }}
client_body_temp_path {temp}/body;
proxy_temp_path {temp}/proxy;
fastcgi_temp_path {temp}/fastcgi;
uwsgi_temp_path {temp}/uwsgi;
scgi_temp_path {temp}/scgi;
{config}
}}
""")
            command = [binary,"-p",str(temp),"-c",str(wrapper)]
            subprocess.run(command + ["-t"], check=True)
            server = subprocess.Popen(command+["-g","daemon off;"])
            try:
                time.sleep(.2)
                issues, rows = [], []
                with sync_playwright() as playwright:
                    browser = playwright.chromium.launch(executable_path=chromium, args=["--no-sandbox"])
                    # New context per UI avoids variant cache/session interactions.
                    def check(label, origin, paths, admin=False):
                        context = browser.new_context(viewport={"width":1440,"height":900}, ignore_https_errors=True)
                        context.route("**/*", lambda route: route.continue_() if urlsplit(route.request.url).hostname in ["localhost","127.0.0.1"] else route.abort())
                        context.add_init_script("""window.__csp=[];addEventListener('securitypolicyviolation', e=>{
                          window.__csp.push({directive:e.effectiveDirective,blocked:e.blockedURI,disposition:e.disposition})});""")
                        if label in ("v1","v2","v3"):
                            context.add_cookies([{"name":"dop_storefront_ui","value":label,"url":origin}])
                        if admin:
                            context.add_init_script("localStorage.setItem('dopmart_access','fixture-access');localStorage.setItem('dopmart_refresh','fixture-refresh');localStorage.setItem('dopmart_staff',"+json.dumps(json.dumps(STAFF))+");")
                        page = context.new_page()
                        for index,path in enumerate(paths):
                            print("Checking",label,path,flush=True)
                            observed = []
                            errors = []
                            def on_console(msg):
                                if "Content Security Policy" in msg.text or "violates the following Content Security" in msg.text:
                                    observed.append(msg.text[:250])
                            def on_error(err):
                                errors.append(str(err)[:160])
                            page.on("console",on_console)
                            page.on("pageerror",on_error)
                            # Hash routes require a fresh document for response-header evidence.
                            target = path.replace("/#", f"/?cspcheck={index}#", 1) if path.startswith("/#") else path
                            response = page.goto(origin+target,wait_until="domcontentloaded",timeout=15000)
                            assert response and response.status==200 and response.headers.get("content-security-policy"), (label,path)
                            # Locator polling avoids Playwright wait_for_function's string eval,
                            # which would create a test-induced CSP violation.
                            for _ in range(60):
                                try:
                                    if page.locator("#app").count() and len(page.locator("#app").inner_text(timeout=1000).strip()) > 8: break
                                except PlaywrightTimeout:
                                    pass
                                page.wait_for_timeout(250)
                            else: raise AssertionError((label,path,"app did not mount",page.url,page.locator("body").inner_text()[:200],observed[:2],errors[:2]))
                            page.wait_for_timeout(550)
                            violations = page.evaluate("() => window.__csp")
                            page.remove_listener("console",on_console)
                            page.remove_listener("pageerror",on_error)
                            rows.append((label,path,len(violations),len(errors)))
                            print("RESULT",label,path,"CSP",len(violations),"page errors",len(errors),flush=True)
                            if violations or observed:
                                issues.append((label,path,violations,observed[:3]))
                        context.close()
                    for variant in ["v1","v2","v3"]:
                        paths = ["/", "/products", "/product?id=qa-item", "/deals", "/cart","/checkout","/login","/group-orders","/rao-vat"]
                        if variant != "v2":
                            paths.append("/prepaid")
                        check(variant,f"https://localhost:{ports[0]}",
                            paths)
                    check("Admin",f"https://localhost:{ports[1]}",
                        ["/","/products","/combos","/inventory","/orders","/prepaid","/reports"],admin=True)
                    check("Admin login",f"https://localhost:{ports[1]}",["/login"])
                    check("V43",f"https://localhost:{ports[2]}",
                        ["/", "/#san-pham","/#dang-nhap","/#gio-hang","/#dat-hang-nhom", "/#voucher"])
                    browser.close()
                print(json.dumps({"routes":rows,"violations":issues},ensure_ascii=False))
                assert not issues, "CSP violations detected; keep report-only until resolved"
                print(f"PASS: {len(rows)} compiled route/asset smoke loads in enforced local CSP")
            finally:
                server.terminate()
                server.wait(timeout=5)
    finally:
        for fixture in fixtures:
            fixture.shutdown()
            fixture.server_close()


if __name__ == "__main__":
    run()
