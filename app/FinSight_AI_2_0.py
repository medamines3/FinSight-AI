"""FinSight AI 3.2 – Lokaler Python-Server (Python 3.9+, keine externen Pakete).

Bewahrt das vollständige Sicherheitsmodell des Originals:
- Bindet ausschließlich an 127.0.0.1 (zufälliger freier Port)
- Pro-Start-Sitzungstoken (X-Session) + Host- & Origin-Prüfung
- Strenge Ziel-Validierung für den HTTPS-Endpunkt
- Windows Credential Manager (Advapi32.dll) unter Finanzplanung.Studio.n8n.v1
- Keine Weiterleitung ohne explizite Benutzeraktion

Verwendung:
1. Optional zuerst `npm run build` ausführen, damit der Ordner `dist/` existiert.
2. `python FinSight_AI_2_0.py` starten.
   Die Oberfläche öffnet sich automatisch im Standardbrowser.
"""
import base64
import ctypes as ct
import http.client
import json
import mimetypes
import os
import pathlib
import re
import secrets
import ssl
import threading
import webbrowser
from ctypes import wintypes as wt
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = pathlib.Path(__file__).resolve().parent
DIST = ROOT / "dist"
TOKEN = secrets.token_hex(24)
TARGET = re.compile(
    r"https://([a-z0-9][a-z0-9-]*\.app\.n8n\.cloud)(/webhook/[a-zA-Z0-9_-]+/chat/?)"
)


class Credential(ct.Structure):
    _fields_ = [
        ("Flags", wt.DWORD),
        ("Type", wt.DWORD),
        ("TargetName", wt.LPWSTR),
        ("Comment", wt.LPWSTR),
        ("LastWritten", wt.FILETIME),
        ("CredentialBlobSize", wt.DWORD),
        ("CredentialBlob", ct.c_void_p),
        ("Persist", wt.DWORD),
        ("AttributeCount", wt.DWORD),
        ("Attributes", ct.c_void_p),
        ("TargetAlias", wt.LPWSTR),
        ("UserName", wt.LPWSTR),
    ]


def vault(op, data=None):
    if os.name != "nt":
        raise OSError("Windows required")
    lib = ct.WinDLL("Advapi32.dll", use_last_error=True)
    ptr = ct.POINTER(Credential)
    key = "Finanzplanung.Studio.n8n.v1"
    lib.CredWriteW.argtypes = [ptr, wt.DWORD]
    lib.CredReadW.argtypes = [wt.LPCWSTR, wt.DWORD, wt.DWORD, ct.POINTER(ptr)]
    lib.CredDeleteW.argtypes = [wt.LPCWSTR, wt.DWORD, wt.DWORD]
    lib.CredFree.argtypes = [ct.c_void_p]
    lib.CredFree.restype = None

    if op == "save":
        raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
        if len(raw) > 2560:
            raise ValueError()
        buf = ct.create_string_buffer(raw)
        cred = Credential(
            Type=1,
            TargetName=key,
            UserName="Finanzplanung",
            Persist=2,
            CredentialBlobSize=len(raw),
            CredentialBlob=ct.addressof(buf),
        )
        if not lib.CredWriteW(ct.byref(cred), 0):
            raise ct.WinError(ct.get_last_error())
        return

    if op == "delete":
        if not lib.CredDeleteW(key, 1, 0) and ct.get_last_error() != 1168:
            raise ct.WinError(ct.get_last_error())
        return

    p = ptr()
    if not lib.CredReadW(key, 1, 0, ct.byref(p)):
        if ct.get_last_error() == 1168:
            return None
        raise ct.WinError(ct.get_last_error())
    try:
        return json.loads(
            ct.string_at(p.contents.CredentialBlob, p.contents.CredentialBlobSize)
        )
    finally:
        lib.CredFree(p)


def checked(data):
    if not isinstance(data, dict):
        raise ValueError()
    url, user, pw = (data.get(k) for k in ("url", "user", "pw"))
    if (
        not all(isinstance(s, str) and s for s in (url, user, pw))
        or ":" in user
        or not TARGET.fullmatch(url)
    ):
        raise ValueError()
    return (
        TARGET.fullmatch(url).groups(),
        "Basic " + base64.b64encode((user + ":" + pw).encode("utf-8")).decode("ascii"),
    )


def saved():
    try:
        data = vault("read")
        if data:
            checked(data)
        return bool(data)
    except (OSError, ValueError):
        return False


def forward(host, path, auth, payload):
    conn = http.client.HTTPSConnection(
        host, timeout=170, context=ssl.create_default_context()
    )
    try:
        conn.request(
            "POST",
            path,
            body=payload,
            headers={
                "Authorization": auth,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
        )
        resp = conn.getresponse()
        if resp.status != 200:
            return (resp.status if 400 <= resp.status < 600 else 502), b"{}"
        raw = resp.read(2_000_001)
        if len(raw) > 2_000_000:
            return 502, b"{}"
        return 200, raw
    finally:
        conn.close()


import urllib.request

# Only these publisher endpoints can be contacted. No redirects or user credentials.
FEED_URLS = frozenset([
    "https://www.tagesschau.de/wirtschaft/konjunktur/index~rss2.xml",
    "https://www.tagesschau.de/wirtschaft/unternehmen/index~rss2.xml",
    "https://www.tagesschau.de/wirtschaft/finanzen/index~rss2.xml",
    "https://www.tagesschau.de/wirtschaft/index~rss2.xml",
    "https://newsfeed.zeit.de/wirtschaft/index",
    "https://www.n-tv.de/wirtschaft/rss",
    "https://www.faz.net/rss/aktuell/wirtschaft/",
    "https://www.handelsblatt.com/contentexport/feed/wirtschaft",
    "https://de.investing.com/rss/news_11.rss",
    "https://rss.dw.com/xml/rss-de-eco",
    "https://www.investing.com/rss/news_95.rss",
    "https://rss.dw.com/xml/rss-en-bus",
    "https://www.ecb.europa.eu/rss/press.html",
    "https://www.ecb.europa.eu/rss/statpress.html",
    "https://oilprice.com/rss/main",
    "https://www.cnbc.com/id/19836768/device/rss/rss.html",
    "https://feeds.bbci.co.uk/news/business/rss.xml",
    "https://www.investing.com/rss/news_25.rss"
])

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def read_feed(url):
    if not isinstance(url, str) or url not in FEED_URLS:
        return 400, b""
    req = urllib.request.Request(url, headers={
        "User-Agent": "FinSight-AI-Reader/1.0",
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml",
    })
    try:
        with urllib.request.build_opener(NoRedirect).open(req, timeout=7) as response:
            raw = response.read(2_000_001)
            if len(raw) > 2_000_000 or not any(tag in raw[:4096].lower() for tag in (b"<rss", b"<feed", b"<rdf:rdf")):
                return 502, b""
            return 200, raw
    except (OSError, http.client.HTTPException):
        return 502, b""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, data=b"{}", kind="application/json", extra_csp=False):
        self.send_response(status)
        self.send_header("Content-Type", kind + ("; charset=utf-8" if kind.startswith(("text/", "application/json", "application/javascript")) else ""))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if extra_csp:
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; script-src 'self' 'unsafe-inline'; "
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
                "font-src 'self' data: https://fonts.gstatic.com; "
                "img-src 'self' blob: data: https://upload.wikimedia.org; "
                "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
            )
        if hasattr(self, "storage"):
            self.send_header("X-Storage", self.storage)
        self.end_headers()
        self.wfile.write(data)

    def serve_index(self):
        index_path = DIST / "index.html"
        if not index_path.is_file():
            fallback = (
                "<!doctype html><html lang='de'><meta charset='utf-8'>"
                "<title>FinSight AI 3.2</title><body style='font-family:sans-serif;padding:40px'>"
                "<h1>FinSight AI 3.2</h1>"
                "<p>Bitte erstellen Sie zuerst das Frontend mit <code>npm run build</code>.</p>"
                "</body></html>"
            ).encode("utf-8")
            return self.reply(503, fallback, "text/html", extra_csp=True)

        html = index_path.read_text(encoding="utf-8")
        config_script = (
            f"<script>window.__FINSIGHT_CONFIG__="
            f'{json.dumps({"sessionToken": TOKEN, "vaultReady": saved(), "mode": "python"})}'
            f";</script>"
        )
        html = html.replace("</head>", config_script + "</head>", 1)
        return self.reply(200, html.encode("utf-8"), "text/html", extra_csp=True)

    def do_GET(self):
        if self.headers.get("Host") != self.server.address:
            return self.reply(404)

        req_path = self.path.split("?", 1)[0]
        if req_path == "/" or req_path == "/index.html":
            return self.serve_index()

        # Serve static assets safely inside DIST
        rel = req_path.lstrip("/")
        candidate = (DIST / rel).resolve()
        try:
            candidate.relative_to(DIST.resolve())
        except ValueError:
            return self.reply(403)

        if candidate.is_file():
            mime, _ = mimetypes.guess_type(str(candidate))
            return self.reply(200, candidate.read_bytes(), mime or "application/octet-stream")

        return self.serve_index()

    def do_POST(self):
        if (
            self.path not in ("/chat", "/forget", "/market-feed")
            or self.headers.get("Host") != self.server.address
            or self.headers.get("Origin") != "http://" + self.server.address
            or self.headers.get("X-Session") != TOKEN
        ):
            return self.reply(403)

        if self.path == "/forget":
            try:
                vault("delete")
            except OSError:
                return self.reply(503)
            return self.reply(200)

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 32768:
                return self.reply(413)
            payload = json.loads(self.rfile.read(length))
            if self.path == "/market-feed":
                if not isinstance(payload, dict) or set(payload) != {"feed"}:
                    return self.reply(400)
                status, raw = read_feed(payload["feed"])
                return self.reply(status, raw, "text/plain; charset=utf-8")
            if not (
                isinstance(payload, dict)
                and set(payload) == {"chatInput", "sessionId", "action"}
                and payload["action"] == "sendMessage"
                and isinstance(payload["chatInput"], str)
                and isinstance(payload["sessionId"], str)
            ):
                return self.reply(400)
        except ValueError:
            return self.reply(400)

        mode = self.headers.get("X-Mode")
        try:
            if mode == "saved":
                data = vault("read")
            elif mode in ("once", "remember"):
                data = json.loads(
                    base64.b64decode(self.headers.get("X-Login", ""), validate=True)
                )
            else:
                return self.reply(400)
            target, auth = checked(data)
        except (ValueError, OSError):
            return self.reply(409)

        try:
            result = forward(*target, auth, json.dumps(payload).encode("utf-8"))
        except TimeoutError:
            return self.reply(504)
        except (OSError, http.client.HTTPException):
            return self.reply(502)

        if mode == "remember" and result[0] == 200:
            try:
                vault("save", data)
            except (OSError, ValueError):
                self.storage = "failed"
            else:
                self.storage = "saved"

        self.reply(*result)


def start():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    srv.address = "127.0.0.1:" + str(srv.server_port)
    return srv


if __name__ == "__main__":
    with start() as server:
        url = "http://" + server.address + "/"
        print("FinSight AI 3.2: " + url + "   |   Stop: Strg+C", flush=True)
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
