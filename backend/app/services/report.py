"""Monthly doctor report as a PDF (ReportLab), with trend charts per signal."""

import io
from datetime import datetime, timedelta, timezone

from reportlab.graphics.charts.lineplots import LinePlot
from reportlab.graphics.shapes import Drawing, Line, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

IST = timezone(timedelta(hours=5, minutes=30))
SIGNALS = [("routine", "Routine (reminders)"), ("voice", "Voice (reply timing)"),
           ("movement", "Movement (walking)"), ("night", "Night activity")]
THRESHOLD = 2.0


def month_bounds(month):
    """'2026-11' -> (start_ts, end_ts) in IST."""
    year, mon = [int(x) for x in month.split("-")]
    start = datetime(year, mon, 1, tzinfo=IST)
    end = datetime(year + (mon == 12), 1 if mon == 12 else mon + 1, 1, tzinfo=IST)
    return int(start.timestamp()), int(end.timestamp())


def _day(ts):
    return datetime.fromtimestamp(ts, IST).strftime("%d %b %Y")


def _chart(results, key, title):
    d = Drawing(85 * mm, 52 * mm)
    pts = [(r["week_index"], r["signals"][key]) for r in results
           if r.get("signals") and r["signals"].get(key) is not None]
    d.add(String(2, 52 * mm - 10, title, fontSize=9, fontName="Helvetica-Bold"))
    if len(pts) < 2:
        d.add(String(10, 70, "Not enough weeks yet", fontSize=8))
        return d
    lp = LinePlot()
    lp.x, lp.y, lp.width, lp.height = 28, 30, 85 * mm - 36, 52 * mm - 48
    lp.data = [pts]
    lp.lines[0].strokeColor = colors.HexColor("#1f5f8b")
    lp.lines[0].strokeWidth = 1.5
    ys = [p[1] for p in pts]
    lp.yValueAxis.valueMin = min(-2.0, min(ys) - 0.5)
    lp.yValueAxis.valueMax = max(4.0, max(ys) + 0.5)
    lp.xValueAxis.valueMin = pts[0][0]
    lp.xValueAxis.valueMax = pts[-1][0]
    lp.xValueAxis.labels.fontSize = 7
    lp.yValueAxis.labels.fontSize = 7
    d.add(lp)
    y_span = lp.yValueAxis.valueMax - lp.yValueAxis.valueMin
    for level, colour in ((0.0, colors.HexColor("#9aa5ad")), (THRESHOLD, colors.HexColor("#c0392b"))):
        y = lp.y + lp.height * (level - lp.yValueAxis.valueMin) / y_span
        d.add(Line(lp.x, y, lp.x + lp.width, y, strokeColor=colour, strokeDashArray=[3, 2], strokeWidth=0.8))
    d.add(String(lp.x, 4, "week   (grey = their usual, red = clear change)", fontSize=6.5, fillColor=colors.grey))
    return d


def build_report(elder, results, alerts, month):
    start, end = month_bounds(month)
    upto = [r for r in results if r["week_start"] < end and r.get("status") == "scored"]
    in_month = [r for r in upto if r["week_start"] >= start]
    month_alerts = [a for a in alerts if start <= a["time"] < end]

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm,
                            topMargin=14 * mm, bottomMargin=14 * mm,
                            title="Smriti monthly report", author="Smriti")
    ss = getSampleStyleSheet()
    small = ss["BodyText"].clone("small", fontSize=8.5, leading=11, textColor=colors.HexColor("#444444"))
    story = [
        Paragraph("Smriti monthly report — %s" % datetime(int(month[:4]), int(month[5:]), 1).strftime("%B %Y"), ss["Title"]),
        Paragraph("<b>%s</b>%s &nbsp;·&nbsp; generated %s" % (
            elder["name"], (", age %d" % elder["age"]) if elder.get("age") else "",
            datetime.now(IST).strftime("%d %b %Y")), ss["BodyText"]),
        Spacer(1, 4),
        Paragraph("Smriti does not diagnose. Scores show change from this person's own first month "
                  "(0 = their usual; 2 or more = a clear change). A flag means change lasted 2+ weeks in a row. "
                  "Scores come from passive signals only and should be read alongside clinical assessment.", small),
        Spacer(1, 8),
    ]

    flagged = [r for r in in_month if r.get("flagged")]
    changed = [r for r in in_month if r.get("changed")]
    summary_rows = [
        ["Weeks scored this month", str(len(in_month))],
        ["Weeks with change", str(len(changed))],
        ["Weeks flagged (2+ weeks of change)", str(len(flagged))],
        ["Falls / SOS this month", "%d / %d" % (sum(a["kind"] == "fall" for a in month_alerts),
                                                sum(a["kind"] == "sos" for a in month_alerts))],
        ["Scoring method", ", ".join(sorted({r.get("method") or "-" for r in in_month})) or "-"],
    ]
    t = Table(summary_rows, colWidths=[80 * mm, 90 * mm])
    t.setStyle(TableStyle([("FONTSIZE", (0, 0), (-1, -1), 9),
                           ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#cccccc")),
                           ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f3f5f7"))]))
    story += [t, Spacer(1, 10), Paragraph("Trends (all scored weeks up to the end of this month)", ss["Heading3"])]

    charts = [_chart(upto, key, title) for key, title in SIGNALS]
    grid = Table([[charts[0], charts[1]], [charts[2], charts[3]]], colWidths=[88 * mm, 88 * mm])
    story += [grid, Spacer(1, 8), Paragraph("Weeks this month", ss["Heading3"])]

    rows = [["Week from", "Routine", "Voice", "Movement", "Night", "Flag", "Main reasons"]]
    for r in in_month:
        s = r.get("signals") or {}
        fmt = lambda v: "-" if v is None else "%.1f" % v  # noqa: E731
        rows.append([_day(r["week_start"]), fmt(s.get("routine")), fmt(s.get("voice")),
                     fmt(s.get("movement")), fmt(s.get("night")),
                     "YES" if r.get("flagged") else ("change" if r.get("changed") else ""),
                     Paragraph("; ".join(x["text"] for x in r.get("reasons", [])) or "-", small)])
    if len(rows) == 1:
        rows.append(["No scored weeks in this month", "", "", "", "", "", ""])
    wt = Table(rows, colWidths=[24 * mm, 16 * mm, 14 * mm, 19 * mm, 14 * mm, 14 * mm, 77 * mm], repeatRows=1)
    wt.setStyle(TableStyle([("FONTSIZE", (0, 0), (-1, -1), 8),
                            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e8edf1")),
                            ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#cccccc")),
                            ("VALIGN", (0, 0), (-1, -1), "TOP")]))
    story.append(wt)

    if month_alerts:
        story += [Spacer(1, 8), Paragraph("Alerts this month", ss["Heading3"])]
        arows = [["When", "Type", "Status"]] + [
            [datetime.fromtimestamp(a["time"], IST).strftime("%d %b %H:%M"), a["text"], a["status"]]
            for a in sorted(month_alerts, key=lambda a: a["time"])]
        at = Table(arows, colWidths=[35 * mm, 100 * mm, 35 * mm])
        at.setStyle(TableStyle([("FONTSIZE", (0, 0), (-1, -1), 8),
                                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e8edf1")),
                                ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#cccccc"))]))
        story.append(at)

    doc.build(story)
    return buf.getvalue()
