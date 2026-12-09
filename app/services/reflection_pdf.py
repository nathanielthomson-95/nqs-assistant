"""PDF export for reflections.

Two shapes:
- `render_reflection(reflection)`  one reflection as a single-page PDF
- `render_portfolio(child, rows)`  a child's reflections as a date-sorted
  portfolio with a cover page and one entry per reflection

Pure reportlab. No Jinja, no WeasyPrint, no system dependencies to add
to the Fly image. The PDFs are plain but legible, which is what an A&R
reviewer or a family actually needs. Fancier styling can come later if
centres ask for it.

The output is bytes, so the router can stream it as a file download
without hitting disk.
"""
from __future__ import annotations

from datetime import date
from io import BytesIO
from typing import Iterable

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    HRFlowable,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
)

from app.schemas import ReflectionRead


# --- Styles ---

def _styles():
    """Build a small style sheet with ink-ish colours matching the app."""
    base = getSampleStyleSheet()
    styles = {}
    ink = colors.HexColor("#1a1a1a")
    muted = colors.HexColor("#6b6b6b")
    accent = colors.HexColor("#2b2b2b")

    styles["cover_title"] = ParagraphStyle(
        "cover_title",
        parent=base["Title"],
        fontName="Helvetica-Bold",
        fontSize=28,
        leading=34,
        textColor=ink,
        alignment=TA_LEFT,
        spaceAfter=6,
    )
    styles["cover_subtitle"] = ParagraphStyle(
        "cover_subtitle",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=12,
        leading=16,
        textColor=muted,
        spaceAfter=20,
    )
    styles["entry_date"] = ParagraphStyle(
        "entry_date",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=9,
        textColor=muted,
        spaceAfter=2,
    )
    styles["entry_title"] = ParagraphStyle(
        "entry_title",
        parent=base["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=16,
        leading=20,
        textColor=ink,
        spaceAfter=4,
    )
    styles["entry_meta"] = ParagraphStyle(
        "entry_meta",
        parent=base["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=9,
        textColor=muted,
        spaceAfter=10,
    )
    styles["body"] = ParagraphStyle(
        "body",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=11,
        leading=16,
        textColor=ink,
        spaceAfter=10,
    )
    styles["section_label"] = ParagraphStyle(
        "section_label",
        parent=base["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        textColor=accent,
        spaceAfter=3,
    )
    styles["tag_row"] = ParagraphStyle(
        "tag_row",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=10,
        leading=14,
        textColor=ink,
        spaceAfter=6,
    )
    styles["footer"] = ParagraphStyle(
        "footer",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=8,
        textColor=muted,
    )
    return styles


# --- Rendering helpers ---

def _escape(text: str) -> str:
    """Escape reportlab-paragraph specials. reportlab accepts HTML-like
    markup so we have to protect & and angle brackets."""
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def _paragraphs(body: str, style) -> list:
    """Turn a multi-line body into a list of Paragraph flowables, one per
    non-empty line block, so line breaks render the way the educator typed
    them."""
    flowables = []
    for block in body.split("\n"):
        if block.strip():
            flowables.append(Paragraph(_escape(block), style))
        else:
            flowables.append(Spacer(1, 4))
    return flowables


def _tag_row(label: str, items: Iterable[str], prefix: str | None, styles) -> list:
    items = list(items)
    if not items:
        return []
    label_p = Paragraph(label, styles["section_label"])
    tags = ", ".join(f"{prefix} {x}" if prefix else x for x in items)
    tags_p = Paragraph(_escape(tags), styles["tag_row"])
    return [label_p, tags_p]


def _entry_flowables(r: ReflectionRead, styles) -> list:
    """The flowables for one reflection, excluding any page break."""
    flowables = []
    flowables.append(Paragraph(_format_date(r.reflected_on), styles["entry_date"]))
    if r.title:
        flowables.append(Paragraph(_escape(r.title), styles["entry_title"]))
    meta_bits = [f"{r.kind} reflection", f"by {r.author}"]
    if r.mood:
        meta_bits.append(r.mood)
    if r.jurisdiction:
        meta_bits.append(r.jurisdiction.value if hasattr(r.jurisdiction, "value") else str(r.jurisdiction))
    flowables.append(Paragraph(_escape(" · ".join(meta_bits)), styles["entry_meta"]))

    flowables.extend(_paragraphs(r.body, styles["body"]))

    if r.children:
        flowables.append(Spacer(1, 4))
        flowables.extend(_tag_row("Children", r.children, None, styles))
    flowables.extend(_tag_row("NQS Quality Areas", r.nqs_quality_areas, "QA", styles))
    flowables.extend(_tag_row("NQS Elements", r.nqs_elements, None, styles))
    flowables.extend(_tag_row("EYLF Outcomes", r.eylf_outcomes, "Outcome", styles))
    flowables.extend(_tag_row("MTOP Outcomes", r.mtop_outcomes, "Outcome", styles))
    flowables.extend(_tag_row("VEYLDF Outcomes", r.veyldf_outcomes, "Outcome", styles))
    flowables.extend(_tag_row("Tags", r.tags, None, styles))

    if r.attachments:
        flowables.append(Spacer(1, 4))
        flowables.append(Paragraph("Attachments", styles["section_label"]))
        for a in r.attachments:
            bits = [a.kind.value if hasattr(a.kind, "value") else str(a.kind)]
            if a.caption:
                bits.append(a.caption)
            if a.url:
                bits.append(a.url)
            flowables.append(
                Paragraph("• " + _escape(" — ".join(bits)), styles["body"])
            )

    return flowables


_WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
_MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


def _format_date(d: date | None) -> str:
    """Portable "Monday 9 December 2026" format. Avoids platform-specific
    strftime tokens so tests on Windows match prod on Linux."""
    if not d or not hasattr(d, "strftime"):
        return str(d or "")
    return f"{_WEEKDAYS[d.weekday()]} {d.day} {_MONTHS[d.month - 1]} {d.year}"


def _footer(canvas, doc, label: str):
    """Draw a small footer on every page."""
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#8a8a8a"))
    canvas.drawString(20 * mm, 12 * mm, label)
    canvas.drawRightString(
        A4[0] - 20 * mm, 12 * mm, f"Page {doc.page}"
    )
    canvas.restoreState()


# --- Public API ---

def render_reflection(reflection: ReflectionRead) -> bytes:
    """Single-reflection PDF."""
    buffer = BytesIO()
    styles = _styles()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=22 * mm,
        rightMargin=22 * mm,
        topMargin=22 * mm,
        bottomMargin=22 * mm,
        title=reflection.title or f"Reflection {reflection.id}",
        author=reflection.author,
    )
    label = f"Precedent reflection · {reflection.author}"
    doc.build(
        _entry_flowables(reflection, styles),
        onFirstPage=lambda c, d: _footer(c, d, label),
        onLaterPages=lambda c, d: _footer(c, d, label),
    )
    return buffer.getvalue()


def render_portfolio(child: str, reflections: list[ReflectionRead]) -> bytes:
    """Per-child portfolio: cover page, then one entry per reflection.

    Reflections are already date-sorted newest-first by the service; we
    reverse here so the portfolio reads oldest-first, which is how a
    family or an A&R reviewer naturally reads a learning journey.
    """
    buffer = BytesIO()
    styles = _styles()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=22 * mm,
        rightMargin=22 * mm,
        topMargin=22 * mm,
        bottomMargin=22 * mm,
        title=f"{child} — Learning portfolio",
        author=reflections[0].author if reflections else "",
    )

    rows = list(reversed(reflections))

    flowables: list = []
    # Cover
    flowables.append(Paragraph(_escape(child), styles["cover_title"]))
    flowables.append(Paragraph("Learning portfolio", styles["cover_subtitle"]))
    if rows:
        first = rows[0].reflected_on
        last = rows[-1].reflected_on
        span = _format_date(first)
        if last != first:
            span = f"{_format_date(first)} – {_format_date(last)}"
        flowables.append(Paragraph(span, styles["entry_date"]))
    flowables.append(Spacer(1, 6))
    flowables.append(
        Paragraph(
            f"{len(rows)} reflection{'s' if len(rows) != 1 else ''}",
            styles["entry_meta"],
        )
    )
    flowables.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#d5d5d5")))
    flowables.append(Spacer(1, 10))
    flowables.append(
        Paragraph(
            "Educator reflections compiled by Precedent. Each entry carries the educator's "
            "framework tags and references. Please treat this document in line with your "
            "service's privacy and consent policies.",
            styles["entry_meta"],
        )
    )
    flowables.append(PageBreak())

    # Entries
    for i, r in enumerate(rows):
        flowables.extend(_entry_flowables(r, styles))
        if i < len(rows) - 1:
            flowables.append(Spacer(1, 10))
            flowables.append(HRFlowable(width="40%", thickness=0.5, color=colors.HexColor("#d5d5d5")))
            flowables.append(PageBreak())

    label = f"Precedent portfolio · {child}"
    doc.build(
        flowables,
        onFirstPage=lambda c, d: _footer(c, d, label),
        onLaterPages=lambda c, d: _footer(c, d, label),
    )
    return buffer.getvalue()
