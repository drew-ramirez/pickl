from __future__ import annotations

import pytest
from pydantic import ValidationError

from pickl_bot.api.models import OptionsData, ProfileData
from pickl_bot.cogs.profile import profile_embed
from pickl_bot.responses import safe_discord_text


def test_autocomplete_response_is_capped_at_25() -> None:
    with pytest.raises(ValidationError, match="at most 25"):
        OptionsData.model_validate(
            {"choices": [{"name": f"Player {i}", "value": str(i)} for i in range(26)]}
        )


def test_imported_markdown_and_mentions_are_escaped() -> None:
    value = safe_discord_text("@everyone [click](https://bad.test)")
    assert "@\u200beveryone" in value
    assert "\\[click\\]" in value


def test_profile_embed_uses_validated_presentation_data() -> None:
    profile = ProfileData.model_validate(
        {
            "displayName": "Player *One*",
            "dashboardUrl": "https://pickl.test/collection/dashboard/players",
            "roles": ["Middle"],
            "rank": "Gold I",
            "stats": {
                "games": 4,
                "wins": 3,
                "losses": 1,
                "winRate": "75%",
                "kda": "3.2",
                "damagePerMin": "650",
                "goldPerMin": "410",
                "csPerMin": "7.1",
                "visionScorePerGame": "22",
                "signatureChampion": "Ahri",
            },
        }
    )
    embed = profile_embed(profile)
    assert embed.title == "Player \\*One\\*"
    assert len(embed.fields) == 11
