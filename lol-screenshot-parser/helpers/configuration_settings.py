###########################################################
# File: configuration_settings.py
#
# Description:
# Central location for environment initialization,
# resource paths, geometric constants used throughout
# the scoreboard extraction workflow.
###########################################################

import os

import pytesseract
from dotenv import load_dotenv

###########################################################
# Environment Configuration
###########################################################
load_dotenv()


def configure_tesseract_executable_path_from_environment():
    """Load the Tesseract executable path from .env and register it."""
    tess_path = os.getenv("TESSERACT_PATH")
    if tess_path:
        pytesseract.pytesseract.tesseract_cmd = tess_path
    return tess_path


###########################################################
# Resource Paths and Flags
###########################################################
SCREENSHOT_PATH = "screenshots/scoreboard.png"
CHAMPION_ASSET_DIR = "assets/champions"
DEBUG_DRAW = True  # enable debug rectangles on output image


###########################################################
# Geometric Constants (tune if alignment is off)
###########################################################
team1_start_y = 267
team2_start_y = 590
row_height = 53
crop_height = 50
rows_per_team = 5
padding_y = 3

column_ranges = {
    "name": (201, 450),
    "kda": (755, 950),
    "cs": (946, 1052),
    "gold": (1052, 1166),
    "champion": (145, 205),
}
