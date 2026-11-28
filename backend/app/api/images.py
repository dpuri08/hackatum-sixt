"""Serves SIXT car photos from our own origin.

Browsers loading the photos straight from sixt.com can be blocked (Cloudflare bot checks, content blockers,
some networks). The backend fetches each photo once, keeps it in a small in-memory cache, and serves it.
Only images on sixt.com hosts are fetched, so this can't be used to fetch arbitrary URLs.
"""

from __future__ import annotations

from collections import OrderedDict
from urllib.parse import urlsplit

import httpx
from fastapi import APIRouter, Query
from fastapi.responses import Response

from app.conversation.engine import EngineError

router = APIRouter(prefix="/api/v1", tags=["images"])

MAX_BYTES = 5 * 1024 * 1024
CACHE_SIZE = 300
_cache: OrderedDict[str, tuple[bytes, str]] = OrderedDict()
_client: httpx.AsyncClient | None = None


def _allowed(url: str) -> bool:
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    return parts.scheme == "https" and (host == "sixt.com" or host.endswith(".sixt.com")) and parts.port is None


def _http() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(
            timeout=10.0,
            follow_redirects=False,
            headers={"User-Agent": "Mozilla/5.0 (compatible; MATE-image-proxy)", "Accept": "image/*"},
        )
    return _client


@router.get("/images", responses={200: {"content": {"image/png": {}}}})
async def car_image(url: str = Query(max_length=2000, description="A SIXT image URL from an offer")) -> Response:
    if not _allowed(url):
        raise EngineError("image_not_allowed", "Only SIXT image URLs can be loaded.", 400)
    if url in _cache:
        _cache.move_to_end(url)
        body, media_type = _cache[url]
    else:
        try:
            r = await _http().get(url)
        except httpx.HTTPError as exc:
            raise EngineError("image_unavailable", "The car photo couldn't be loaded.", 502) from exc
        media_type = r.headers.get("content-type", "").split(";")[0].strip()
        if r.status_code != 200 or not media_type.startswith("image/") or len(r.content) > MAX_BYTES:
            raise EngineError("image_unavailable", "The car photo couldn't be loaded.", 502)
        body = r.content
        _cache[url] = (body, media_type)
        if len(_cache) > CACHE_SIZE:
            _cache.popitem(last=False)
    return Response(body, media_type=media_type, headers={"Cache-Control": "public, max-age=86400"})


async def close() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None
