import os

os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+psycopg://test:test@localhost:5432/smartpark_test",
)


import pytest


@pytest.fixture(autouse=True)
def offline_drive_times():
    """Keep tests from calling Google for drive times, even when a real key is configured."""
    from app.api.parking import get_routes_client
    from app.main import app

    class Offline:
        async def drive_times(self, origin, destinations):
            return [None] * len(destinations)

    app.dependency_overrides[get_routes_client] = lambda: Offline()
    yield
    app.dependency_overrides.pop(get_routes_client, None)
