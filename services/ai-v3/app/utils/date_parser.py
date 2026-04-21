"""Regex date extraction — from v2 preprocessor."""

import re

_DATE_PATTERNS = [
    r"\b(\d{4})[/-](\d{1,2})[/-](\d{1,2})\b",
    r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b",
    r"\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})\b",
    r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b",
]

_MONTH_MAP = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}


def extract_date(text: str) -> str | None:
    """Extract the first valid date from text, return as YYYY-MM-DD."""
    for pattern in _DATE_PATTERNS:
        match = re.search(pattern, text[:2000])
        if not match:
            continue
        groups = match.groups()
        try:
            if re.match(r"\d{4}", groups[0]):
                y, m, d = int(groups[0]), int(groups[1]), int(groups[2])
            elif groups[0].isdigit() and groups[1].isdigit() and len(groups) == 3 and groups[2].isdigit() and len(groups[2]) == 4:
                d, m, y = int(groups[0]), int(groups[1]), int(groups[2])
            elif not groups[0].isdigit():
                month_str = groups[0][:3].lower()
                m = _MONTH_MAP.get(month_str, 0)
                d = int(groups[1].rstrip(","))
                y = int(groups[2])
            else:
                d = int(groups[0])
                month_str = groups[1][:3].lower()
                m = _MONTH_MAP.get(month_str, 0)
                y = int(groups[2])

            if 1900 < y < 2100 and 1 <= m <= 12 and 1 <= d <= 31:
                return f"{y:04d}-{m:02d}-{d:02d}"
        except (ValueError, IndexError):
            continue
    return None


def validate_date(date_str: str | None) -> str | None:
    """Validate that a date string is YYYY-MM-DD format."""
    if not date_str:
        return None
    match = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", date_str)
    if not match:
        return None
    y, m, d = int(match.group(1)), int(match.group(2)), int(match.group(3))
    if 1900 < y < 2100 and 1 <= m <= 12 and 1 <= d <= 31:
        return date_str
    return None
