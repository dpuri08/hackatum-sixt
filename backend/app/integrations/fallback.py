"""Primary-with-fallback wrappers: use SIXT's MCP server, fall back to SAMPLE data when it fails.

Every result keeps its own `source`, so the API can always tell the UI which data it shows.
"""

from __future__ import annotations

import logging

from app.integrations.base import InventoryService, LocationService, PricingService
from app.integrations.models import LocationRef, Quote, SearchRequest, VehicleOffer

logger = logging.getLogger(__name__)


class FallbackLocationService:
    def __init__(self, primary: LocationService, fallback: LocationService) -> None:
        self.primary, self.fallback = primary, fallback
        self.name = primary.name

    async def resolve(self, query: str) -> list[LocationRef]:
        try:
            return await self.primary.resolve(query)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Location lookup via %s failed (%s); using sample locations", self.primary.name, exc)
            return await self.fallback.resolve(query)

    def known_place_names(self) -> list[str]:
        # Helps the offline rule-based parser spot place names either way.
        return self.primary.known_place_names() or self.fallback.known_place_names()


class FallbackInventoryService:
    def __init__(
        self,
        primary: InventoryService,
        fallback: InventoryService,
        fallback_locations: LocationService,
        primary_source: str,
    ) -> None:
        self.primary, self.fallback, self.fallback_locations = primary, fallback, fallback_locations
        self.primary_source = primary_source
        self.name = primary.name

    async def search(self, request: SearchRequest) -> list[VehicleOffer]:
        if request.pickup_location.source != self.primary_source:
            # The trip was set up with sample locations (e.g. SIXT was down earlier).
            return await self.fallback.search(request)
        try:
            return await self.primary.search(request)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Search via %s failed (%s); using sample inventory", self.primary.name, exc)
            mapped = await self._to_fallback(request)
            if mapped is None:
                raise
            return await self.fallback.search(mapped)

    async def _to_fallback(self, request: SearchRequest) -> SearchRequest | None:
        """Map SIXT branches to the matching sample branches (e.g. 'München Flughafen' -> Munich Airport)."""

        async def match(loc: LocationRef) -> LocationRef | None:
            refs = await self.fallback_locations.resolve(loc.name)
            return refs[0] if refs else None

        pickup = await match(request.pickup_location)
        if pickup is None:
            return None
        same = request.return_location.id == request.pickup_location.id
        ret = pickup if same else await match(request.return_location)
        if ret is None:
            return None
        return request.model_copy(update={"pickup_location": pickup, "return_location": ret})


class RoutingPricingService:
    """Quote with whichever system the offer came from."""

    def __init__(self, by_source: dict[str, PricingService], name: str) -> None:
        self.by_source = by_source
        self.name = name

    async def quote(self, offer: VehicleOffer, request: SearchRequest) -> Quote:
        pricing = self.by_source.get(offer.source)
        if pricing is None:
            raise RuntimeError(f"No pricing service for offers from '{offer.source}'")
        if offer.source == "mock" and request.pickup_location.source != "mock":
            loc = offer.provider_ref.get("location_id")
            if loc:  # the quote must describe the sample branch the offer is from
                from app.integrations.mock.services import _loc_ref

                ref = _loc_ref(loc)
                request = request.model_copy(update={"pickup_location": ref, "return_location": ref})
        return await pricing.quote(offer, request)
