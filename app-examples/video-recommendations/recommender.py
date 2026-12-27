"""Flag-gated ranking for the Reelwise demo."""

from __future__ import annotations

from random import Random
from typing import Any

from catalog import CATALOG

RAIL_SIZE = 8
SHELF_SIZE = 4


def _card(video: dict[str, Any], signal: str, match: int | None = None) -> dict[str, Any]:
    """Use the popularity-based display score outside the personalized rail."""
    if match is None:
        match = round(50 + video["popularity"] * 0.6 * 0.4)
    return {
        "id": video["id"],
        "title": video["title"],
        "year": video["year"],
        "genres": video["genres"],
        "regions": video["regions"],
        "runtime": video["runtime"],
        "rating": video["rating"],
        "tagline": video["tagline"],
        "hue": video["hue"],
        "premium": video["premium"],
        "match": match,
        "signals": [signal],
    }


def rank_personalized(user_id: str) -> list[dict[str, Any]]:
    """Simulate stable match scores for each viewer without storing watch history."""
    rng = Random(user_id)
    picks = [_card(video, "Picked for you", rng.randint(50, 99)) for video in CATALOG]
    picks.sort(key=lambda item: -item["match"])
    return picks[:RAIL_SIZE]


def trending() -> list[dict[str, Any]]:
    """The fallback rail used when the master switch is off."""
    ordered = sorted(CATALOG, key=lambda video: (-video["popularity"], video["title"]))
    return [
        _card(video, "Trending worldwide")
        for video in ordered[:RAIL_SIZE]
    ]


def early_access_shelf(recommended_ids: set[str]) -> list[dict[str, Any]]:
    """Premium titles the main rail did not already show, newest first."""
    pool = [video for video in CATALOG if video["id"] not in recommended_ids]
    premium = sorted(
        (video for video in pool if video["premium"]),
        key=lambda video: (-video["popularity"], video["title"]),
    )
    newest = sorted(
        (video for video in pool if not video["premium"]),
        key=lambda video: (-video["year"], -video["popularity"]),
    )

    shelf: list[dict[str, Any]] = []
    for video in premium:
        shelf.append(_card(video, "Early access for Premium"))
    for video in newest:
        if len(shelf) >= SHELF_SIZE:
            break
        shelf.append(_card(video, "New this season"))

    return shelf[:SHELF_SIZE]
