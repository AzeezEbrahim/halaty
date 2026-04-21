"""BBox utilities for working with bounding boxes."""

from app.models.common import BoundingBox


def merge_bboxes(boxes: list[BoundingBox]) -> BoundingBox | None:
    """Merge multiple bounding boxes into one encompassing box."""
    if not boxes:
        return None
    if len(boxes) == 1:
        return boxes[0]

    page = boxes[0].page
    x1 = min(b.x1 for b in boxes)
    y1 = min(b.y1 for b in boxes)
    x2 = max(b.x2 for b in boxes)
    y2 = max(b.y2 for b in boxes)
    page_width = boxes[0].page_width
    page_height = boxes[0].page_height

    return BoundingBox(
        page=page, x1=x1, y1=y1, x2=x2, y2=y2,
        page_width=page_width, page_height=page_height,
    )


def bbox_overlap(a: BoundingBox, b: BoundingBox) -> float:
    """Compute overlap ratio (IoU) between two bounding boxes on the same page."""
    if a.page != b.page:
        return 0.0

    x_overlap = max(0, min(a.x2, b.x2) - max(a.x1, b.x1))
    y_overlap = max(0, min(a.y2, b.y2) - max(a.y1, b.y1))
    intersection = x_overlap * y_overlap

    area_a = (a.x2 - a.x1) * (a.y2 - a.y1)
    area_b = (b.x2 - b.x1) * (b.y2 - b.y1)
    union = area_a + area_b - intersection

    if union <= 0:
        return 0.0
    return intersection / union
