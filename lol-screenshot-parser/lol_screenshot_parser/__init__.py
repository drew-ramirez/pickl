from .config import config_from_payload, load_config, load_config_file, load_config_from_dict
from .exceptions import ConfigError, ImageReadError, OcrConfigurationError, OcrError, ParserError

__all__ = [
    "ConfigError",
    "DebugOptions",
    "ImageReadError",
    "OcrConfigurationError",
    "OcrError",
    "ParserError",
    "config_from_payload",
    "load_config",
    "load_config_file",
    "load_config_from_dict",
    "parse_images_folder",
]


def __getattr__(name: str):
    if name in {"DebugOptions", "parse_images_folder"}:
        from .parser import DebugOptions, parse_images_folder

        return {"DebugOptions": DebugOptions, "parse_images_folder": parse_images_folder}[name]
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
