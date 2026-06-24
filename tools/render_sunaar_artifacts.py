import json
import math
import sqlite3
import textwrap
from datetime import datetime
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A2, A3, landscape
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "pdf"
QA_JSON = OUT / "sunaar-bot-500-sample-qa-current.json"
QA_PDF = OUT / "sunaar-bot-500-sample-qa-current-one-page.pdf"
FLOW_PDF = OUT / "sunaar-bot-full-brain-workflow-current.pdf"
FLOW_MMD = OUT / "sunaar-bot-full-brain-workflow-current.mmd"
DB_PATH = ROOT / "data" / "sunaar-bot.sqlite"


def read_json():
    with QA_JSON.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def read_db_metrics():
    metrics = {"active_public_chunks": "n/a", "gold_sanity": "n/a"}
    if not DB_PATH.exists():
        return metrics
    try:
        conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
        cur = conn.cursor()
        cur.execute("select count(*) from document_chunks where access_level = 'public' and is_active = 1")
        metrics["active_public_chunks"] = str(cur.fetchone()[0])
        cur.execute("select value from bot_settings where key = 'live_gold_rate_sanity'")
        row = cur.fetchone()
        if row:
            metrics["gold_sanity"] = row[0]
        conn.close()
    except Exception:
        return metrics
    return metrics


def clean(text):
    text = str(text).replace("\n", " ").replace("\r", " ")
    text = " ".join(text.split())
    return text.encode("latin-1", "replace").decode("latin-1")


def fit(text, max_chars):
    value = clean(text)
    return value if len(value) <= max_chars else value[: max_chars - 1] + "."


def draw_wrapped(c, text, x, y, width, font="Helvetica", size=8, leading=10, max_lines=4):
    chars = max(10, int(width / (size * 0.48)))
    lines = textwrap.wrap(clean(text), width=chars)[:max_lines]
    c.setFont(font, size)
    for idx, line in enumerate(lines):
        c.drawString(x, y - idx * leading, line)
    return y - len(lines) * leading


def render_qa_pdf(data, db_metrics):
    rows = data["scan"]
    header = data["header"]
    width, height = landscape(A2)
    c = canvas.Canvas(str(QA_PDF), pagesize=(width, height))
    c.setTitle("Sunaar Bot 500 Sample Q/A - Compact")

    margin = 14 * mm
    title_y = height - margin
    c.setFont("Helvetica-Bold", 15)
    c.drawString(margin, title_y, "Sunaar Bot - 500 Sample Q/A Compact Audit")
    c.setFont("Helvetica", 7)
    forbidden = header.get("forbidden_counters", {})
    metrics = (
        f"Generated: {header.get('generated_at')} | Total: {header.get('total')} | "
        f"Confidence min/median/max: {header.get('confidence_min')}/{header.get('confidence_median')}/{header.get('confidence_max')} | "
        f"Conf >= .99: {header.get('confidence_ge_099_count')} | Deflection: {header.get('deflection_rate')} | "
        f"Language fails: {header.get('language_match_fail')} | Raw leak: {forbidden.get('raw_qa_leak')} | "
        f"Internal jargon: {forbidden.get('internal_jargon')}"
    )
    planned_metrics = (
        f"Not-sold metal leaks: {forbidden.get('not_sold_metal_leak')} | "
        f"Branch overbroad leaks: {forbidden.get('branch_overbroad_leak')} | "
        f"Public chunks: {db_metrics['active_public_chunks']}"
    )
    c.drawString(margin, title_y - 12, clean(metrics))
    c.drawString(margin, title_y - 23, clean(planned_metrics))
    c.drawString(margin, title_y - 34, "Readable source of truth: output/pdf/sunaar-bot-500-sample-qa-current.json")

    columns = 4
    gutter = 8
    body_top = title_y - 49
    body_bottom = margin + 12
    col_w = (width - 2 * margin - gutter * (columns - 1)) / columns
    rows_per_col = math.ceil(len(rows) / columns)
    row_h = (body_top - body_bottom) / rows_per_col

    c.setStrokeColor(colors.HexColor("#666666"))
    c.setFillColor(colors.black)
    for col in range(columns):
        x = margin + col * (col_w + gutter)
        y = body_top
        c.setLineWidth(0.3)
        c.line(x, body_bottom, x, body_top + 2)
        c.setFont("Helvetica-Bold", 4.8)
        c.drawString(x + 2, y + 4, f"Rows {col * rows_per_col + 1}-{min((col + 1) * rows_per_col, len(rows))}")
        for row in rows[col * rows_per_col : min((col + 1) * rows_per_col, len(rows))]:
            y -= row_h
            c.setFont("Helvetica-Bold", 3.6)
            c.drawString(x + 2, y + row_h - 4, f"{row['no']}. {fit(row['question'], 58)}")
            c.setFont("Helvetica", 3.2)
            c.drawString(x + 2, y + row_h - 8, fit(row["answer"], 145))
            c.setFont("Helvetica-Oblique", 2.9)
            c.drawString(x + 2, y + 1.5, f"conf {row['confidence']} src {fit(', '.join(row.get('sources', [])), 70)}")

    c.setFont("Helvetica", 6)
    c.drawRightString(width - margin, margin - 2, "Compact PDF is intentionally dense; use JSON for readable audit.")
    c.save()


def box(c, x, y, w, h, title, body="", fill=colors.white):
    c.setLineWidth(0.8)
    c.setStrokeColor(colors.HexColor("#222222"))
    c.setFillColor(fill)
    c.roundRect(x, y, w, h, 3, stroke=1, fill=1)
    c.setFillColor(colors.black)
    c.setFont("Helvetica-Bold", 8)
    c.drawCentredString(x + w / 2, y + h - 12, clean(title))
    if body:
        draw_wrapped(c, body, x + 5, y + h - 25, w - 10, size=6.4, leading=7.4, max_lines=5)


def arrow(c, x1, y1, x2, y2):
    c.setStrokeColor(colors.HexColor("#333333"))
    c.setLineWidth(0.7)
    c.line(x1, y1, x2, y2)
    angle = math.atan2(y2 - y1, x2 - x1)
    size = 4
    left = angle + math.pi * 0.82
    right = angle - math.pi * 0.82
    c.line(x2, y2, x2 + size * math.cos(left), y2 + size * math.sin(left))
    c.line(x2, y2, x2 + size * math.cos(right), y2 + size * math.sin(right))


def render_flow_pdf(data, db_metrics):
    header = data["header"]
    width, height = landscape(A3)
    c = canvas.Canvas(str(FLOW_PDF), pagesize=(width, height))
    c.setTitle("Sunaar Bot Full Brain Workflow")
    margin = 12 * mm
    c.setFont("Helvetica-Bold", 16)
    c.drawString(margin, height - margin, "Sunaar Bot - Full Brain Workflow")
    c.setFont("Helvetica", 7.5)
    forbidden = header.get("forbidden_counters", {})
    c.drawString(
        margin,
        height - margin - 12,
        clean(
            f"Template brain first | RAG fallback second | BGE-M3 retrieval only | Active public chunks: {db_metrics['active_public_chunks']}"
        ),
    )
    c.drawString(
        margin,
        height - margin - 22,
        clean(
            f"500-QA health: deflection {header.get('deflection_rate')}, language fails {header.get('language_match_fail')}, raw leaks {forbidden.get('raw_qa_leak')}, 24kt leaks {forbidden.get('formula_24kt_leak')}, phone refusals {forbidden.get('phone_refusal')}, metal leaks {forbidden.get('not_sold_metal_leak')}, branch leaks {forbidden.get('branch_overbroad_leak')}"
        ),
    )
    c.drawString(
        margin,
        height - margin - 32,
        clean(
            f"Planned scan counters: not-sold metal leaks {forbidden.get('not_sold_metal_leak')}, branch overbroad leaks {forbidden.get('branch_overbroad_leak')}"
        ),
    )

    top = height - margin - 68
    bw, bh = 105, 42
    y_gap = 24
    x0 = margin
    x1 = x0 + 140
    x2 = x1 + 145
    x3 = x2 + 145
    x4 = x3 + 145
    x5 = x4 + 145

    neutral = colors.HexColor("#F8F8F8")
    direct = colors.HexColor("#F3F3F3")
    rag = colors.HexColor("#EEEEEE")

    box(c, x0, top, bw, bh, "User Query", "Public widget message")
    box(c, x1, top, bw, bh, "Cleanup + Entities", "Language, pincode, city, grams, purity, metal, item")
    box(c, x2, top, bw, bh, "Intent Router", "Greeting, showroom, price, making, policy, security, RAG fallback", neutral)
    arrow(c, x0 + bw, top + bh / 2, x1, top + bh / 2)
    arrow(c, x1 + bw, top + bh / 2, x2, top + bh / 2)

    direct_y = top - bh - y_gap
    box(c, x3, direct_y + 68, bw, bh, "Direct Templates", "Capability/about/contact/GST/making/HUID/exchange", direct)
    box(c, x3, direct_y + 10, bw, bh, "Showroom Route", "Branch scoped; correction follow-up; Panchkula = NAC Manimajra", direct)
    box(c, x3, direct_y - 48, bw, bh, "Visit / Lead Route", "Ask preferred branch, date/time, name, phone", direct)
    box(c, x4, direct_y + 68, bw, bh, "Not-Sold Metal Route", "Silver/chandi, platinum, white gold = not offered", direct)
    box(c, x4, direct_y + 10, bw, bh, "Collection Route", "Daily wear = Daily Bling; bridal, gents, collections", direct)
    arrow(c, x2 + bw, top + bh / 2, x3, direct_y + 68 + bh / 2)
    arrow(c, x2 + bw, top + bh / 2, x3, direct_y + 10 + bh / 2)
    arrow(c, x2 + bw, top + bh / 2, x3, direct_y - 48 + bh / 2)
    arrow(c, x2 + bw, top + bh / 2, x4, direct_y + 68 + bh / 2)
    arrow(c, x2 + bw, top + bh / 2, x4, direct_y + 10 + bh / 2)

    gold_y = direct_y - 118
    box(c, x1, gold_y, bw, bh, "Live Gold Route", "Fetch Sunaar 22kt rate; freshness + value sanity guard", direct)
    box(c, x2, gold_y, bw, bh, "Calculator", "grams x rate / 10; 18/14kt adjustment only; 24kt manual CTA", direct)
    box(c, x3, gold_y, bw, bh, "0% Making Rule", "Gold making charges are 0% for all customers", direct)
    arrow(c, x2 + bw / 2, top, x1 + bw / 2, gold_y + bh)
    arrow(c, x1 + bw, gold_y + bh / 2, x2, gold_y + bh / 2)
    arrow(c, x2 + bw, gold_y + bh / 2, x3, gold_y + bh / 2)

    rag_y = gold_y - 92
    box(c, x0, rag_y, bw, bh, "RAG Fallback", "Only when template brain cannot answer", rag)
    box(c, x1, rag_y, bw, bh, "BGE-M3 Embedding", "Local transformer vector; no LLM/API generation", rag)
    box(c, x2, rag_y, bw, bh, "Vector DB + SQLite", "Public active chunks, keyword/topic candidates", rag)
    box(c, x3, rag_y, bw, bh, "Rerank + Gate", "Topic penalty, confidence floor, low-confidence CTA", rag)
    arrow(c, x2 + bw / 2, top, x0 + bw / 2, rag_y + bh)
    arrow(c, x0 + bw, rag_y + bh / 2, x1, rag_y + bh / 2)
    arrow(c, x1 + bw, rag_y + bh / 2, x2, rag_y + bh / 2)
    arrow(c, x2 + bw, rag_y + bh / 2, x3, rag_y + bh / 2)

    final_y = rag_y - 95
    box(c, x2, final_y, bw, bh, "Language Formatter", "English stays English; Hinglish stays Hinglish", neutral)
    box(c, x3, final_y, bw, bh, "Customer Answer", "Clear first, caveat second, CTA last; citations/chips", neutral)
    box(c, x4, final_y, bw, bh, "Logs + Eval Loop", "Chat history, 500-QA scan, golden eval, owner data updates", neutral)
    for sx, sy in [(x3, direct_y + 68), (x3, direct_y + 10), (x3, direct_y - 48), (x4, direct_y + 68), (x4, direct_y + 10), (x3, gold_y), (x3, rag_y)]:
        arrow(c, sx + bw / 2, sy, x2 + bw / 2, final_y + bh)
    arrow(c, x2 + bw, final_y + bh / 2, x3, final_y + bh / 2)
    arrow(c, x3 + bw, final_y + bh / 2, x4, final_y + bh / 2)

    c.setFont("Helvetica", 6.5)
    c.drawRightString(width - margin, margin - 3, f"Generated {datetime.now().strftime('%Y-%m-%d %H:%M')} | Mermaid source: output/pdf/sunaar-bot-full-brain-workflow-current.mmd")
    c.save()


def write_mermaid():
    FLOW_MMD.write_text(
        """flowchart TB
  A["User query in public widget"] --> B["Cleanup, language detection, entity extraction"]
  B --> C["Template Brain: IntentRouter"]
  C --> D["Direct templates: greeting, identity, capability, about, contact, GST, making, HUID, exchange"]
  C --> E["Showroom route: branch scoped, correction follow-up, Panchkula = NAC Manimajra"]
  C --> S["Not-sold metal route: silver/chandi, platinum, white gold"]
  C --> F["Live gold route: 22kt rate, freshness guard, value-sanity guard"]
  F --> G["Calculator: grams x rate / 10, 18/14kt only, 24kt manual CTA, 0% making rule"]
  C --> H["Visit/lead route: preferred showroom, date/time, name, phone"]
  C --> R["Collection route: Daily Bling, bridal, gents, collections"]
  C --> I["RAG fallback"]
  I --> J["Local BGE-M3 embedding"]
  J --> K["Vector DB active public chunks"]
  I --> L["SQLite keyword/topic candidates"]
  K --> M["Merge, rerank, wrong-topic penalty"]
  L --> M
  M --> N["Confidence gate"]
  N --> O["Low confidence: safe WhatsApp/call CTA"]
  N --> P["Verified deterministic answer formatter"]
  D --> Q["Language mirror formatter"]
  E --> Q
  S --> Q
  G --> Q
  H --> Q
  R --> Q
  O --> Q
  P --> Q
  Q --> R["Customer answer: clear first, caveat second, CTA last, citations/chips"]
  R --> S["Logs, 500-QA scan, golden eval feedback"]
  S --> T["Owner/admin updates verified data"]
  T --> U["SQLite chunk update + vector re-embed"]
  U --> K
""",
        encoding="utf-8",
    )


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    data = read_json()
    db_metrics = read_db_metrics()
    write_mermaid()
    render_qa_pdf(data, db_metrics)
    render_flow_pdf(data, db_metrics)
    print(f"Wrote {QA_PDF}")
    print(f"Wrote {FLOW_PDF}")
    print(f"Wrote {FLOW_MMD}")


if __name__ == "__main__":
    main()
