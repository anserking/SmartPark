import asyncio
import json

import httpx
import pytest
from pydantic import SecretStr

from app.core.config import settings
from app.schemas.routing import RouteCoordinate
from app.services.google_routes import GoogleRoutesClient
from app.services.providers import GeographicProviderError
from app.services.routing import RoutingConfigurationError


@pytest.mark.parametrize(('mode', 'travel_mode'), [
    ('car', 'DRIVE'), ('bike', 'DRIVE'), ('walk', 'WALK'),
])
def test_google_routes_uses_geojson_and_normalizes_response(monkeypatch, mode, travel_mode):
    monkeypatch.setattr(settings, 'google_maps_api_key', SecretStr('test-key'))
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(200, json={'routes': [{
            'distanceMeters': 1450,
            'duration': '420.5s',
            'polyline': {'geoJsonLinestring': {
                'type': 'LineString',
                'coordinates': [[67.01, 24.86], [67.02, 24.87]],
            }},
        }]})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await GoogleRoutesClient(client).route(
                RouteCoordinate(latitude=24.86, longitude=67.01),
                RouteCoordinate(latitude=24.87, longitude=67.02), mode,
            )

    result = asyncio.run(run())
    assert 'geoJsonLinestring' in requests[0].headers['X-Goog-FieldMask']
    assert 'navigationInstruction' in requests[0].headers['X-Goog-FieldMask']
    sent = json.loads(requests[0].content)
    assert sent['travelMode'] == travel_mode
    # Traffic-aware ETAs are only requested for driving; walking would be rejected.
    assert ('routingPreference' in sent) == (travel_mode == 'DRIVE')
    assert result.traffic_aware == (travel_mode == 'DRIVE')
    assert result.geometry.coordinates == [(67.01, 24.86), (67.02, 24.87)]
    assert result.distance_meters == 1450
    assert result.duration_seconds == 420.5


def test_google_routes_requires_key(monkeypatch):
    monkeypatch.setattr(settings, 'google_maps_api_key', None)
    with pytest.raises(RoutingConfigurationError):
        asyncio.run(GoogleRoutesClient().route(
            RouteCoordinate(latitude=24.86, longitude=67.01),
            RouteCoordinate(latitude=24.87, longitude=67.02), 'walk',
        ))


def test_google_routes_rejects_invalid_geometry(monkeypatch):
    monkeypatch.setattr(settings, 'google_maps_api_key', SecretStr('test-key'))

    def handler(request):
        return httpx.Response(200, json={'routes': [{
            'distanceMeters': 1, 'duration': '1s',
            'polyline': {'geoJsonLinestring': {'type': 'Point', 'coordinates': [67, 24]}},
        }]})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            await GoogleRoutesClient(client).route(
                RouteCoordinate(latitude=24.86, longitude=67.01),
                RouteCoordinate(latitude=24.87, longitude=67.02), 'walk',
            )

    with pytest.raises(GeographicProviderError):
        asyncio.run(run())


def _route_with_steps():
    return {'routes': [{
        'distanceMeters': 900, 'duration': '300s',
        'polyline': {'geoJsonLinestring': {'type': 'LineString', 'coordinates': [[67.01, 24.86], [67.02, 24.87]]}},
        'legs': [{'steps': [
            {'navigationInstruction': {'maneuver': 'TURN_LEFT', 'instructions': 'Turn left onto Sea View Rd'},
             'distanceMeters': 400, 'staticDuration': '80s',
             'startLocation': {'latLng': {'latitude': 24.86, 'longitude': 67.01}},
             'endLocation': {'latLng': {'latitude': 24.865, 'longitude': 67.015}}},
            {'distanceMeters': 500,
             'startLocation': {'latLng': {'latitude': 24.865, 'longitude': 67.015}},
             'endLocation': {'latLng': {'latitude': 24.87, 'longitude': 67.02}}},
            {'navigationInstruction': {'instructions': 'Broken step'}, 'distanceMeters': 10},
        ]}],
    }]}


def test_google_routes_returns_navigation_steps(monkeypatch):
    monkeypatch.setattr(settings, 'google_maps_api_key', SecretStr('test-key'))

    async def run():
        transport = httpx.MockTransport(lambda request: httpx.Response(200, json=_route_with_steps()))
        async with httpx.AsyncClient(transport=transport) as client:
            return await GoogleRoutesClient(client).route(
                RouteCoordinate(latitude=24.86, longitude=67.01),
                RouteCoordinate(latitude=24.87, longitude=67.02), 'car',
            )

    steps = asyncio.run(run()).steps
    # The step without coordinates is dropped; a step without text becomes "Continue".
    assert [step.instruction for step in steps] == ['Turn left onto Sea View Rd', 'Continue']
    assert steps[0].maneuver == 'TURN_LEFT' and steps[0].duration_seconds == 80
    assert steps[0].end.latitude == 24.865 and steps[1].duration_seconds is None


def test_step_text_drops_direction_marks_and_splits_the_second_line(monkeypatch):
    monkeypatch.setattr(settings, 'google_maps_api_key', SecretStr('test-key'))
    payload = _route_with_steps()
    payload['routes'][0]['legs'][0]['steps'][0]['navigationInstruction']['instructions'] = (
        'Head west on ‫Sea View Road‬‎ toward Sea View Rd\nPass by Traffic Camera (on the right)'
    )

    async def run():
        transport = httpx.MockTransport(lambda request: httpx.Response(200, json=payload))
        async with httpx.AsyncClient(transport=transport) as client:
            return await GoogleRoutesClient(client).route(
                RouteCoordinate(latitude=24.86, longitude=67.01),
                RouteCoordinate(latitude=24.87, longitude=67.02), 'car',
            )

    first = asyncio.run(run()).steps[0]
    assert first.instruction == 'Head west on Sea View Road toward Sea View Rd'
    assert first.detail == 'Pass by Traffic Camera (on the right)'


def test_drive_times_batches_destinations_and_skips_unroutable(monkeypatch):
    monkeypatch.setattr(settings, 'google_maps_api_key', SecretStr('test-key'))
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(200, json=[
            {'originIndex': 0, 'destinationIndex': 1, 'duration': '240s', 'distanceMeters': 1800, 'condition': 'ROUTE_EXISTS'},
            {'originIndex': 0, 'destinationIndex': 0, 'duration': '60s', 'distanceMeters': 300, 'condition': 'ROUTE_EXISTS'},
            {'originIndex': 0, 'destinationIndex': 2, 'condition': 'ROUTE_NOT_FOUND'},
        ])

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await GoogleRoutesClient(client).drive_times(
                RouteCoordinate(latitude=24.86, longitude=67.01),
                [RouteCoordinate(latitude=24.87, longitude=67.02)] * 3,
            )

    assert asyncio.run(run()) == [(60.0, 300.0), (240.0, 1800.0), None]
    assert len(requests) == 1
    sent = json.loads(requests[0].content)
    assert len(sent['destinations']) == 3 and sent['routingPreference'] == 'TRAFFIC_AWARE'


def test_drive_times_with_nothing_to_route_makes_no_request():
    assert asyncio.run(GoogleRoutesClient().drive_times(
        RouteCoordinate(latitude=24.86, longitude=67.01), [],
    )) == []
