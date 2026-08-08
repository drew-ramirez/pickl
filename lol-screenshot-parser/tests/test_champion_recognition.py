import cv2
import numpy as np
import pytest


def _catalog_image(kind: str = "round"):
    from importlib import resources

    from lol_screenshot_parser.champion_assets import load_catalog

    catalog = load_catalog()
    variant = catalog.variants[0]
    relative = variant.round_path if kind == "round" else variant.square_path
    raw = resources.files("lol_screenshot_parser").joinpath(
        "assets", "champions", catalog.version, relative
    ).read_bytes()
    image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
    assert image is not None
    return catalog, image, variant.display_name


@pytest.mark.unit
def test_feature_extraction_is_invariant_to_excluded_player_border():
    from lol_screenshot_parser.champion_recognition import extract_features
    from lol_screenshot_parser.champion_assets import load_catalog

    catalog = load_catalog()
    image = np.full((96, 96, 3), 80, dtype=np.uint8)
    yy, xx = np.mgrid[:96, :96]
    interior = ((xx - 47.5) ** 2 + (yy - 47.5) ** 2) <= 32**2
    image[interior] = (35, 100, 175)
    altered = image.copy()
    altered[~catalog.player_mask] = (245, 210, 40)

    first = extract_features(image, catalog.player_mask)
    second = extract_features(altered, catalog.player_mask)
    assert np.allclose(first, second, atol=1e-5)


@pytest.mark.unit
def test_recognizer_searches_the_complete_catalog_and_returns_top_five():
    from lol_screenshot_parser.champion_recognition import ChampionRecognizer

    catalog, image, expected = _catalog_image()
    match = ChampionRecognizer(catalog).recognize(
        image, (0, 0, image.shape[0], image.shape[1]), kind="player"
    )

    assert len(catalog.display_names) >= 170
    assert len(match.candidates) == 5
    assert match.candidates[0].display_name == expected
    assert match.status == "accepted"
    assert match.champion == expected


@pytest.mark.unit
def test_low_confidence_and_empty_bans_fail_closed():
    from lol_screenshot_parser.champion_recognition import ChampionRecognizer
    from lol_screenshot_parser.champion_assets import load_catalog

    catalog = load_catalog()
    recognizer = ChampionRecognizer(catalog)
    blank = np.zeros((96, 96, 3), dtype=np.uint8)

    player = recognizer.recognize(blank, (0, 0, 96, 96), kind="player")
    ban = recognizer.recognize(blank, (0, 0, 96, 96), kind="ban")

    assert player.champion is None
    assert player.status == "review"
    assert ban.champion is None
    assert ban.status == "empty"


@pytest.mark.unit
def test_square_catalog_asset_is_recognized_as_a_ban():
    from lol_screenshot_parser.champion_recognition import ChampionRecognizer

    catalog, image, expected = _catalog_image("square")
    match = ChampionRecognizer(catalog).recognize(
        image, (0, 0, image.shape[0], image.shape[1]), kind="ban"
    )
    assert match.status == "accepted"
    assert match.champion == expected
