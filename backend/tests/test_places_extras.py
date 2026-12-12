import asyncio
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.api.destinations import get_geocoder
from app.api.parking import get_google_places_client
from app.api.places import get_places_client
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.services.google_places import GooglePlace, GooglePlacesClient
from app.services.parking_normalization import NormalizedParking
from app.services.place_media import PhotoAuthor, PlacePhoto
from app.services.providers import GeographicProviderError

PHOTO_NAME = 'places/ChIJabc123/photos/AUc7abcdefg'


def _raw_place(place_id='p1', name='Dolmen Car Park'):
    return {
        'id': place_id,
        'displayName': {'text': name},
        'formattedAddress': 'Clifton, Karachi',
        'location': {'latitude': 24.8021, 'longitude': 67.0300},
        'types': ['parking'],
        'rating': 4.3,
        'userRatingCount': 120,
        'currentOpeningHours': {
            'openNow': True,
            'weekdayDescriptions': [f'Day {i}: Open 24 hours' for i in range(7)],
        },
        'photos': [
            {
                'name': PHOTO_NAME,
                'widthPx': 800,
                'heightPx': 600,
                'authorAttributions': [{'displayName': 'A. Person', 'uri': 'https://maps.google.com/x'}],
            },
            {'name': 'not-a-valid-photo-name'},
        ],
    }


def _provider(handler):
    return GooglePlacesClient(httpx.AsyncClient(transport=httpx.MockTransport(handler)))


def test_parking_lookup_requests_rating_hours_and_photos_but_destination_search_does_not(monkeypatch):
    monkeypatch.setattr(settings, 'google_maps_api_key', SecretStr('test-key'))
    masks = []

    def handler(request):
        masks.append((request.url.path, request.headers['X-Goog-FieldMask']))
        return httpx.Response(200, json={'places': [_raw_place()]})

    async def run():
        provider = _provider(handler)
        await provider.search_destinations('Dolmen')
        return await provider.nearby_parking(24.8021, 67.03)

    parking = asyncio.run(run())
    destination_mask = masks[0][1]
    parking_mask = masks[1][1]
    assert 'rating' not in destination_mask and 'photos' not in destination_mask
    assert 'places.rating' in parking_mask
    assert 'places.currentOpeningHours' in parking_mask
    assert 'places.photos' in parking_mask

    spot = parking[0]
    assert spot.rating == 4.3 and spot.rating_count == 120
    assert spot.open_now is True
    assert len(spot.weekday_hours) == 7
    # The malformed photo reference is dropped; the valid one keeps its author credit.
    assert [photo.name for photo in spot.photos] == [PHOTO_NAME]
    assert spot.photos[0].authors[0].name == 'A. Person'


def test_place_details_looks_up_by_id_and_rejects_bad_ids(monkeypatch):
    monkeypatch.setattr(settings, 'google_maps_api_key', SecretStr('test-key'))
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(200, json=_raw_place('place-1', 'Dolmen Mall'))

    place = asyncio.run(_provider(handler).place_details('place-1'))
    assert place.name == 'Dolmen Mall'
    assert requests[0].method == 'GET'
    assert requests[0].url.path.endswith('/places/place-1')
    assert 'rating' not in requests[0].headers['X-Goog-FieldMask']

    with pytest.raises(ValueError):
        asyncio.run(_provider(handler).place_details('../../etc/passwd'))
    assert len(requests) == 1


def test_fetch_photo_validates_reference_and_width(monkeypatch):
    monkeypatch.setattr(settings, 'google_maps_api_key', SecretStr('test-key'))
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(200, content=b'\xff\xd8jpeg', headers={'content-type': 'image/jpeg'})

    content, content_type = asyncio.run(_provider(handler).fetch_photo(PHOTO_NAME, 400))
    assert content.startswith(b'\xff\xd8') and content_type == 'image/jpeg'
    assert requests[0].url.params['maxWidthPx'] == '400'
    assert 'key' not in requests[0].url.params

    for bad_name in ('places/x/photos/y', 'https://evil.example/a', PHOTO_NAME + '/../..'):
        with pytest.raises(ValueError):
            asyncio.run(_provider(handler).fetch_photo(bad_name, 400))
    with pytest.raises(ValueError):
        asyncio.run(_provider(handler).fetch_photo(PHOTO_NAME, 5000))
    assert len(requests) == 1


class StubClient:
    def __init__(self, **kwargs):
        self.kwargs = kwargs

    async def place_details(self, place_id):
        if isinstance(self.kwargs.get('error'), Exception):
            raise self.kwargs['error']
        return self.kwargs['place']

    async def fetch_photo(self, name, max_width):
        if isinstance(self.kwargs.get('error'), Exception):
            raise self.kwargs['error']
        return b'bytes', 'image/png'


def test_destination_search_exposes_place_id_and_details_route_resolves_it():
    place = GooglePlace('place-9', 'Empress Market', 'Saddar', 24.8607, 67.0099, ('market',))

    class Search(StubClient):
        async def search_destinations(self, query, limit=5, bias=None):
            return (place,)

    app.dependency_overrides[get_geocoder] = lambda: Search(place=place)
    try:
        with TestClient(app) as client:
            found = client.get('/api/destinations/search', params={'q': 'Empress'}).json()['results'][0]
            details = client.get('/api/destinations/place/place-9').json()
            bad = client.get('/api/destinations/place/..%2F..')
    finally:
        app.dependency_overrides.clear()
    assert found['placeId'] == 'place-9'
    assert details['placeId'] == 'place-9' and details['name'] == 'Empress Market'
    assert details['id'] == found['id']
    assert bad.status_code in (404, 422)


def test_place_details_route_maps_provider_errors():
    def stub_for(status):
        stub = StubClient(error=GeographicProviderError('Google Places', 'x', status_code=status))
        return lambda: stub

    for status, expected in ((404, 404), (429, 429), (500, 502), (503, 503)):
        app.dependency_overrides[get_geocoder] = stub_for(status)
        try:
            with TestClient(app) as client:
                assert client.get('/api/destinations/place/place-9').status_code == expected
        finally:
            app.dependency_overrides.clear()


def test_photo_route_streams_image_with_private_caching():
    app.dependency_overrides[get_places_client] = lambda: StubClient()
    try:
        with TestClient(app) as client:
            ok = client.get('/api/places/photo', params={'name': PHOTO_NAME, 'max_width': 300})
            too_wide = client.get('/api/places/photo', params={'name': PHOTO_NAME, 'max_width': 9000})
    finally:
        app.dependency_overrides.clear()
    assert ok.status_code == 200 and ok.content == b'bytes'
    assert ok.headers['content-type'] == 'image/png'
    assert ok.headers['cache-control'].startswith('private')
    assert too_wide.status_code == 422


def test_photo_route_reports_invalid_reference_and_provider_failure():
    class Strict(StubClient):
        async def fetch_photo(self, name, max_width):
            return await GooglePlacesClient().fetch_photo(name, max_width)

    app.dependency_overrides[get_places_client] = lambda: Strict()
    try:
        with TestClient(app) as client:
            bad = client.get('/api/places/photo', params={'name': 'places/abcde/photos/../../x'})
    finally:
        app.dependency_overrides.clear()
    assert bad.status_code == 422

    app.dependency_overrides[get_places_client] = lambda: StubClient(
        error=GeographicProviderError('Google Places', 'x', status_code=404)
    )
    try:
        with TestClient(app) as client:
            assert client.get('/api/places/photo', params={'name': PHOTO_NAME}).status_code == 404
    finally:
        app.dependency_overrides.clear()


def _facility(osm_id, longitude, latitude, name, open_now=None, **extra):
    return NormalizedParking(
        osm_id=osm_id, name=name,
        geometry={'type': 'Point', 'coordinates': [longitude, latitude]},
        parking_type='parking', fee=None, capacity=None, access=None,
        supports_car=None, supports_bike=None, tags={}, source='google_maps',
        open_now=open_now, **extra,
    )


class _EmptyDb:
    def scalars(self, _statement):
        class Result:
            def all(self):
                return []
        return Result()


def test_recommendations_carry_details_and_rank_closed_places_last():
    nearest_closed = _facility(
        'google/closed', 67.0881, 24.8933, 'Closest but closed', open_now=False,
        rating=3.9, rating_count=10,
    )
    open_one = _facility(
        'google/open', 67.0886, 24.8937, 'Slightly farther, open', open_now=True,
        rating=4.5, rating_count=200, weekday_hours=('Monday: Open 24 hours',),
        photos=(PlacePhoto(PHOTO_NAME, 800, 600, (PhotoAuthor('A. Person', None),)),),
    )

    class Stub:
        async def nearby_parking(self, *args, **kwargs):
            return (nearest_closed, open_one)

    app.dependency_overrides[get_google_places_client] = lambda: Stub()
    app.dependency_overrides[get_db] = lambda: (yield _EmptyDb())
    try:
        with TestClient(app) as client:
            payload = client.get('/api/parking/recommendations', params={
                'latitude': 24.8933, 'longitude': 67.0881,
            }).json()
    finally:
        app.dependency_overrides.clear()

    first, second = payload['results']
    assert [first['name'], second['name']] == ['Slightly farther, open', 'Closest but closed']
    assert first['rating'] == 4.5 and first['ratingCount'] == 200
    assert first['openingHours'] == {'openNow': True, 'weekdayDescriptions': ['Monday: Open 24 hours']}
    assert first['photos'][0]['name'] == PHOTO_NAME
    assert first['photos'][0]['authors'] == [{'name': 'A. Person', 'uri': None}]
    assert second['openingHours'] == {'openNow': False, 'weekdayDescriptions': []}


def test_recommendations_include_drive_time_when_available_and_survive_failure():
    from app.api.parking import get_routes_client

    class Places:
        async def nearby_parking(self, *args, **kwargs):
            return (_facility('google/a', 67.0881, 24.8933, 'A'), _facility('google/b', 67.0886, 24.8937, 'B'))

    class Drives:
        async def drive_times(self, origin, destinations):
            return [(420.0, 2500.0), None]

    class Broken:
        async def drive_times(self, origin, destinations):
            raise GeographicProviderError('Google Routes', 'down', status_code=503)

    def fetch(routes):
        app.dependency_overrides[get_google_places_client] = lambda: Places()
        app.dependency_overrides[get_routes_client] = lambda: routes
        app.dependency_overrides[get_db] = lambda: (yield _EmptyDb())
        try:
            with TestClient(app) as client:
                return client.get('/api/parking/recommendations', params={
                    'latitude': 24.8933, 'longitude': 67.0881,
                    'user_latitude': 24.86, 'user_longitude': 67.01,
                })
        finally:
            app.dependency_overrides.clear()

    ok = fetch(Drives()).json()['results']
    assert ok[0]['userDriveSeconds'] == 420 and ok[0]['userDriveMeters'] == 2500
    assert ok[1]['userDriveSeconds'] is None

    failed = fetch(Broken())
    assert failed.status_code == 200
    assert all(item['userDriveSeconds'] is None for item in failed.json()['results'])
    assert all(item['userDistanceMeters'] > 0 for item in failed.json()['results'])
