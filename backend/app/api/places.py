"""Place media proxied through the server so the Google key never reaches the browser."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.services.google_places import GooglePlacesClient
from app.services.providers import GeographicProviderError

router = APIRouter(prefix="/api/places", tags=["places"])


def get_places_client() -> GooglePlacesClient:
    return GooglePlacesClient()


@router.get("/photo")
async def place_photo(
    name: Annotated[str, Query(min_length=10, max_length=700)],
    max_width: Annotated[int, Query(ge=64, le=1200)] = 400,
    provider: GooglePlacesClient = Depends(get_places_client),
) -> Response:
    try:
        content, content_type = await provider.fetch_photo(name, max_width)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Invalid photo reference") from exc
    except GeographicProviderError as exc:
        if exc.status_code in (400, 404):
            raise HTTPException(status_code=404, detail="Photo not found") from exc
        if exc.status_code == 429:
            raise HTTPException(status_code=429, detail="Photo provider rate limit reached") from exc
        raise HTTPException(
            status_code=503 if exc.status_code == 503 else 502,
            detail="Photo provider is unavailable",
        ) from exc
    # Short, private browser caching only; nothing is stored on the server.
    return Response(
        content=content,
        media_type=content_type,
        headers={"Cache-Control": "private, max-age=3600"},
    )
