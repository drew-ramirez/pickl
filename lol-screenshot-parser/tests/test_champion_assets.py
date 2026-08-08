import pytest


@pytest.mark.unit
def test_local_catalog_is_complete_and_aliases_are_canonical():
    from lol_screenshot_parser.champion_assets import load_catalog, normalize_champion_key

    catalog = load_catalog()

    assert catalog.champion_count >= 170
    assert len(catalog.variants) >= catalog.champion_count
    assert all(catalog.canonical_to_variant_indices[champion_id] for champion_id in catalog.champion_ids)
    assert catalog.round_features.shape[0] == len(catalog.variants)
    assert catalog.square_features.shape[0] == len(catalog.variants)
    assert catalog.round_features.shape[1] == 4
    assert catalog.square_features.shape[1] == 4
    assert catalog.round_features.shape[2] == catalog.player_mask.sum()
    assert catalog.square_features.shape[2] == catalog.ban_mask.sum()

    assert normalize_champion_key("Kog'Maw") == "kogmaw"
    assert normalize_champion_key("Cho'Gath") == "chogath"
    assert normalize_champion_key("Xin Zhao") == "xinzhao"
    assert normalize_champion_key("Wukong") == "wukong"
    assert normalize_champion_key("LeBlanc") == "leblanc"
    assert normalize_champion_key("Nunu & Willump") == "nunuwillump"
    assert normalize_champion_key("Jarvan IV") == "jarvaniv"
    assert catalog.display_name_for("monkeyking") == "Wukong"
    assert catalog.display_name_for("cardmaster") == "Twisted Fate"


@pytest.mark.unit
def test_catalog_thresholds_are_global_and_local():
    from lol_screenshot_parser.champion_assets import load_catalog

    thresholds = load_catalog().thresholds
    assert 0 < thresholds.player_score < 1
    assert 0 < thresholds.ban_score < 1
    assert thresholds.player_margin > 0
    assert thresholds.ban_margin > 0
