"""Photo references returned by Google Places. Only references are kept, never image bytes."""

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class PhotoAuthor:
    name: str
    uri: str | None


@dataclass(frozen=True, slots=True)
class PlacePhoto:
    name: str
    width: int | None
    height: int | None
    authors: tuple[PhotoAuthor, ...]
