"""Proof-of-service PDF (reportlab): job facts, work note, before/after photos, signature, warranty."""

import io
from datetime import timezone
from zoneinfo import ZoneInfo

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from lib.business import get_business
from lib.db import db
from models.service import TIME_SLOT_LABELS, ServiceRequest

BLUE = colors.HexColor("#0F52BA")
SLATE = colors.HexColor("#475569")
LINE = colors.HexColor("#E2E8F0")
JAKARTA = ZoneInfo("Asia/Jakarta")
MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]


def _date(value) -> str:
    local = value.astimezone(JAKARTA) if value.tzinfo else value.replace(tzinfo=timezone.utc).astimezone(JAKARTA)
    return f"{local.day} {MONTHS[local.month - 1]} {local.year}, {local:%H.%M} WIB"


def _iso_date(iso: str) -> str:
    year, month, day = iso.split("-")
    return f"{int(day)} {MONTHS[int(month) - 1]} {year}"


def _esc(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br/>")


async def _image(photo_id: str, max_w: float, max_h: float) -> Image | None:
    document = await db.photos.find_one({"id": photo_id})
    if not document:
        return None
    data = bytes(document["data"])
    try:
        width, height = ImageReader(io.BytesIO(data)).getSize()
    except Exception:  # unreadable / unsupported image: skip it rather than fail the whole proof
        return None
    scale = min(max_w / width, max_h / height)
    return Image(io.BytesIO(data), width=width * scale, height=height * scale)


async def _photo_row(ids: list[str], label: str, styles) -> list:
    cell_w = 40 * mm
    images = [image for image in [await _image(pid, cell_w - 2 * mm, 34 * mm) for pid in ids[:4]] if image]
    if not images:
        return [Paragraph(f"<b>{label}</b>: tidak ada foto", styles["small"])]
    table = Table([images], colWidths=[cell_w] * len(images), hAlign="LEFT")
    table.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
    return [Paragraph(f"<b>{label}</b>", styles["small"]), Spacer(1, 2 * mm), table]


async def build_proof_pdf(request: ServiceRequest) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
                            title=f"Bukti Servis {request.request_code}")
    base = getSampleStyleSheet()
    styles = {
        "brand": ParagraphStyle("brand", parent=base["Title"], alignment=0, fontSize=20, textColor=BLUE, spaceAfter=2),
        "h2": ParagraphStyle("h2", parent=base["Heading3"], fontSize=11, textColor=colors.HexColor("#0F172A"), spaceBefore=8, spaceAfter=4),
        "body": ParagraphStyle("body", parent=base["BodyText"], fontSize=10, leading=14),
        "small": ParagraphStyle("small", parent=base["BodyText"], fontSize=8.5, leading=11, textColor=SLATE),
    }
    completed_at = next((event.at for event in reversed(request.status_history) if event.status == "completed"), request.updated_at)

    business = await get_business()
    contact = Paragraph(
        f"<font size=16 color='#0F52BA'><b>{_esc(business.name)}</b></font><br/>{_esc(business.address)}<br/>Telp. {_esc(business.phone)}",
        ParagraphStyle("contact", parent=styles["small"], leading=13),
    )
    logo = await _image(business.logo_photo_id, 22 * mm, 22 * mm) if business.logo_photo_id else None
    title = Paragraph(f"<b>BUKTI SERVIS</b><br/><font size=11>{request.request_code}</font>", ParagraphStyle("doc", parent=styles["body"], alignment=2, fontSize=13, leading=17))
    header = Table([[logo, contact, title] if logo else [contact, title]], colWidths=[26 * mm, None, 50 * mm] if logo else [None, 55 * mm], hAlign="LEFT")
    header.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (0, 0), 0),
        ("LINEBELOW", (0, 0), (-1, 0), 1.2, BLUE),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story: list = [header, Spacer(1, 5 * mm)]
    facts = [
        ["Pelanggan", request.customer_name],
        ["Telepon", request.phone],
        ["Alamat", Paragraph(_esc(request.address), styles["body"])],
        ["Layanan", f"{request.category_name} · {request.issue}"],
        ["Jadwal", f"{_iso_date(request.preferred_date)}, {TIME_SLOT_LABELS[request.time_slot]}"],
        ["Teknisi", request.technician_name or "-"],
        ["Selesai", _date(completed_at)],
    ]
    if request.is_free:
        facts.append(["Keterangan", "Klaim garansi (gratis)" if request.is_warranty else "Kunjungan ulang (gratis)"])
    table = Table(facts, colWidths=[32 * mm, None], hAlign="LEFT")
    table.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("TEXTCOLOR", (0, 0), (0, -1), SLATE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(table)

    payment = request.payment
    if payment and payment.estimate and payment.estimate.decision == "approved":
        def idr(value: int) -> str:
            return "Rp " + f"{value:,}".replace(",", ".")
        story.append(Paragraph("Rincian biaya", styles["h2"]))
        rows = [[_esc(item.name), idr(item.amount)] for item in payment.estimate.items]
        rows += [["<b>Total</b>", idr(payment.estimate.total)], ["Dipotong biaya kunjungan (sudah dibayar)", "- " + idr(payment.visit_fee)],
                 ["Sisa tagihan", idr(payment.balance_due or 0) + (" · LUNAS" if not payment.balance_due or (payment.balance and payment.balance.status == "paid") else " · belum dibayar")]]
        cost = Table([[Paragraph(a, styles["body"]), b] for a, b in rows], colWidths=[None, 45 * mm], hAlign="LEFT")
        cost.setStyle(TableStyle([("ALIGN", (1, 0), (1, -1), "RIGHT"), ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
                                  ("FONTSIZE", (0, 0), (-1, -1), 10), ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
        story.append(cost)

    story.append(Paragraph("Catatan pengerjaan", styles["h2"]))
    story.append(Paragraph(_esc(request.work_note) if request.work_note else "-", styles["body"]))

    story.append(Paragraph("Foto", styles["h2"]))
    story += await _photo_row(request.photo_ids, "Sebelum", styles)
    story.append(Spacer(1, 3 * mm))
    story += await _photo_row(request.after_photo_ids, "Sesudah perbaikan", styles)

    if request.warranty_until:
        story.append(Paragraph("Garansi", styles["h2"]))
        story.append(Paragraph(f"Garansi servis 30 hari, berlaku sampai <b>{_date(request.warranty_until)}</b>.", styles["body"]))

    if request.rating:
        story.append(Paragraph("Penilaian pelanggan", styles["h2"]))
        review = f" — “{_esc(request.rating.review)}”" if request.rating.review else ""
        story.append(Paragraph(f"{request.rating.stars}/5 bintang{review}", styles["body"]))

    story.append(Paragraph("Tanda tangan pelanggan", styles["h2"]))
    signature = await _image(request.signature_photo_id, 70 * mm, 28 * mm) if request.signature_photo_id else None
    if signature:
        signature.hAlign = "LEFT"
        story.append(signature)
        story.append(Paragraph(request.customer_name, styles["small"]))
    else:
        reason = _esc(request.signature_skip_reason) if request.signature_skip_reason else "tidak tersedia"
        story.append(Paragraph(f"Tanpa tanda tangan: {reason}", styles["small"]))

    story.append(Spacer(1, 8 * mm))
    story.append(Paragraph(f"Dokumen ini dibuat otomatis oleh {_esc(business.name)} sebagai bukti penyelesaian servis.", styles["small"]))
    doc.author = business.name
    doc.build(story)
    return buffer.getvalue()
