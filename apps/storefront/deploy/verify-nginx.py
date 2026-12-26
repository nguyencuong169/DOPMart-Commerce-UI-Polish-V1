#!/usr/bin/env python3
"""Isolated nginx syntax/TLS/perimeter smoke. Never sends requests to production.

NGINX_BIN=/path/to/nginx python3 apps/storefront/deploy/verify-nginx.py
Uses two loopback HTTP fixtures and a temporary self-signed TLS certificate.
"""
import concurrent.futures
import http.client
import http.server
import json
import os
from pathlib import Path
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import time


class Upstream(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        pass

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        self.do_GET()

    def do_GET(self):
        if self.path.lower().split("?")[0] == "/api/commerce/notifications/events":
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.end_headers()
            try:
                self.wfile.write(b"data: first\n\n")
                self.wfile.flush()
                time.sleep(1.5)
                self.wfile.write(b"data: second\n\n")
                self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                pass
            self.close_connection = True
            return
        if self.path.startswith("/assets/"):
            body = b"/* immutable public asset */" + b"x" * 2048
            mime = "application/javascript"
            cache = "public, max-age=31536000, immutable"
        elif self.path == "/robots.txt":
            body = b"User-agent: *\nDisallow: /\n"
            mime, cache = "text/plain", "public, max-age=0, must-revalidate"
        else:
            body = json.dumps({
                "replica": self.server.server_port,
                "client": self.headers.get("X-Forwarded-For"),
                "scheme": self.headers.get("X-Forwarded-Proto"),
            }).encode()
            mime, cache = "application/json", "no-store"
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", cache)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def run():
    binary = os.environ.get("NGINX_BIN") or shutil.which("nginx")
    if not binary:
        raise SystemExit("Set NGINX_BIN to an installed/extracted nginx binary")
    source = Path(__file__).with_name("nginx.conf").read_text()
    fixtures = [http.server.ThreadingHTTPServer(("127.0.0.1", 0), Upstream) for _ in range(2)]
    for fixture in fixtures:
        threading.Thread(target=fixture.serve_forever, daemon=True).start()
    try:
        with tempfile.TemporaryDirectory(prefix="dopmart-nginx-") as tmp:
            directory = Path(tmp)
            certificate, key = directory / "cert.pem", directory / "key.pem"
            subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                            "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1",
                            "-keyout", str(key), "-out", str(certificate)],
                           check=True, capture_output=True)
            https_port, http_port = free_port(), free_port()
            config = source.replace("mart.example.com", "localhost")
            config = config.replace("listen 80;", f"listen 127.0.0.1:{http_port};")
            config = config.replace("listen 443 ssl;", f"listen 127.0.0.1:{https_port} ssl;")
            config = config.replace("/etc/letsencrypt/live/localhost/fullchain.pem", str(certificate))
            config = config.replace("/etc/letsencrypt/live/localhost/privkey.pem", str(key))
            config = config.replace("/var/log/nginx/dopmart-access.log", str(directory / "access.log"))
            config = config.replace("server 127.0.0.1:3000;",
                "\n  ".join(f"server 127.0.0.1:{fixture.server_port};" for fixture in fixtures))
            # First exercise the production default report-only mode.
            for folder in ["body", "proxy", "fastcgi", "uwsgi", "scgi"]:
                (directory / folder).mkdir()
            wrapper = directory / "nginx.conf"
            wrapper.write_text(f"""
worker_processes 2;
error_log {directory}/error.log notice;
pid {directory}/nginx.pid;
events {{ worker_connections 1024; }}
http {{
  access_log off;
  variables_hash_max_size 2048;
  client_body_temp_path {directory}/body;
  proxy_temp_path {directory}/proxy;
  fastcgi_temp_path {directory}/fastcgi;
  uwsgi_temp_path {directory}/uwsgi;
  scgi_temp_path {directory}/scgi;
{config}
}}
""")
            cmd = [binary, "-p", str(directory), "-c", str(wrapper)]
            subprocess.run(cmd + ["-t"], check=True)
            server = subprocess.Popen(cmd + ["-g", "daemon off;"])
            ctx = ssl.create_default_context(cafile=str(certificate))

            def https(path, *, method="GET", sender="127.0.0.1", headers=None):
                conn = http.client.HTTPSConnection("127.0.0.1", https_port, timeout=5,
                    context=ctx, source_address=(sender, 0))
                try:
                    conn.request(method, path, body=b"" if method == "POST" else None,
                        headers={"Host": "localhost", **(headers or {})})
                    r = conn.getresponse()
                    return r.status, dict((k.lower(), v) for k, v in r.getheaders()), r.read()
                finally:
                    conn.close()
            try:
                for _ in range(50):
                    try:
                        assert https("/")[0] == 200
                        break
                    except (OSError, http.client.HTTPException):
                        time.sleep(.05)
                else:
                    raise AssertionError("nginx did not start")

                c = http.client.HTTPConnection("127.0.0.1", http_port, timeout=3)
                c.request("GET", "/", headers={"Host":"localhost"})
                assert c.getresponse().status == 308
                c.close()

                status, h, _ = https("/")
                assert status == 200 and h.get("strict-transport-security")
                assert "script-src 'self'" in h["content-security-policy-report-only"]
                assert "content-security-policy" not in h
                assert https("/", headers={"Host": "untrusted.example"})[0] == 421
                for path in ["/.env", "/.git/config", "/src/main.ts", "/graphify-out/graph.json", "/docs", "/assets/file.js.map"]:
                    assert https(path)[0] == 404, path
                assert https("/", headers={"User-Agent": "GPTBot/1.0"})[0] == 403
                assert https("/robots.txt", headers={"User-Agent": "GPTBot/1.0"})[0] == 200
                status, h, _ = https("/assets/example-ABCDEFGH.js", headers={"Accept-Encoding":"gzip"})
                assert status == 200 and "immutable" in h["cache-control"] and h.get("content-encoding") == "gzip"
                assert https("/")[1]["cache-control"] == "no-store"

                status, h, data = https("/api/test?secret=do-not-log",
                    sender="127.0.0.4", headers={"X-Forwarded-For":"198.51.100.99"})
                assert status == 200 and h["cache-control"] == "no-store"
                assert json.loads(data)["client"] == "127.0.0.4" and json.loads(data)["scheme"] == "https"
                assert "do-not-log" not in (directory / "access.log").read_text()

                # Same caller's login budget trips before aggregate capacity;
                # query changes and route case cannot select a new bucket.
                with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
                    login = list(pool.map(lambda i: https(f"/API/customer/login?attempt={i}", method="POST"), range(30)))
                assert any(status == 429 and h.get("retry-after") == "60" and json.loads(body)["code"]=="RATE_LIMITED" for status, h, body in login)
                assert any(status == 200 for status, _, _ in login)

                # Guest recovery polling has a distinct budget and cannot burn
                # the guest checkout lane for a coworker sharing the same IP.
                with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
                    guest_status = list(pool.map(lambda i: https(f"/api/commerce/guest/status?attempt={i}", method="POST", sender="127.0.0.5"), range(35)))
                assert any(status == 429 for status, _, _ in guest_status)
                assert https("/api/commerce/guest/checkout", method="POST", sender="127.0.0.5")[0] == 200

                # Distinct source IPs cannot evade a shared ingress global
                # registration bucket, and traffic reaches both replicas.
                with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
                    reg = list(pool.map(lambda i: https("/api/customer/register", method="POST", sender=f"127.0.0.{10+i}"), range(45)))
                replicas = {json.loads(body)["replica"] for status, _, body in reg if status == 200}
                assert len(replicas) == 2 and any(status == 429 for status, _, _ in reg)

                conn = http.client.HTTPSConnection("127.0.0.1", https_port, context=ctx, timeout=5)
                start = time.monotonic()
                conn.request("GET", "/api/commerce/notifications/events", headers={"Host":"localhost", "Accept-Encoding":"gzip"})
                r = conn.getresponse()
                first = r.readline()
                elapsed = time.monotonic() - start
                assert r.status == 200 and first == b"data: first\n" and elapsed < 1.0, elapsed
                assert not r.getheader("Content-Encoding")
                r.read()
                conn.close()
                print(f"PASS: TLS, source denial, crawler policy, safe cache/log, forwarding trust, login/global limits, SSE first event {elapsed:.3f}s")
                print(f"Login 429: {sum(status==429 for status,_,_ in login)}/30; global registration 429: {sum(status==429 for status,_,_ in reg)}/45; upstream replicas={len(replicas)}; guest status 429: {sum(status==429 for status,_,_ in guest_status)}/35, checkout still allowed")
            finally:
                server.terminate()
                try:
                    server.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    server.kill()
                    server.wait()

            # Separately exercise the opt-in enforcement switch and aggregate
            # API bucket across unrelated paths at a reduced test-only rate.
            # This avoids unnecessarily flooding even the isolated fixtures.
            low_config = wrapper.read_text().replace("localhost report;", "localhost enforce;")
            low_config = low_config.replace("zone=dopmart_api_global:1m rate=250r/s",
                                            "zone=dopmart_api_global:1m rate=6r/s")
            low_config = low_config.replace("zone=dopmart_api_global burst=300", "zone=dopmart_api_global burst=4")
            wrapper.write_text(low_config)
            subprocess.run(cmd + ["-t"], check=True)
            server = subprocess.Popen(cmd + ["-g", "daemon off;"])
            try:
                for _ in range(50):
                    try:
                        assert "content-security-policy" in https("/")[1]
                        break
                    except (OSError, http.client.HTTPException):
                        time.sleep(.05)
                else:
                    raise AssertionError("nginx low-budget instance did not start")
                with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
                    aggregate = list(pool.map(lambda i: https(
                        ["/api/a", "/api/b", "/api/products", "/api/commerce/orders"][i % 4],
                        sender=f"127.0.0.{100+i}"), range(30)))
                assert any(status == 200 for status, _, _ in aggregate)
                assert any(status == 429 for status, _, _ in aggregate)
                assert https("/assets/example-ABCDEFGH.js")[0] == 200
                print(f"PASS: per-host CSP report/enforce and shared cross-route API aggregate (test-only 6r/s): {sum(status==429 for status,_,_ in aggregate)}/30 throttled; asset still served")
            finally:
                server.terminate()
                try:
                    server.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    server.kill()
                    server.wait()
    finally:
        for fixture in fixtures:
            fixture.shutdown()
            fixture.server_close()


if __name__ == "__main__":
    run()
