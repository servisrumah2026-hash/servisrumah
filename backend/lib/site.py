"""Customer-facing base URL for links in emails / WhatsApp / payment returns."""

import os
from urllib.parse import urlparse

LOGO_FILE = os.path.join(os.path.dirname(os.path.dirname(__file__)), "assets", "logo.png")  # default brand logo (also /logo.png on the site)


def public_site_url() -> str:
    """PUBLIC_SITE_URL (the live custom domain, e.g. https://servisrumah.com). In the preview pod links stay on the preview host
    so test orders (which only exist in the preview database) still open."""
    app_url = os.environ.get("APP_URL", "").rstrip("/")
    if (urlparse(app_url).hostname or "").endswith(".preview.emergentagent.com"):
        return app_url
    return (os.environ.get("PUBLIC_SITE_URL", "") or app_url).rstrip("/")
