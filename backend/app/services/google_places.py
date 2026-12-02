"""Transient Google Places lookups for destinations and nearby parking.

Nothing returned here is stored. Destination search asks only for basic fields;
the richer (and higher-priced) rating, opening-hours and photo fields are requested
only for the few parking candidates shown to the user.
"""

from dataclasses import dataclass
import math
import re
from typing import Any

import httpx

from app.core.config import settings
from app.services.geography import validate_coordinate
from app.services.parking_normalization import NormalizedParking
from app.services.place_media import PhotoAuthor, PlacePhoto
from app.services.providers import GeographicProviderError, response_json

PHOTO_NAME_PATTERN = re.compile(r"^places/[A-Za-z0-9_-]{5,200}/photos/[A-Za-z0-9_-]{5,400}$")
PLACE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{5,300}$")
MAX_PHOTOS_PER_PLACE = 3


@dataclass(frozen=True, slots=True)
class GooglePlace:
    place_id: str
    name: str
    address: str | None
    latitude: float
    longitude: float
    types: tuple[str, ...]
    rating: float | None = None
    rating_count: int | None = None
    open_now: bool | None = None
    weekday_hours: tuple[str, ...] = ()
    photos: tuple[PlacePhoto, ...] = ()


class GooglePlacesClient:
    _base_url = "https://places.googleapis.com/v1/places"
    _media_base_url = "https://places.googleapis.com/v1"
    _field_mask = (
        "places.id,places.displayName,places.formattedAddress,"
        "places.location,places.types"
    )
    # Rating, hours and photos move a request to a higher-priced Places tier, so only
    # the parking lookups use this mask.
    _parking_field_mask = (
        _field_mask
        + ",places.rating,places.userRatingCount,places.currentOpeningHours,places.photos"
    )
    _details_field_mask = "id,displayName,formattedAddress,location,types"

    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        self._client = client

    async def search_destinations(
        self,
        query: str,
        limit: int = 5,
        bias: tuple[float, float] | None = None,
    ) -> tuple[GooglePlace, ...]:
        query = " ".join(query.split())
        if not query or not 1 <= limit <= 20:
            raise ValueError("Provide a query and a limit between 1 and 20")
        body: dict[str, Any] = {
            "textQuery": query,
            "maxResultCount": limit,
            "regionCode": "PK",
        }
        if bias is not None:
            latitude, longitude = bias
            validate_coordinate(longitude, latitude)
            body["locationBias"] = {
                "circle": {
                    "center": {"latitude": latitude, "longitude": longitude},
                    "radius": 50_000.0,
                }
            }
        return await self._search("searchText", body, self._field_mask)

    async def place_details(self, place_id: str) -> GooglePlace:
        """Look one place up by its ID, for example to show a saved or recent place."""
        if not PLACE_ID_PATTERN.fullmatch(place_id):
            raise ValueError("Invalid place ID")
        response = await self._send(
            "GET",
            f"{self._base_url}/{place_id}",
            headers={"X-Goog-FieldMask": self._details_field_mask},
        )
        place = self._normalize(response_json("Google Places", response))
        if place is None:
            raise GeographicProviderError("Google Places", "place response was incomplete", 404)
        return place

    async def fetch_photo(self, photo_name: str, max_width: int) -> tuple[bytes, str]:
        """Fetch one place photo so the browser never needs the API key."""
        if not PHOTO_NAME_PATTERN.fullmatch(photo_name):
            raise ValueError("Invalid photo name")
        if not 64 <= max_width <= 1200:
            raise ValueError("Photo width must be between 64 and 1200")
        response = await self._send(
            "GET",
            f"{self._media_base_url}/{photo_name}/media",
            params={"maxWidthPx": str(max_width)},
            follow_redirects=True,
        )
        content_type = response.headers.get("content-type", "")
        if not content_type.startswith("image/"):
            raise GeographicProviderError("Google Places", "photo response was not an image")
        return response.content, content_type

    async def nearby_parking(
        self,
        latitude: float,
        longitude: float,
        radius_meters: int = 2000,
        limit: int = 20,
        destination_name: str | None = None,
    ) -> tuple[NormalizedParking, ...]:
        validate_coordinate(longitude, latitude)
        if not 100 <= radius_meters <= 50_000 or not 1 <= limit <= 20:
            raise ValueError("Parking radius or result limit is outside the supported range")
        body = {
            "includedTypes": ["parking"],
            "maxResultCount": limit,
            "rankPreference": "DISTANCE",
            "locationRestriction": {
                "circle": {
                    "center": {"latitude": latitude, "longitude": longitude},
                    "radius": float(radius_meters),
                }
            },
        }
        places = list(await self._search("searchNearby", body, self._parking_field_mask))
        if destination_name and destination_name.strip():
            text_places = await self._search(
                "searchText",
                {
                    "textQuery": f"parking near {' '.join(destination_name.split())}",
                    "maxResultCount": 20,
                    "regionCode": "PK",
                    "locationBias": {
                        "circle": {
                            "center": {"latitude": latitude, "longitude": longitude},
                            "radius": float(radius_meters),
                        }
                    },
                },
                self._parking_field_mask,
            )
            places.extend(
                place for place in text_places
                if self._is_parking_place(place)
            )
        unique_places = {place.place_id: place for place in places}
        return tuple(
            NormalizedParking(
                osm_id=f"google/{place.place_id}",
                name=place.name,
                geometry={
                    "type": "Point",
                    "coordinates": [place.longitude, place.latitude],
                },
                parking_type="parking",
                fee=None,
                capacity=None,
                access=None,
                supports_car=None,
                supports_bike=None,
                tags={"addr:full": place.address} if place.address else {},
                source="google_maps",
                rating=place.rating,
                rating_count=place.rating_count,
                open_now=place.open_now,
                weekday_hours=place.weekday_hours,
                photos=place.photos,
            )
            for place in unique_places.values()
            if self._distance_meters(
                latitude, longitude, place.latitude, place.longitude
            ) <= radius_meters
        )

    @staticmethod
    def _is_parking_place(place: GooglePlace) -> bool:
        name = place.name.casefold()
        return (
            "parking" in place.types
            or "parking_lot" in place.types
            or "parking" in name
            or "car park" in name
            or "carpark" in name
        )

    @staticmethod
    def _distance_meters(
        latitude_a: float, longitude_a: float, latitude_b: float, longitude_b: float
    ) -> float:
        latitude_delta = math.radians(latitude_b - latitude_a)
        longitude_delta = math.radians(longitude_b - longitude_a)
        haversine = (
            math.sin(latitude_delta / 2) ** 2
            + math.cos(math.radians(latitude_a))
            * math.cos(math.radians(latitude_b))
            * math.sin(longitude_delta / 2) ** 2
        )
        return 12_742_000 * math.asin(min(1, math.sqrt(haversine)))

    async def _send(
        self,
        method: str,
        url: str,
        *,
        headers: dict[str, str] | None = None,
        json: dict[str, Any] | None = None,
        params: dict[str, str] | None = None,
        follow_redirects: bool = False,
    ) -> httpx.Response:
        secret = settings.google_maps_api_key
        if secret is None or not secret.get_secret_value():
            raise GeographicProviderError("Google Places", "API key is not configured", 503)
        request_headers = {
            "X-Goog-Api-Key": secret.get_secret_value(),
            **(headers or {}),
        }
        if json is not None:
            request_headers["Content-Type"] = "application/json"
        try:
            if self._client is not None:
                response = await self._client.request(
                    method,
                    url,
                    json=json,
                    params=params,
                    headers=request_headers,
                    follow_redirects=follow_redirects,
                )
            else:
                async with httpx.AsyncClient(
                    timeout=settings.provider_timeout_seconds,
                    follow_redirects=follow_redirects,
                ) as client:
                    response = await client.request(
                        method, url, json=json, params=params, headers=request_headers
                    )
            response.raise_for_status()
        except httpx.HTTPError as exc:
            failed_response = getattr(exc, "response", None)
            raise GeographicProviderError(
                "Google Places",
                "request failed",
                status_code=(
                    failed_response.status_code if failed_response is not None else None
                ),
                retry_after=(
                    failed_response.headers.get("Retry-After")
                    if failed_response is not None
                    else None
                ),
            ) from exc
        return response

    async def _search(
        self, method: str, body: dict[str, Any], field_mask: str
    ) -> tuple[GooglePlace, ...]:
        response = await self._send(
            "POST",
            f"{self._base_url}:{method}",
            json=body,
            headers={"X-Goog-FieldMask": field_mask},
        )
        payload = response_json("Google Places", response)
        raw_places = payload.get("places", [])
        if not isinstance(raw_places, list):
            raise GeographicProviderError("Google Places", "invalid places response")
        places: list[GooglePlace] = []
        for raw in raw_places:
            place = self._normalize(raw)
            if place is not None:
                places.append(place)
        return tuple(places)

    @staticmethod
    def _normalize(raw: object) -> GooglePlace | None:
        if not isinstance(raw, dict):
            return None
        place_id = raw.get("id")
        display_name = raw.get("displayName")
        location = raw.get("location")
        if (
            not isinstance(place_id, str)
            or not isinstance(display_name, dict)
            or not isinstance(location, dict)
        ):
            return None
        name = display_name.get("text")
        if not isinstance(name, str) or not name.strip():
            return None
        try:
            longitude, latitude = validate_coordinate(
                location.get("longitude"), location.get("latitude")
            )
        except ValueError:
            return None
        address = raw.get("formattedAddress")
        raw_types = raw.get("types")
        open_now, weekday_hours = GooglePlacesClient._opening_hours(raw.get("currentOpeningHours"))
        return GooglePlace(
            place_id=place_id,
            name=name.strip(),
            address=address if isinstance(address, str) else None,
            latitude=latitude,
            longitude=longitude,
            types=tuple(value for value in raw_types if isinstance(value, str))
            if isinstance(raw_types, list)
            else (),
            rating=GooglePlacesClient._rating(raw.get("rating")),
            rating_count=GooglePlacesClient._count(raw.get("userRatingCount")),
            open_now=open_now,
            weekday_hours=weekday_hours,
            photos=GooglePlacesClient._photos(raw.get("photos")),
        )

    @staticmethod
    def _rating(value: object) -> float | None:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            return None
        return float(value) if 0 <= value <= 5 else None

    @staticmethod
    def _count(value: object) -> int | None:
        if isinstance(value, bool) or not isinstance(value, int):
            return None
        return value if value >= 0 else None

    @staticmethod
    def _opening_hours(value: object) -> tuple[bool | None, tuple[str, ...]]:
        if not isinstance(value, dict):
            return None, ()
        open_now = value.get("openNow")
        descriptions = value.get("weekdayDescriptions")
        return (
            open_now if isinstance(open_now, bool) else None,
            tuple(item for item in descriptions if isinstance(item, str))[:7]
            if isinstance(descriptions, list)
            else (),
        )

    @staticmethod
    def _photos(value: object) -> tuple[PlacePhoto, ...]:
        if not isinstance(value, list):
            return ()
        photos: list[PlacePhoto] = []
        for raw in value:
            if not isinstance(raw, dict):
                continue
            name = raw.get("name")
            if not isinstance(name, str) or not PHOTO_NAME_PATTERN.fullmatch(name):
                continue
            raw_authors = raw.get("authorAttributions")
            authors = tuple(
                PhotoAuthor(
                    name=author["displayName"],
                    uri=author["uri"] if isinstance(author.get("uri"), str) else None,
                )
                for author in (raw_authors if isinstance(raw_authors, list) else [])
                if isinstance(author, dict) and isinstance(author.get("displayName"), str)
            )
            width, height = raw.get("widthPx"), raw.get("heightPx")
            photos.append(
                PlacePhoto(
                    name=name,
                    width=width if isinstance(width, int) and not isinstance(width, bool) else None,
                    height=height if isinstance(height, int) and not isinstance(height, bool) else None,
                    authors=authors,
                )
            )
            if len(photos) == MAX_PHOTOS_PER_PLACE:
                break
        return tuple(photos)
