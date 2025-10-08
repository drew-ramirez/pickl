###########################################################
# File: download_champion_icons.py
#
###########################################################

import os
import requests

OUTPUT_DIR = "assets/champions"
os.makedirs(OUTPUT_DIR, exist_ok=True)

CHAMPION_LIST_URL = "https://ddragon.leagueoflegends.com/cdn/14.19.1/data/en_US/champion.json"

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

def fetch_champion_names():
    response = requests.get(CHAMPION_LIST_URL)
    response.raise_for_status()
    data = response.json()
    return list(data["data"].keys())

def already_downloaded(champion):
    champ = champion.lower().replace(" ", "").replace("'", "")
    for file in os.listdir(OUTPUT_DIR):
        if file.startswith(champ) and file.endswith(".png"):
            return True
    return False

def try_download(url, dest_path):
    try:
        response = requests.get(url, timeout=10)
        if response.status_code == 200 and response.headers.get("content-type", "").startswith("image"):
            with open(dest_path, "wb") as f:
                f.write(response.content)
            print(f"[OK] {os.path.basename(dest_path)}")
            return True
        return False
    except Exception as e:
        print(f"[ERR] {url} -> {e}")
        return False

def download_icon(champion_name):
    champ = champion_name.lower().replace(" ", "").replace("'", "")

    # skip if already donnloaded
    if already_downloaded(champion_name):
        print(f"[SKIP] {champ} (already downloaded)")
        return

    # special-case champions
    if champ in SPECIAL_CASES:
        url = SPECIAL_CASES[champ]
        filename = os.path.basename(url)
        output_path = os.path.join(OUTPUT_DIR, filename)
        if try_download(url, output_path):
            return
        else:
            print(f"[MISS] {champ} - special case failed")
            return

    # try the default templates
    for template in CDN_TEMPLATES:
        url = template.format(champ=champ)
        filename = os.path.basename(url)
        output_path = os.path.join(OUTPUT_DIR, filename)
        if try_download(url, output_path):
            return

    print(f"[MISS] {champ} - no valid circle icon found")

def main():
    print("[INFO] Fetching champion list...")
    champs = fetch_champion_names()
    print(f"[INFO] Found {len(champs)} champions\n")

    for champ in champs:
        download_icon(champ)

    print("\n[INFO] Download complete.")

if __name__ == "__main__":
    main()
