#!/usr/bin/env python3
"""
Generate the sample files for Research Dossiers (Nov 2026).

These files back the sample dossiers shown ONLY to master admin and demo
accounts (src/lib/org-dossiers-sample.js). Every file is stamped as sample
content: all figures are illustrative, generated from a fixed seed, and are
not investment research, real company data or real backtest results.

    python3 scripts/generate-dossier-samples.py

Writes to public/samples/dossiers/. Deterministic: the same files every run.
Needs reportlab, openpyxl, python-pptx and matplotlib.
"""
import csv
import json
import math
import os
import random

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from openpyxl import Workbook  # noqa: E402
from openpyxl.styles import Font, PatternFill  # noqa: E402
from pptx import Presentation  # noqa: E402
from pptx.dml.color import RGBColor  # noqa: E402
from pptx.util import Inches, Pt  # noqa: E402
from reportlab.lib import colors  # noqa: E402
from reportlab.lib.pagesizes import landscape, letter  # noqa: E402
from reportlab.lib.styles import getSampleStyleSheet  # noqa: E402
from reportlab.lib.units import inch  # noqa: E402
from reportlab.platypus import (  # noqa: E402
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "samples", "dossiers")
os.makedirs(OUT, exist_ok=True)
TMP = os.path.join(OUT, ".tmp")
os.makedirs(TMP, exist_ok=True)

STAMP = (
    "SAMPLE CONTENT. Illustrative figures generated for a product demonstration. "
    "Not investment research, not real company data, not a real backtest."
)
EMERALD = colors.HexColor("#047857")
INK = colors.HexColor("#11201c")
MUTED = colors.HexColor("#51625e")
styles = getSampleStyleSheet()
H1 = styles["Title"]
H1.textColor = INK
H2 = styles["Heading2"]
H2.textColor = EMERALD
BODY = styles["BodyText"]
BODY.leading = 15
SMALL = styles["Italic"]
SMALL.textColor = MUTED
SMALL.fontSize = 8


def wave(i, a=0.61, b=0.17, s=1.0):
    """Deterministic wobble (no randomness)."""
    return (math.sin(i * a) * 0.006 + math.sin(i * b) * 0.009) * s


def series(n, drift, vol=1.0, start=100.0, phase=0):
    """Deterministic path: compound drift times a seeded Brownian bridge, so the
    path wanders but always ends at start * (1 + drift) ** n (the trend the
    sample tables describe). Same output every run."""
    rng = random.Random(1000 + phase * 7919 + int(drift * 1e6))
    walk, w = [], 0.0
    for _ in range(n):
        w += rng.gauss(0, 0.008 * vol)
        walk.append(w)
    end = walk[-1]
    return [
        round(start * (1 + drift) ** (i + 1) * math.exp(walk[i] - end * (i + 1) / n), 2)
        for i in range(n)
    ]


def stamp(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica-Oblique", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(0.6 * inch, 0.4 * inch, "Sample content. Illustrative figures, not real data or research.")
    canvas.drawRightString(doc.pagesize[0] - 0.6 * inch, 0.4 * inch, "Ezana Research Dossier")
    canvas.restoreState()


def tbl(rows, widths=None):
    t = Table(rows, colWidths=widths, hAlign="LEFT")
    t.setStyle(
        TableStyle(
            [
                ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 9),
                ("FONT", (0, 1), (-1, -1), "Helvetica", 9),
                ("TEXTCOLOR", (0, 0), (-1, 0), EMERALD),
                ("LINEBELOW", (0, 0), (-1, 0), 0.6, EMERALD),
                ("LINEBELOW", (0, 1), (-1, -1), 0.25, colors.HexColor("#c9d4d1")),
                ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    return t


def chart_png(name, lines, title, ylabel="Index (start = 100)"):
    path = os.path.join(TMP, name)
    fig, ax = plt.subplots(figsize=(7.2, 3.2), dpi=150)
    palette = ["#047857", "#6b7f7a", "#c08a2b"]
    for k, (label, ys) in enumerate(lines):
        ax.plot(ys, label=label, color=palette[k % 3], linewidth=1.6)
    ax.set_title(title, fontsize=10, color="#11201c", loc="left")
    ax.set_ylabel(ylabel, fontsize=8)
    ax.tick_params(labelsize=7)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    ax.legend(fontsize=7, frameon=False)
    ax.text(0.99, 0.02, "Sample, illustrative", transform=ax.transAxes, ha="right", fontsize=7, color="#8a9a96")
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)
    return path


def pdf(filename, title, subtitle, blocks, deck=False):
    size = landscape(letter) if deck else letter
    doc = SimpleDocTemplate(
        os.path.join(OUT, filename),
        pagesize=size,
        leftMargin=0.7 * inch,
        rightMargin=0.7 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.7 * inch,
        title=f"{title} (sample)",
        author="Ezana sample content",
    )
    flow = [Paragraph(title, H1), Paragraph(subtitle, SMALL), Paragraph(STAMP, SMALL), Spacer(1, 12)]
    for b in blocks:
        kind = b[0]
        if kind == "h":
            flow.append(Paragraph(b[1], H2))
        elif kind == "p":
            flow.append(Paragraph(b[1], BODY))
            flow.append(Spacer(1, 6))
        elif kind == "ul":
            for item in b[1]:
                flow.append(Paragraph(f"&bull; {item}", BODY))
            flow.append(Spacer(1, 6))
        elif kind == "t":
            flow.append(tbl(b[1], b[2] if len(b) > 2 else None))
            flow.append(Spacer(1, 10))
        elif kind == "img":
            flow.append(Image(b[1], width=(9 if deck else 6.8) * inch, height=(4 if deck else 3.0) * inch))
            flow.append(Spacer(1, 8))
        elif kind == "break":
            flow.append(PageBreak())
    doc.build(flow, onFirstPage=stamp, onLaterPages=stamp)


def write_csv(filename, header, rows):
    with open(os.path.join(OUT, filename), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow([f"# {STAMP}"])
        w.writerow(header)
        w.writerows(rows)


def xlsx(filename, sheets):
    wb = Workbook()
    wb.remove(wb.active)
    for name, header, rows in sheets:
        ws = wb.create_sheet(name[:31])
        ws.append([STAMP])
        ws["A1"].font = Font(italic=True, color="51625E", size=9)
        ws.append(header)
        for c in ws[2]:
            c.font = Font(bold=True, color="FFFFFF")
            c.fill = PatternFill("solid", fgColor="047857")
        for r in rows:
            ws.append(r)
        for col in ws.columns:
            ws.column_dimensions[col[1].column_letter].width = 18
    wb.save(os.path.join(OUT, filename))


def pptx(filename, title, slides):
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    blank = prs.slide_layouts[6]

    def text(slide, x, y, w, h, s, size, bold=False, color=(17, 32, 28)):
        tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)).text_frame
        tb.word_wrap = True
        p = tb.paragraphs[0]
        p.text = s
        p.font.size, p.font.bold = Pt(size), bold
        p.font.color.rgb = RGBColor(*color)
        return tb

    for i, (head, bullets) in enumerate([(title, ["Sample pitch deck"])] + slides):
        s = prs.slides.add_slide(blank)
        text(s, 0.7, 0.5 if i else 2.4, 12, 1, head, 34 if i == 0 else 26, True)
        if i:
            tf = text(s, 0.7, 1.5, 11.8, 5, bullets[0], 18)
            for b in bullets[1:]:
                p = tf.add_paragraph()
                p.text, p.font.size = b, Pt(18)
        text(s, 0.7, 6.8, 12, 0.4, STAMP, 10, color=(81, 98, 94))
    prs.save(os.path.join(OUT, filename))


def notebook(filename, title, cells):
    nb = {
        "cells": [{"cell_type": "markdown", "metadata": {}, "source": [f"# {title}\n", f"\n_{STAMP}_\n"]}]
        + [
            {"cell_type": c[0], "metadata": {}, "source": [c[1]], **({"outputs": [], "execution_count": None} if c[0] == "code" else {})}
            for c in cells
        ],
        "metadata": {"kernelspec": {"name": "python3", "display_name": "Python 3"}},
        "nbformat": 4,
        "nbformat_minor": 5,
    }
    with open(os.path.join(OUT, filename), "w") as f:
        json.dump(nb, f, indent=1)


# ── Equity pitch packages (organization) ───────────────────────────────────


def pitch_package(slug, ticker, company, sector, price, target, wacc, g, risks, drivers, files):
    """Deck, DCF workbook, comps, sensitivity, thesis memo and risk review."""
    years = [2026, 2027, 2028, 2029, 2030]
    rev0 = 100.0 + (sum(map(ord, ticker)) % 60)
    revs = [round(rev0 * (1.12 + 0.01 * (k % 2)) ** (k + 1), 1) for k in range(5)]
    margins = [round(0.24 + 0.01 * k, 3) for k in range(5)]
    fcf = [round(r * m * 0.78, 1) for r, m in zip(revs, margins)]
    if "deck_pdf" in files:
        curve = chart_png(f"{slug}-deck.png", [(ticker, series(160, 0.0011, phase=3)), ("Sector index", series(160, 0.0006, 0.7))], f"{ticker} vs sector, indexed (sample)")
        pdf(
            files["deck_pdf"],
            f"{company} ({ticker}): Investment Pitch",
            f"{sector} Desk · Pitch deck · Sample",
            [
                ("h", "Recommendation"),
                ("p", f"Long {ticker}. Illustrative price target {target:.0f} versus a reference price of {price:.0f} in this sample, an implied upside of {(target / price - 1) * 100:.0f} percent over twelve months."),
                ("h", "Why now"),
                ("ul", drivers),
                ("img", curve),
                ("break",),
                ("h", "Valuation summary"),
                ("t", [["Method", "Value per share", "Weight"], ["DCF (base)", f"{target * 1.02:.0f}", "50%"], ["Trading comparables", f"{target * 0.97:.0f}", "35%"], ["Precedent transactions", f"{target * 0.99:.0f}", "15%"], ["Blended target", f"{target:.0f}", "100%"]]),
                ("h", "Key risks"),
                ("ul", risks),
            ],
            deck=True,
        )
    if "deck_pptx" in files:
        pptx(
            files["deck_pptx"],
            f"{company} ({ticker})",
            [
                ("Recommendation", [f"Long {ticker}, illustrative target {target:.0f} (sample)", "Twelve-month horizon", "Position size proposal: 3 percent of fund"]),
                ("Investment thesis", drivers),
                ("Valuation", [f"DCF base case {target * 1.02:.0f}", f"Comparables {target * 0.97:.0f}", f"WACC {wacc:.1%}, terminal growth {g:.1%}"]),
                ("Risks and mitigants", risks),
                ("Ask of the committee", ["Approve an initial position", "Review again after the next earnings release"]),
            ],
        )
    if "dcf_xlsx" in files:
        rows = [["Revenue"] + revs, ["EBIT margin"] + margins, ["Free cash flow"] + fcf]
        disc = [round(f / (1 + wacc) ** (k + 1), 1) for k, f in enumerate(fcf)]
        tv = round(fcf[-1] * (1 + g) / (wacc - g), 1)
        xlsx(
            files["dcf_xlsx"],
            [
                ("DCF", ["Line item"] + [str(y) for y in years], rows + [["Discounted FCF"] + disc]),
                ("Assumptions", ["Assumption", "Value"], [["WACC", wacc], ["Terminal growth", g], ["Terminal value", tv], ["Shares (illustrative)", 1000], ["Implied value per share", target]]),
            ],
        )
    if "comps_csv" in files:
        peers = files.get("peers", ["PEER A", "PEER B", "PEER C", "PEER D"])
        write_csv(
            files["comps_csv"],
            ["Company", "EV/Sales NTM", "EV/EBITDA NTM", "P/E NTM", "Revenue growth"],
            [[p, round(4 + k * 0.8, 1), round(14 + k * 1.7, 1), round(22 + k * 2.1, 1), f"{8 + k * 3}%"] for k, p in enumerate([ticker] + peers)],
        )
    if "sens_csv" in files:
        gs = [g - 0.01, g - 0.005, g, g + 0.005, g + 0.01]
        ws = [wacc - 0.01, wacc - 0.005, wacc, wacc + 0.005, wacc + 0.01]
        write_csv(
            files["sens_csv"],
            ["WACC \\ Terminal growth"] + [f"{x:.1%}" for x in gs],
            [[f"{w:.1%}"] + [round(target * (wacc - g) / (w - x) * (1 + (x - g)), 0) for x in gs] for w in ws],
        )
    if "memo_pdf" in files:
        pdf(
            files["memo_pdf"],
            f"{ticker} Investment Thesis",
            f"{sector} Desk · Memorandum · Sample",
            [
                ("h", "Summary"),
                ("p", f"This sample memorandum shows how an analyst would lay out a thesis on {company}. The drivers, valuation and risks below are illustrative and exist to demonstrate the dossier format."),
                ("h", "Thesis drivers"),
                ("ul", drivers),
                ("h", "Five-year projection (illustrative)"),
                ("t", [["", *map(str, years)], ["Revenue", *map(str, revs)], ["Free cash flow", *map(str, fcf)]]),
                ("h", "What would change our mind"),
                ("ul", risks[:2]),
            ],
        )
    if "risk_pdf" in files:
        pdf(
            files["risk_pdf"],
            f"{ticker} Risk Assessment",
            f"{sector} Desk · Risk review · Sample",
            [
                ("h", "Risk register"),
                ("t", [["Risk", "Likelihood", "Impact", "Mitigant"]] + [[r, ["Low", "Medium", "High"][k % 3], ["Medium", "High", "Medium"][k % 3], "Position sizing and stop review"] for k, r in enumerate(risks)], [2.6 * inch, 1 * inch, 1 * inch, 2.4 * inch]),
                ("h", "Downside case"),
                ("p", f"In the illustrative bear case the shares trade to {price * 0.78:.0f}, a {22} percent drawdown from the reference price used in this sample."),
            ],
        )


pitch_package(
    "nvda", "NVDA", "NVIDIA Corporation", "Technology", 180, 228, 0.095, 0.03,
    ["Data center spending slows after the current build cycle", "Export restrictions widen to more regions", "Custom accelerators take share at large cloud buyers"],
    ["Accelerated computing demand still exceeds supply in this scenario", "Software and networking attach rates rise", "Operating leverage as revenue scales"],
    {"deck_pdf": "nvda-pitch-deck.pdf", "dcf_xlsx": "nvda-dcf-model.xlsx", "comps_csv": "nvda-trading-comps.csv", "sens_csv": "nvda-sensitivity.csv", "memo_pdf": "nvda-investment-thesis.pdf", "risk_pdf": "nvda-risk-assessment.pdf", "peers": ["AMD", "AVGO", "INTC", "QCOM"]},
)
pitch_package(
    "avgo", "AVGO", "Broadcom Inc.", "Technology", 320, 375, 0.09, 0.03,
    ["Customer concentration in custom silicon", "Integration risk in infrastructure software", "Leverage after acquisitions"],
    ["Custom accelerator programs with large cloud buyers", "Recurring software revenue base", "Strong free cash flow conversion"],
    {"deck_pdf": "avgo-pitch-deck.pdf", "dcf_xlsx": "avgo-dcf-model.xlsx", "comps_csv": "avgo-trading-comps.csv", "peers": ["NVDA", "MRVL", "QCOM", "TXN"]},
)
pitch_package(
    "lly", "LLY", "Eli Lilly and Company", "Healthcare", 820, 960, 0.08, 0.035,
    ["Pricing pressure on incretin therapies", "Manufacturing capacity delays", "Trial readouts below expectations"],
    ["Obesity and diabetes franchise expands its label", "Capacity additions lift supply", "Pipeline depth beyond the lead franchise"],
    {"deck_pptx": "lly-ic-presentation.pptx", "memo_pdf": "lly-investment-memorandum.pdf", "dcf_xlsx": "lly-dcf-model.xlsx", "risk_pdf": "lly-risk-assessment.pdf", "sens_csv": "lly-sensitivity.csv"},
)

# Banks: sector research
write_csv(
    "banks-rate-sensitivity.csv",
    ["Bank", "NII change +100bp", "NII change -100bp", "Deposit beta", "CET1 ratio"],
    [["JPM", "+3.1%", "-3.6%", "0.42", "15.1%"], ["BAC", "+4.4%", "-5.0%", "0.38", "11.8%"], ["SCHW", "+6.2%", "-7.1%", "0.55", "n/a"], ["GS", "+1.2%", "-1.5%", "0.61", "14.4%"]],
)
write_csv(
    "banks-trading-comps.csv",
    ["Bank", "P/TBV", "P/E NTM", "ROTCE", "Dividend yield"],
    [["JPM", 2.3, 12.4, "19%", "2.2%"], ["BAC", 1.5, 11.1, "14%", "2.4%"], ["SCHW", 3.1, 17.0, "21%", "1.4%"], ["GS", 1.6, 12.9, "13%", "2.1%"]],
)
nii = chart_png("banks-nii.png", [("NII, +100bp path", series(40, 0.003, phase=1)), ("NII, -100bp path", series(40, -0.002, phase=9))], "Net interest income paths, indexed (sample)")
pdf(
    "banks-rate-sensitivity-report.pdf",
    "Large-Cap Banks: Interest Rate Sensitivity",
    "Financials Desk · Sector research · Sample",
    [
        ("h", "Question"),
        ("p", "How much does each bank's net interest income move for a parallel 100 basis point shift, and how much of that is already priced? The figures are illustrative."),
        ("img", nii),
        ("h", "Findings"),
        ("ul", ["Asset-sensitive balance sheets benefit most from higher-for-longer", "Deposit betas explain most of the spread between banks", "Capital buffers leave room for buybacks in every case"]),
    ],
)
pptx("banks-sector-deck.pptx", "Large-Cap Banks: Rate Sensitivity", [("Summary", ["Asset-sensitive banks lead in a higher-rate path", "Deposit beta is the key variable"]), ("Positioning", ["Overweight the most asset-sensitive name", "Neutral on the rest"])])

# Copper: sector thesis with a commodity forecast
cu = series(60, 0.002, 1.4, start=4.1)
write_csv("copper-price-forecast.csv", ["Quarter", "Base case (USD/lb)", "Bull case", "Bear case"], [[f"Q{(k % 4) + 1} {2027 + k // 4}", round(cu[k * 5], 2), round(cu[k * 5] * 1.15, 2), round(cu[k * 5] * 0.85, 2)] for k in range(12)])
cu_png = chart_png("copper-forecast-chart.png", [("Base case", cu), ("Bull case", [round(x * 1.15, 2) for x in cu]), ("Bear case", [round(x * 0.85, 2) for x in cu])], "Copper price scenarios (sample)", "USD per lb")
import shutil  # noqa: E402

shutil.copy(cu_png, os.path.join(OUT, "copper-forecast-chart.png"))
pdf(
    "copper-investment-thesis.pdf",
    "Copper Sector Investment Thesis",
    "Metals & Mining Desk · Sector thesis · Sample",
    [
        ("h", "Thesis"),
        ("p", "Grid and electrification demand meet slow mine supply growth. This sample thesis illustrates how a desk would frame a sector call; prices and volumes are illustrative."),
        ("img", cu_png),
        ("h", "Supply and demand drivers"),
        ("ul", ["Grid investment and electric vehicles add demand", "Declining ore grades at mature mines", "Long permitting timelines for new projects"]),
    ],
)
pdf("copper-pitch-deck.pdf", "Copper: Sector Pitch", "Metals & Mining Desk · Pitch deck · Sample", [("h", "Recommendation"), ("p", "Overweight copper producers with low-cost, long-life assets (illustrative)."), ("img", cu_png)], deck=True)
xlsx("copper-dcf-model.xlsx", [("Producer NAV", ["Asset", "Reserve life (yrs)", "AISC (USD/lb)", "NAV (illustrative)"], [["Mine A", 28, 1.9, 4200], ["Mine B", 19, 2.3, 2600], ["Mine C", 35, 1.6, 5100]])])
write_csv("copper-trading-comps.csv", ["Producer", "EV/EBITDA NTM", "P/NAV", "Net debt/EBITDA"], [["Producer A", 6.1, 1.05, 0.8], ["Producer B", 7.4, 1.22, 1.3], ["Producer C", 5.6, 0.94, 0.4]])
write_csv("copper-sensitivity.csv", ["Copper price (USD/lb)", "Producer A EBITDA change", "Producer B", "Producer C"], [[p, f"{round((p - 4.2) * 23)}%", f"{round((p - 4.2) * 29)}%", f"{round((p - 4.2) * 18)}%"] for p in (3.6, 3.9, 4.2, 4.5, 4.8)])
pdf("copper-risk-assessment.pdf", "Copper Risk Assessment", "Metals & Mining Desk · Risk review · Sample", [("h", "Risks"), ("ul", ["Demand slowdown in construction", "Faster-than-expected new supply", "Jurisdiction and permitting risk"])])

# Portfolio review
pdf(
    "rebalancing-recommendation.pdf",
    "Quarterly Portfolio Rebalancing Recommendation",
    "Executive Committee · Portfolio review · Sample",
    [
        ("h", "Proposed changes"),
        ("t", [["Sleeve", "Current weight", "Proposed", "Change"], ["Technology", "31%", "28%", "-3%"], ["Financials", "24%", "25%", "+1%"], ["Healthcare", "22%", "24%", "+2%"], ["Industrials", "18%", "18%", "0%"], ["Cash", "5%", "5%", "0%"]]),
        ("p", "Weights are illustrative and do not describe any real fund."),
    ],
)
write_csv("rebalancing-trade-list.csv", ["Ticker", "Action", "Weight change"], [["NVDA", "Trim", "-2.0%"], ["MSFT", "Trim", "-1.0%"], ["LLY", "Add", "+2.0%"], ["JPM", "Add", "+1.0%"]])

# ── Quant Lab research ─────────────────────────────────────────────────────


def bt_report(filename, title, strat, bench, notes, stats):
    png = chart_png(filename.replace(".pdf", ".png"), [("Strategy", strat), ("Benchmark", bench)], f"{title}, equity curves (sample backtest)")
    pdf(
        filename,
        f"{title}: Backtest Report",
        "Quant Lab · Backtest report · Sample",
        [
            ("p", "In-sample backtest on illustrative data. These numbers demonstrate the report format; they are not results of a real strategy."),
            ("img", png),
            ("h", "Summary statistics (illustrative)"),
            ("t", [["Metric", "Strategy", "Benchmark"]] + stats),
            ("h", "Notes"),
            ("ul", notes),
        ],
    )


s1, b1 = series(252, 0.00045, 1.2, phase=2), series(252, 0.0003, 1.0, phase=11)
pdf("mf-strategy-methodology.pdf", "Multi-Factor Equity Strategy: Methodology", "Quant Lab · Strategy methodology · Sample", [("h", "Factors"), ("ul", ["Value: earnings yield, book-to-price", "Quality: return on equity, accruals", "Momentum: 12-1 month return", "Low volatility: 1-year realized volatility"]), ("h", "Construction"), ("p", "Rank a large-cap universe on each factor, combine z-scores with equal weights, hold the top quintile, rebalance monthly. Illustrative design for demonstration.")])
bt_report("mf-backtest-report.pdf", "Multi-Factor Equity", s1, b1, ["Monthly rebalance, 10 bp per side cost assumption", "No survivorship-bias correction in this sample"], [["Annualized return", "11.2%", "8.9%"], ["Volatility", "14.1%", "15.3%"], ["Max drawdown", "-17.8%", "-21.4%"], ["Sharpe (rf 0%)", "0.79", "0.58"]])
write_csv("mf-factor-exposures.csv", ["Factor", "Exposure (beta)", "t-stat"], [["Market", 0.94, 21.3], ["Value", 0.31, 4.1], ["Quality", 0.27, 3.6], ["Momentum", 0.22, 2.9], ["Low volatility", 0.18, 2.2]])
pdf("mf-risk-attribution.pdf", "Multi-Factor Equity: Risk Attribution", "Quant Lab · Risk attribution · Sample", [("t", [["Source", "Share of variance"], ["Market", "71%"], ["Style factors", "17%"], ["Sector", "6%"], ["Specific", "6%"]])])
write_csv("mf-sensitivity.csv", ["Rebalance frequency", "Cost 5bp", "Cost 10bp", "Cost 20bp"], [["Weekly", "10.1%", "8.4%", "5.0%"], ["Monthly", "11.6%", "11.2%", "10.3%"], ["Quarterly", "10.8%", "10.6%", "10.2%"]])
write_csv("mf-parameter-config.csv", ["Parameter", "Value"], [["Universe", "Large-cap equities (illustrative)"], ["Factors", "value, quality, momentum, low_vol"], ["Weighting", "equal z-score"], ["Holdings", "top quintile"], ["Rebalance", "monthly"], ["Cost assumption", "10 bp per side"]])

sp = [round(math.sin(i / 6) * 1.6 + wave(i, s=60), 3) for i in range(200)]
png = chart_png("pairs-spread.png", [("Spread z-score", sp)], "Pair spread z-score (sample)", "z-score")
pdf("pairs-spread-analysis.pdf", "Pairs Trading: Spread Analysis", "Quant Lab · Statistical analysis · Sample", [("p", "Illustrative spread between two related equities. Entry at |z| > 2, exit at z = 0."), ("img", png)])
write_csv("pairs-stationarity-tests.csv", ["Test", "Statistic", "p-value", "Conclusion"], [["ADF on spread", -3.82, 0.003, "Stationary at 5%"], ["Engle-Granger", -3.51, 0.012, "Cointegrated at 5%"], ["Half-life (days)", 9.4, "", ""]])
notebook("pairs-research.ipynb", "Pairs Trading Research Notebook", [("markdown", "## Load prices\nSample notebook: data loading is stubbed."), ("code", "import pandas as pd\nprices = pd.read_csv('prices.csv', index_col=0, parse_dates=True)  # sample placeholder"), ("code", "spread = prices['A'] - 1.12 * prices['B']\nz = (spread - spread.rolling(60).mean()) / spread.rolling(60).std()")])
bt_report("pairs-backtest-report.pdf", "Pairs Trading", series(252, 0.0003, 0.6, phase=5), series(252, 0.0003, 1.0, phase=11), ["Dollar-neutral, 5 bp cost per leg", "Borrow cost not modeled in this sample"], [["Annualized return", "6.4%", "8.9%"], ["Volatility", "5.9%", "15.3%"], ["Max drawdown", "-6.1%", "-21.4%"], ["Correlation to benchmark", "0.08", "1.00"]])
pdf("pairs-execution-assumptions.pdf", "Pairs Trading: Execution Assumptions", "Quant Lab · Execution assumptions · Sample", [("ul", ["Fill at next open", "5 bp per leg commission and spread", "No partial fills"])])

pdf("minvol-optimization.pdf", "Minimum Volatility Portfolio: Optimization", "Quant Lab · Portfolio optimization · Sample", [("ul", ["Objective: minimize ex-ante variance", "Constraints: long-only, max 5% per name, sector within 5% of benchmark", "Covariance: shrinkage estimator on 2 years of daily returns"])])
write_csv("minvol-allocations.csv", ["Sector", "Weight", "Benchmark"], [["Utilities", "12%", "3%"], ["Consumer staples", "16%", "6%"], ["Healthcare", "18%", "12%"], ["Technology", "14%", "30%"], ["Financials", "14%", "13%"], ["Other", "26%", "36%"]])
pdf("minvol-stress-test.pdf", "Minimum Volatility: Stress Test", "Quant Lab · Stress test · Sample", [("t", [["Scenario", "Portfolio", "Benchmark"], ["Equity drawdown -20%", "-12.4%", "-20.0%"], ["Rates +150bp", "-6.8%", "-5.1%"], ["Growth rally", "+4.1%", "+9.0%"]])])
xlsx("minvol-covariance.xlsx", [("Covariance", ["", "UTIL", "STAP", "HLTH", "TECH"], [["UTIL", 0.021, 0.009, 0.007, 0.006], ["STAP", 0.009, 0.018, 0.008, 0.007], ["HLTH", 0.007, 0.008, 0.024, 0.011], ["TECH", 0.006, 0.007, 0.011, 0.041]])])

bt_report("momentum-backtest-report.pdf", "Momentum Rotation", series(252, 0.0005, 1.5, phase=7), b1, ["Sector ETF rotation, top 3 by 6-month return", "Walk-forward windows of 3 years"], [["Annualized return", "12.0%", "8.9%"], ["Volatility", "16.8%", "15.3%"], ["Max drawdown", "-24.9%", "-21.4%"], ["Turnover per year", "310%", "n/a"]])
write_csv("momentum-walk-forward.csv", ["Window", "In-sample return", "Out-of-sample return"], [["2012-2014 / 2015", "13.1%", "4.2%"], ["2015-2017 / 2018", "11.4%", "-6.3%"], ["2018-2020 / 2021", "15.0%", "17.8%"], ["2021-2023 / 2024", "9.7%", "8.1%"]])
write_csv("momentum-transaction-costs.csv", ["Cost per side", "Annualized return", "Sharpe"], [["0 bp", "12.6%", "0.75"], ["5 bp", "12.0%", "0.71"], ["15 bp", "10.9%", "0.65"], ["30 bp", "9.2%", "0.55"]])

pdf("commodity-signal-definitions.pdf", "Commodity Factor Research: Signal Definitions", "Quant Lab · Strategy methodology · Sample", [("ul", ["Carry: annualized roll yield from the futures curve", "Momentum: 12-month excess return", "Value: 5-year price reversal"]), ("p", "Futures data assumptions: front-month continuation, ratio-adjusted rolls. Illustrative.")])
xlsx("commodity-sensitivity.xlsx", [("Sensitivity", ["Signal weight (carry)", "Return", "Volatility"], [[0.2, "5.1%", "9.8%"], [0.4, "6.0%", "9.1%"], [0.6, "6.4%", "8.9%"], [0.8, "5.7%", "9.4%"]])])
write_csv("commodity-exposures.csv", ["Commodity", "Average weight", "Contribution to return"], [["Crude oil", "18%", "1.2%"], ["Gold", "14%", "0.6%"], ["Copper", "12%", "0.9%"], ["Corn", "10%", "0.2%"], ["Natural gas", "9%", "-0.4%"]])

shutil.rmtree(TMP)
print(f"wrote {len(os.listdir(OUT))} files to {os.path.relpath(OUT)}")
