class ParserError(Exception):
    """Base class for parser failures that callers may safely surface."""


class ConfigError(ParserError):
    """Raised when parser configuration is missing or invalid."""


class ImageReadError(ParserError):
    """Raised when an image cannot be decoded."""


class OcrError(ParserError):
    """Raised when OCR fails."""


class OcrConfigurationError(OcrError):
    """Raised when Tesseract is unavailable or misconfigured."""
