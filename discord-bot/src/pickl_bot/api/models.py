from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ApiModel(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class ApiErrorData(ApiModel):
    code: str
    message: str
    retryable: bool = False


class SetupLinkData(ApiModel):
    setup_url: str = Field(alias="setupUrl")
    expires_at: str = Field(alias="expiresAt")


class AccessData(ApiModel):
    allowed: bool


class PreviewData(ApiModel):
    public_id: str = Field(alias="publicId", min_length=8, max_length=32)
    participant_count: int = Field(alias="participantCount", ge=6, le=10)
    roster: list[str]
    expires_at: str = Field(alias="expiresAt")

    @field_validator("roster")
    @classmethod
    def valid_roster(cls, value: list[str]) -> list[str]:
        if not 6 <= len(value) <= 10 or any(not item.strip() or len(item) > 100 for item in value):
            raise ValueError("roster must contain 6 to 10 bounded player names")
        return value


class ConfirmedPreviewData(PreviewData):
    draft_url: str = Field(alias="draftUrl")
    already_active: bool = Field(default=False, alias="alreadyActive")


class DismissedPreviewData(ApiModel):
    public_id: str = Field(alias="publicId")
    state: Literal["preview", "active", "dismissed"]


class Choice(ApiModel):
    name: str = Field(min_length=1, max_length=100)
    value: str = Field(min_length=1, max_length=100)


class OptionsData(ApiModel):
    choices: list[Choice]

    @field_validator("choices")
    @classmethod
    def discord_choice_limit(cls, value: list[Choice]) -> list[Choice]:
        if len(value) > 25:
            raise ValueError("Discord autocomplete allows at most 25 choices")
        return value


class ProfileStats(ApiModel):
    games: int = Field(ge=0)
    wins: int = Field(ge=0)
    losses: int = Field(ge=0)
    win_rate: str = Field(alias="winRate", max_length=32)
    kda: str = Field(max_length=32)
    damage_per_min: str = Field(alias="damagePerMin", max_length=32)
    gold_per_min: str = Field(alias="goldPerMin", max_length=32)
    cs_per_min: str = Field(alias="csPerMin", max_length=32)
    vision_score_per_game: str = Field(alias="visionScorePerGame", max_length=32)
    signature_champion: str = Field(alias="signatureChampion", max_length=100)


class ProfileData(ApiModel):
    display_name: str = Field(alias="displayName", min_length=1, max_length=100)
    dashboard_url: str = Field(alias="dashboardUrl")
    roles: list[str] = Field(max_length=2)
    rank: str | None = Field(default=None, max_length=100)
    stats: ProfileStats
