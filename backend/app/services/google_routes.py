"""Google Routes API adapter for the dashboard's drive and walk journey."""

import math
from collections.abc import Mapping

import httpx

from app.core.config import settings
from app.schemas.routing import RouteCoordinate, RouteGeometry, RouteResponse, RouteStep
from app.services.geography import validate_coordinate
from app.services.providers import GeographicProviderError, response_json
from app.services.routing import RouteMode, RoutingConfigurationError


# Google wraps place names in invisible direction marks; they only get in the way of display.
_DIRECTION_MARKS = dict.fromkeys(map(ord, "‎‏‪‫‬‭‮⁦⁧⁨⁩"))


def _instruction_lines(value: object) -> tuple[str, str | None]:
    """Splits Google's instruction into the main text and an optional second line."""
    if not isinstance(value, str):
        return "Continue", None
    lines = [line.strip() for line in value.translate(_DIRECTION_MARKS).splitlines() if line.strip()]
    if not lines:
        return "Continue", None
    return lines[0], (" ".join(lines[1:]) or None)


class GoogleRoutesClient:
    _url = "https://routes.googleapis.com/directions/v2:computeRoutes"
    _matrix_url = "https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix"
    _field_mask = (
        "routes.duration,routes.distanceMeters,routes.polyline.geoJsonLinestring,"
        "routes.legs.steps.navigationInstruction,routes.legs.steps.distanceMeters,"
        "routes.legs.steps.staticDuration,routes.legs.steps.startLocation,"
        "routes.legs.steps.endLocation"
    )

    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        self._client = client

    async def route(
        self, origin: RouteCoordinate, destination: RouteCoordinate, mode: RouteMode
    ) -> RouteResponse:
        secret = settings.google_maps_api_key
        if secret is None or not secret.get_secret_value():
            raise RoutingConfigurationError("Google Maps API key is not configured")
        validate_coordinate(origin.longitude, origin.latitude)
        validate_coordinate(destination.longitude, destination.latitude)
        # The former bike journey used a car profile; keep that behavior until
        # two-wheeler coverage is verified for every supported destination.
        travel_mode = "WALK" if mode == "walk" else "DRIVE"
        body = {
            "origin": {"location": {"latLng": {
                "latitude": origin.latitude, "longitude": origin.longitude,
            }}},
            "destination": {"location": {"latLng": {
                "latitude": destination.latitude, "longitude": destination.longitude,
            }}},
            "travelMode": travel_mode,
            "polylineEncoding": "GEO_JSON_LINESTRING",
        }
        # Traffic-aware ETAs are only available for driving.
        traffic_aware = travel_mode == "DRIVE"
        if traffic_aware:
            body["routingPreference"] = "TRAFFIC_AWARE"
        headers = {
            "X-Goog-Api-Key": secret.get_secret_value(),
            "X-Goog-FieldMask": self._field_mask,
        }
        try:
            if self._client is not None:
                response = await self._client.post(self._url, json=body, headers=headers)
            else:
                async with httpx.AsyncClient(
                    timeout=settings.provider_timeout_seconds
                ) as client:
                    response = await client.post(self._url, json=body, headers=headers)
            response.raise_for_status()
        except httpx.HTTPError as exc:
            failed_response = getattr(exc, "response", None)
            raise GeographicProviderError(
                "Google Routes", "request failed",
                status_code=(failed_response.status_code if failed_response is not None else None),
                retry_after=(failed_response.headers.get("Retry-After") if failed_response is not None else None),
            ) from exc

        payload = response_json("Google Routes", response)
        routes = payload.get("routes")
        if not isinstance(routes, list) or not routes or not isinstance(routes[0], Mapping):
            raise GeographicProviderError("Google Routes", "response has no routes")
        route = routes[0]
        polyline = route.get("polyline")
        geometry = polyline.get("geoJsonLinestring") if isinstance(polyline, Mapping) else None
        coordinates = geometry.get("coordinates") if isinstance(geometry, Mapping) else None
        if (
            not isinstance(geometry, Mapping)
            or geometry.get("type") != "LineString"
            or not isinstance(coordinates, list)
            or len(coordinates) < 2
        ):
            raise GeographicProviderError("Google Routes", "route geometry is invalid")
        points = []
        for item in coordinates:
            if not isinstance(item, list) or len(item) != 2:
                raise GeographicProviderError("Google Routes", "route coordinate is invalid")
            try:
                points.append(tuple(validate_coordinate(item[0], item[1])))
            except ValueError as exc:
                raise GeographicProviderError("Google Routes", "route coordinate is invalid") from exc
        distance = route.get("distanceMeters")
        duration = route.get("duration")
        if isinstance(distance, bool) or not isinstance(distance, (int, float)) or not math.isfinite(distance) or distance < 0:
            raise GeographicProviderError("Google Routes", "route distance is invalid")
        if not isinstance(duration, str) or not duration.endswith("s"):
            raise GeographicProviderError("Google Routes", "route duration is invalid")
        try:
            duration_seconds = float(duration[:-1])
        except ValueError as exc:
            raise GeographicProviderError("Google Routes", "route duration is invalid") from exc
        if not math.isfinite(duration_seconds) or duration_seconds < 0:
            raise GeographicProviderError("Google Routes", "route duration is invalid")
        return RouteResponse(
            geometry=RouteGeometry(coordinates=points),
            distance_meters=float(distance),
            duration_seconds=duration_seconds,
            steps=self._steps(route),
            traffic_aware=traffic_aware,
        )

    async def drive_times(
        self, origin: RouteCoordinate, destinations: list[RouteCoordinate]
    ) -> list[tuple[float, float] | None]:
        """Traffic-aware drive time (seconds) and distance (metres) from one origin to each
        destination, in one request. A destination Google cannot route to gives None."""
        if not destinations:
            return []
        secret = settings.google_maps_api_key
        if secret is None or not secret.get_secret_value():
            raise RoutingConfigurationError("Google Maps API key is not configured")
        validate_coordinate(origin.longitude, origin.latitude)

        def waypoint(point: RouteCoordinate) -> dict[str, object]:
            return {"waypoint": {"location": {"latLng": {
                "latitude": point.latitude, "longitude": point.longitude,
            }}}}

        body = {
            "origins": [waypoint(origin)],
            "destinations": [waypoint(point) for point in destinations],
            "travelMode": "DRIVE",
            "routingPreference": "TRAFFIC_AWARE",
        }
        headers = {
            "X-Goog-Api-Key": secret.get_secret_value(),
            "X-Goog-FieldMask": "originIndex,destinationIndex,duration,distanceMeters,condition",
        }
        try:
            if self._client is not None:
                response = await self._client.post(self._matrix_url, json=body, headers=headers)
            else:
                async with httpx.AsyncClient(timeout=settings.provider_timeout_seconds) as client:
                    response = await client.post(self._matrix_url, json=body, headers=headers)
            response.raise_for_status()
        except httpx.HTTPError as exc:
            failed_response = getattr(exc, "response", None)
            raise GeographicProviderError(
                "Google Routes", "request failed",
                status_code=(failed_response.status_code if failed_response is not None else None),
            ) from exc
        try:
            elements = response.json()
        except ValueError as exc:
            raise GeographicProviderError("Google Routes", "response was not valid JSON") from exc
        if not isinstance(elements, list):
            raise GeographicProviderError("Google Routes", "matrix response must be a list")
        results: list[tuple[float, float] | None] = [None] * len(destinations)
        for element in elements:
            if not isinstance(element, Mapping):
                continue
            index = element.get("destinationIndex", 0)
            duration = element.get("duration")
            distance = element.get("distanceMeters")
            if (
                isinstance(index, bool) or not isinstance(index, int)
                or not 0 <= index < len(destinations)
                or element.get("condition") not in (None, "ROUTE_EXISTS")
                or not isinstance(duration, str) or not duration.endswith("s")
                or isinstance(distance, bool) or not isinstance(distance, (int, float))
            ):
                continue
            try:
                seconds = float(duration[:-1])
            except ValueError:
                continue
            if math.isfinite(seconds) and seconds >= 0 and math.isfinite(distance) and distance >= 0:
                results[index] = (seconds, float(distance))
        return results

    @staticmethod
    def _steps(route: Mapping[str, object]) -> list[RouteStep]:
        legs = route.get("legs")
        if not isinstance(legs, list):
            return []
        steps: list[RouteStep] = []
        for leg in legs:
            raw_steps = leg.get("steps") if isinstance(leg, Mapping) else None
            for raw in raw_steps if isinstance(raw_steps, list) else []:
                if not isinstance(raw, Mapping):
                    continue
                navigation = raw.get("navigationInstruction")
                instruction = navigation.get("instructions") if isinstance(navigation, Mapping) else None
                maneuver = navigation.get("maneuver") if isinstance(navigation, Mapping) else None
                instruction_text, instruction_detail = _instruction_lines(instruction)
                distance = raw.get("distanceMeters", 0)
                if isinstance(distance, bool) or not isinstance(distance, (int, float)) or distance < 0:
                    continue
                points = []
                for key in ("startLocation", "endLocation"):
                    location = raw.get(key)
                    lat_lng = location.get("latLng") if isinstance(location, Mapping) else None
                    try:
                        if not isinstance(lat_lng, Mapping):
                            raise ValueError
                        longitude, latitude = validate_coordinate(
                            lat_lng.get("longitude"), lat_lng.get("latitude")
                        )
                        points.append(RouteCoordinate(latitude=latitude, longitude=longitude))
                    except ValueError:
                        break
                if len(points) != 2:
                    continue
                static_duration = raw.get("staticDuration")
                seconds = None
                if isinstance(static_duration, str) and static_duration.endswith("s"):
                    try:
                        seconds = float(static_duration[:-1])
                    except ValueError:
                        seconds = None
                    if seconds is not None and (not math.isfinite(seconds) or seconds < 0):
                        seconds = None
                steps.append(RouteStep(
                    # Steps without text (a plain continuation) still keep their geometry.
                    instruction=instruction_text,
                    detail=instruction_detail,
                    maneuver=maneuver if isinstance(maneuver, str) else None,
                    distance_meters=float(distance),
                    duration_seconds=seconds,
                    start=points[0],
                    end=points[1],
                ))
        return steps


google_routes_client = GoogleRoutesClient()
