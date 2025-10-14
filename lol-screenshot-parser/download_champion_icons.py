###########################################################
# File: download_champion_icons.py
#
###########################################################

import os
import requests

OUTPUT_DIR = "assets/champions"
os.makedirs(OUTPUT_DIR, exist_ok=True)

CHAMPION_LIST_URL = (
    "https://ddragon.leagueoflegends.com/cdn/14.19.1/data/en_US/champion.json"
)

# common filename patterns
CDN_TEMPLATES = [
    "https://raw.communitydragon.org/latest/game/assets/characters/{champ}/hud/{champ}_circle.png",
    "https://raw.communitydragon.org/latest/game/assets/characters/{champ}/hud/{champ}_circle_0.png",
]

# special-case internal asset names or reworks from cdn
SPECIAL_CASES = {
    "anivia": "https://raw.communitydragon.org/latest/game/assets/characters/anivia/hud/cryophoenix_circle.png",
    "aurora": "https://raw.communitydragon.org/latest/game/assets/characters/aurora/hud/aurora_circle_0.aurora.png",
    "blitzcrank": "https://raw.communitydragon.org/latest/game/assets/characters/blitzcrank/hud/steamgolem_circle.png",
    "chogath": "https://raw.communitydragon.org/latest/game/assets/characters/chogath/hud/greenterror_circle.png",
    "leblanc": "https://raw.communitydragon.org/latest/game/assets/characters/leblanc/hud/leblanc_circle_0.leblanc_rework.png",
    "orianna": "https://raw.communitydragon.org/latest/game/assets/characters/orianna/hud/oriana_circle.png",
    "rammus": "https://raw.communitydragon.org/latest/game/assets/characters/rammus/hud/armordillo_circle.png",
    "shaco": "https://raw.communitydragon.org/latest/game/assets/characters/shaco/hud/jester_circle.png",
    "teemo": "https://raw.communitydragon.org/latest/game/assets/characters/teemo/hud/teemo_circle_0.asu_teemo.png",
    "viktor": "https://raw.communitydragon.org/latest/game/assets/characters/viktor/hud/viktor_circle_0.viktorvgu.png",
    "xinzhao": "https://raw.communitydragon.org/latest/game/assets/characters/xinzhao/hud/xinzhaorework_circle_0.xinzhaorework.png",
    "zilean": "https://raw.communitydragon.org/latest/game/assets/characters/zilean/hud/chronokeeper_circle.png",
}

# Internal id aliases, normalize everywhere
ALIASES = {
    "monkeyking": "wukong",
    "cardmaster": "twistedfate",
    "armordillo": "rammus",
    "steamgolem": "blitzcrank",
    "cryophoenix": "anivia",
    "greenterror": "chogath",
    "oriana": "orianna",
    "xinzhaorework": "xinzhao",
}


def canon(name: str) -> str:
    """Canonicalize a champion id: lowercase, strip spaces/apostrophes, apply aliases."""
    n = name.lower().replace(" ", "").replace("'", "")
    return ALIASES.get(n, n)


def normalized_output_path(champ: str, url: str) -> str:
    """
    Forces filenames to {champ}_circle.png or {champ}_circle_0.png
    """
    champ = canon(champ)
    base = os.path.basename(url).lower()
    # prefer "_circle_0" if present in the url, else "_circle"
    suffix = "_circle_0" if "_circle_0" in base else "_circle"
    return os.path.join(OUTPUT_DIR, f"{champ}{suffix}.png")


def already_downloaded(champion: str) -> bool:
    champ = canon(champion)
    candidates = (
        os.path.join(OUTPUT_DIR, f"{champ}_circle.png"),
        os.path.join(OUTPUT_DIR, f"{champ}_circle_0.png"),
    )
    return any(os.path.exists(p) for p in candidates)


def try_download(url: str, dest_path: str) -> bool:
    try:
        r = requests.get(url, timeout=10)
        if r.status_code == 200 and r.headers.get(
            "content-type", ""
        ).lower().startswith("image"):
            with open(dest_path, "wb") as f:
                f.write(r.content)
            return True
        return False
    except Exception:
        return False


def fetch_champion_names():
    r = requests.get(CHAMPION_LIST_URL, timeout=10)
    r.raise_for_status()
    data = r.json()
    # DDragon keys are like "Aatrox", "Ahri", "KogMaw", "Wukong"
    return [canon(k) for k in data["data"].keys()]


# CORE DOWNLAODS

def download_icon(champion_name: str):
    champ = canon(champion_name)

    if already_downloaded(champion_name):
        print(f"[SKIP] {champ} (already downloaded)")
        return

    # special-case champions
    if champ in SPECIAL_CASES:
        url = SPECIAL_CASES[champ]
        out = normalized_output_path(champ, url)
        if try_download(url, out):
            print(f"[OK]  {os.path.basename(out):<28} (special)")
            return
        else:
            print(f"[MISS] {champ} - special case failed (trying templates)")

    # try the default templates
    for template in CDN_TEMPLATES:
        url = template.format(champ=champ)
        out = normalized_output_path(champ, url)
        if try_download(url, out):
            print(f"[OK]  {os.path.basename(out)}")
            return

    print(f"[MISS] {champ} - no valid circle icon found")

def main():
    print("[INFO] Fetching champion list...")
    champs = fetch_champion_names()
    print(f"[INFO] Found {len(champs)} champions\n")

    for champ in sorted(champs):
        download_icon(champ)

    print("\n[INFO] Download complete.")

if __name__ == "__main__":
    main()
