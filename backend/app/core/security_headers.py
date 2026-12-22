"""HTTP security headers added to every API response."""

from fastapi import FastAPI, Request

# Swagger UI / ReDoc load scripts and styles from a CDN: no strict CSP on those pages.
DOCS_PATHS = frozenset({"/docs", "/docs/oauth2-redirect", "/redoc", "/openapi.json"})

BASE_HEADERS = {
    "X-Content-Type-Options": "nosniff",  # no MIME sniffing
    "X-Frame-Options": "DENY",  # no clickjacking through iframes
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-site",
}
# The API only returns JSON: nothing may be loaded or framed from its responses.
API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
HSTS = "max-age=31536000; includeSubDomains"


def install_security_headers(app: FastAPI, *, production: bool) -> None:
    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        headers = response.headers
        for name, value in BASE_HEADERS.items():
            headers.setdefault(name, value)
        path = request.url.path
        if path not in DOCS_PATHS:
            headers.setdefault("Content-Security-Policy", API_CSP)
        if path.startswith("/api/"):
            headers.setdefault("Cache-Control", "no-store")  # never cache personal data
        if production:
            headers.setdefault("Strict-Transport-Security", HSTS)  # HTTPS only (Render serves TLS)
        return response
