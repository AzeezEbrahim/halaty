"""Segmenter — deterministic section detection (tables, headers, lists, paragraphs).

Input: cleaned text
Output: list[Segment]
"""

import re

import structlog

from app.models.pipeline import Segment

logger = structlog.get_logger()

# Table detection: 3+ consecutive lines with consistent delimiters
_PIPE_LINE = re.compile(r".*\|.*\|")
_TAB_LINE = re.compile(r".*\t.*\t")
_COLON_ALIGNED = re.compile(r"^\s*\S+\s*:\s+\S")

# Header detection: ALL CAPS or "Title:" pattern
_HEADER_ALLCAPS = re.compile(r"^[A-Z\s\d/\-()]{5,}$")
_HEADER_COLON = re.compile(r"^[A-Z][\w\s]+:\s*$")

# List detection
_LIST_PATTERN = re.compile(r"^\s*[-*•]\s+\S|^\s*\d+[.)]\s+\S")


def segment_text(text: str) -> list[Segment]:
    """Split text into typed segments (table, header, list, paragraph).

    Splits on page break markers (---), then classifies each section.
    """
    if not text.strip():
        return []

    # Split by page breaks (from PDF reader / OCR)
    pages = re.split(r"\n---\n", text)
    segments: list[Segment] = []
    offset = 0

    for page_idx, page_text in enumerate(pages):
        if not page_text.strip():
            offset += len(page_text) + 4  # +4 for \n---\n
            continue

        lines = page_text.split("\n")
        i = 0

        while i < len(lines):
            line = lines[i]

            # Skip empty lines
            if not line.strip():
                offset += len(line) + 1
                i += 1
                continue

            # Try to detect tables (3+ consecutive matching lines)
            if _is_table_line(line):
                table_lines = [line]
                j = i + 1
                while j < len(lines) and _is_table_line(lines[j]):
                    table_lines.append(lines[j])
                    j += 1

                if len(table_lines) >= 3:
                    table_text = "\n".join(table_lines)
                    segments.append(Segment(
                        segment_type="table",
                        text=table_text,
                        start_offset=offset,
                        end_offset=offset + len(table_text),
                        page_number=page_idx,
                    ))
                    offset += len(table_text) + (j - i)  # +newlines
                    i = j
                    continue

            # Header detection
            if _HEADER_ALLCAPS.match(line.strip()) or _HEADER_COLON.match(line.strip()):
                segments.append(Segment(
                    segment_type="header",
                    text=line.strip(),
                    start_offset=offset,
                    end_offset=offset + len(line),
                    page_number=page_idx,
                ))
                offset += len(line) + 1
                i += 1
                continue

            # List detection (consecutive list items)
            if _LIST_PATTERN.match(line):
                list_lines = [line]
                j = i + 1
                while j < len(lines) and (_LIST_PATTERN.match(lines[j]) or
                                           (lines[j].strip() and lines[j].startswith("  "))):
                    list_lines.append(lines[j])
                    j += 1

                list_text = "\n".join(list_lines)
                segments.append(Segment(
                    segment_type="list",
                    text=list_text,
                    start_offset=offset,
                    end_offset=offset + len(list_text),
                    page_number=page_idx,
                ))
                offset += len(list_text) + (j - i)
                i = j
                continue

            # Default: paragraph (collect consecutive non-empty, non-special lines)
            para_lines = [line]
            j = i + 1
            while j < len(lines):
                next_line = lines[j]
                if not next_line.strip():
                    break
                if (_is_table_line(next_line) or
                        _HEADER_ALLCAPS.match(next_line.strip()) or
                        _HEADER_COLON.match(next_line.strip()) or
                        _LIST_PATTERN.match(next_line)):
                    break
                para_lines.append(next_line)
                j += 1

            para_text = "\n".join(para_lines)
            segments.append(Segment(
                segment_type="paragraph",
                text=para_text,
                start_offset=offset,
                end_offset=offset + len(para_text),
                page_number=page_idx,
            ))
            offset += len(para_text) + (j - i)
            i = j

        offset += 4  # for \n---\n between pages

    logger.info(
        "segmented",
        total=len(segments),
        tables=sum(1 for s in segments if s.segment_type == "table"),
        headers=sum(1 for s in segments if s.segment_type == "header"),
        lists=sum(1 for s in segments if s.segment_type == "list"),
        paragraphs=sum(1 for s in segments if s.segment_type == "paragraph"),
    )
    return segments


def _is_table_line(line: str) -> bool:
    """Check if a line looks like part of a table."""
    stripped = line.strip()
    if not stripped:
        return False
    # Pipe-delimited
    if _PIPE_LINE.match(stripped):
        return True
    # Tab-delimited (2+ tabs)
    if stripped.count("\t") >= 2:
        return True
    # Colon-aligned with values (common in lab reports)
    if _COLON_ALIGNED.match(stripped):
        # Must also have a number to be table-like
        if re.search(r"\d+\.?\d*", stripped):
            return True
    # Space-delimited columns (3+ groups of non-space separated by spaces)
    parts = re.split(r"\s{2,}", stripped)
    if len(parts) >= 3 and any(re.match(r"[\d.]+", p) for p in parts):
        return True
    return False
