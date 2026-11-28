"""SIXT hackathon stage system (MCP) adapters for locations, availability and indicative prices.

Default (INVENTORY_PROVIDER=sixt_mcp), wrapped with a sample-data fallback in
app/integrations/fallback.py. This uses SIXT's *test* system: real responses, but not live
inventory, and nothing here creates a booking. CreateBooking / ConfirmBooking are never called.
"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from datetime import datetime, timedelta
from typing import Any

from app.integrations.mock.services import rental_days
from app.integrations.models import LocationRef, Money, Quote, QuoteLine, SearchRequest, VehicleOffer
from app.services.mcp_client import McpSession

logger = logging.getLogger(__name__)

# Map SIXT group types to the engine's coarse categories.
_CATEGORY = {
    "SUV": "suv",
    "SMALL_SUV": "suv",
    "MIDSIZE_SUV": "suv",
    "FULL_SIZE_SUV": "suv",
    "PREMIUM_SUV": "premium",
    "LUXURY_SUV": "premium",
    "STATION_WAGON": "estate",
    "MIDSIZE_ESTATE": "estate",
    "FULL_SIZE_ESTATE": "estate",
    "SMALL_ESTATE": "estate",
    "PREMIUM_ESTATE": "premium",
    "MINI_VAN": "van",
    "VAN": "van",
    "HATCHBACK": "compact",
    "SMALL_SEDAN": "small",
    "MINI_SEDAN": "small",
    "ECONOMY_SEDAN": "small",
    "SEDAN": "sedan",
    "MIDSIZE_SEDAN": "sedan",
    "FULL_SIZE_SEDAN": "sedan",
    "PREMIUM_SEDAN": "premium",
    "LUXURY_SEDAN": "premium",
}


class SixtUnavailable(RuntimeError):
    """The SIXT MCP server couldn't be reached or didn't answer in time."""


class SixtMcpClient:
    """One shared MCP connection, started lazily, with a timeout per call and one reconnect."""

    def __init__(self, url: str, timeout_s: float = 20.0) -> None:
        self.url = url
        self.timeout_s = timeout_s
        self._session: McpSession | None = None
        self._lock = asyncio.Lock()

    async def _ensure(self) -> McpSession:
        async with self._lock:
            if self._session is None:
                session = McpSession(self.url)
                await asyncio.wait_for(session.start(), self.timeout_s)
                self._session = session
            return self._session

    async def _reset(self) -> None:
        async with self._lock:
            session, self._session = self._session, None
        if session:
            try:
                await session.close()
            except Exception:  # noqa: BLE001 - best effort
                pass

    async def call(self, tool: str, args: dict[str, Any]) -> dict[str, Any]:
        last: Exception | None = None
        for _ in range(2):  # a dropped connection gets one fresh retry
            try:
                session = await self._ensure()
                text = await asyncio.wait_for(session.call_tool(tool, args), self.timeout_s)
                break
            except Exception as exc:  # noqa: BLE001 - transport problems: reconnect once
                last = exc
                logger.warning("SIXT MCP %s failed (%s: %s); reconnecting", tool, type(exc).__name__, exc)
                await self._reset()
        else:
            raise SixtUnavailable(f"SIXT MCP unavailable for {tool}") from last
        try:
            out = json.loads(text)
        except json.JSONDecodeError as exc:
            raise RuntimeError(f"SIXT {tool} returned non-JSON output") from exc
        if isinstance(out, dict) and "error" in out and len(out) == 1:
            raise RuntimeError(f"SIXT {tool} failed: {out['error']}")
        return out

    async def close(self) -> None:
        await self._reset()


class SixtLocationService:
    name = "sixt_stage"

    def __init__(self, client: SixtMcpClient) -> None:
        self.client = client

    async def resolve(self, query: str) -> list[LocationRef]:
        out = await self.client.call("SuggestLocations", {"query": query})
        refs: list[LocationRef] = []
        for s in out.get("suggestions", []):
            loc = s.get("location", s)
            # Only bookable branches; cities/addresses would need a second branch pick.
            if not loc.get("is_sixt_branch"):
                continue
            refs.append(
                LocationRef(
                    id=loc["location_id"],
                    name=loc.get("title", loc["location_id"]),
                    kind=loc.get("type", "branch"),
                    source="sixt_stage",
                )
            )
        return refs[:5]

    def known_place_names(self) -> list[str]:
        return []


class SixtInventoryService:
    name = "sixt_stage"

    def __init__(self, client: SixtMcpClient) -> None:
        self.client = client

    async def _select(self, loc: LocationRef, purpose: int) -> str:
        out = await self.client.call("SelectLocation", {"location_id": loc.id, "location_purpose": purpose})
        return out["location_selection_id"]

    async def search(self, request: SearchRequest) -> list[VehicleOffer]:
        pickup_sel = await self._select(request.pickup_location, 1)
        return_sel = (
            pickup_sel
            if request.return_location.id == request.pickup_location.id
            else await self._select(request.return_location, 2)
        )
        args: dict[str, Any] = {
            "pickup_location_selection_id": pickup_sel,
            "return_location_selection_id": return_sel,
            "pickup_date": request.pickup_at.date().isoformat(),
            "return_date": request.return_at.date().isoformat(),
            "pickup_time": request.pickup_at.strftime("%H:%M"),
            "return_time": request.return_at.strftime("%H:%M"),
            "language": "en",
        }
        if request.min_seats:
            args["min_passengers_count"] = request.min_seats
        if request.min_bags:
            args["min_bags_count"] = request.min_bags
        if request.transmission:
            args["transmission_type"] = request.transmission
        if request.electric_only:
            args["show_electric_only"] = True
        try:
            out = await self.client.call("GetOffers", args)
        except RuntimeError as exc:
            if "NOT_FOUND" in str(exc):  # SIXT's way of saying "nothing offered for this trip"
                return []
            raise
        offers: list[VehicleOffer] = []
        for o in out.get("offers", []):
            total = o["price_total"]["display_amount"]
            per_day = (o.get("price_per_day") or {}).get("display_amount")
            images = [img for v in o.get("vehicle_images_v2", []) for img in v.get("images", [])]
            offers.append(
                VehicleOffer(
                    offer_id=f"sixt-{o['offer_id']}",
                    name=o["title"],
                    category=_CATEGORY.get(o.get("group_type", ""), (o.get("body_style") or "other").lower()),
                    seats=int(o.get("passengers_count") or 0),
                    bags=int(o.get("bags_count") or 0),
                    transmission=o.get("transmission_type", "unknown"),
                    electric=bool(o.get("is_electric")),
                    features=[],  # GetOffers doesn't list equipment; never infer it
                    image_url=images[0].get("medium_url") if images else None,
                    price_total=Money(amount=float(total["value"]), currency=total["currency_code"]),
                    price_per_day=Money(amount=float(per_day["value"]), currency=per_day["currency_code"])
                    if per_day
                    else None,
                    source="sixt_stage",
                    is_sample=False,
                    provider_ref={"offer_id": o["offer_id"], "offer_matrix_id": o.get("offer_matrix_id")},
                )
            )
        return offers


class SixtOfferPricingService:
    """Quotes the offer's own price from GetOffers. A binding quote would need CreateBooking,
    which creates a draft reservation, so it is deliberately not used here."""

    name = "sixt_stage"

    async def quote(self, offer: VehicleOffer, request: SearchRequest) -> Quote:
        days = rental_days(request.pickup_at, request.return_at)
        return Quote(
            quote_id=f"sixt-indicative-{uuid.uuid4().hex[:10]}",
            offer_id=offer.offer_id,
            vehicle_name=offer.name,
            pickup_location=request.pickup_location,
            return_location=request.return_location,
            pickup_at=request.pickup_at,
            return_at=request.return_at,
            rental_days=days,
            lines=[QuoteLine(label="Rental total (SIXT stage offer)", amount=offer.price_total)],
            total=offer.price_total,
            source="sixt_stage",
            is_sample=False,
            expires_at=datetime.now() + timedelta(minutes=50),
            note="Indicative price from SIXT's test system, not a live quote. Extras, protection and the final "
            "price are set at checkout.",
        )
