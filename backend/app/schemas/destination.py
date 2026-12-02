from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CoordinateResponse(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class DestinationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    category: str | None
    address: str | None
    location: CoordinateResponse
    # Google place ID: safe to keep, unlike names and addresses, so saved places can be looked up again.
    place_id: str | None = Field(default=None, serialization_alias="placeId")


class DestinationSearchResponse(BaseModel):
    results: list[DestinationResponse]
