###########################################################
# File: player_name_resolution.py
#
# Description:
# Fuzzy matching helper that aligns OCR name output with a
# curated roster of known players to stabilize results.
###########################################################

from rapidfuzz import fuzz, process

###########################################################
# Known Player Corpus
###########################################################
known_players = [
    "Tree Otter",
    "smøkingQuacc",
    "CrazyMojo",
    "JustYikeThings",
    "sushi",
    "tiewhy",
    "Gregor Diamond",
    "Nerf Pantheon",
    "RushOppa",
    "chopsticcs",
]


###########################################################
# Public API
###########################################################
def fuzzy_correct_name(raw):
    if not raw:
        return raw
    match_name, score, _ = process.extractOne(raw, known_players, scorer=fuzz.WRatio)
    return match_name if score >= 70 else raw

