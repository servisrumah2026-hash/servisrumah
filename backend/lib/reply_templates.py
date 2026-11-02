"""Quick replies for customer reviews; the super admin edits them. Placeholders: {nama}, {teknisi}, {alat}."""

from lib.db import db
from models.service import ReplyTemplate

DEFAULT_TEMPLATES = [
    ReplyTemplate(tone="positive", label="Terima kasih", text="Terima kasih banyak, {nama}, atas ulasannya! Senang sekali {alat} Anda sudah normal kembali."),
    ReplyTemplate(tone="positive", label="Puji teknisi", text="Terima kasih, {nama}! Pujian Anda akan kami sampaikan ke {teknisi}. Semoga makin nyaman di rumah."),
    ReplyTemplate(tone="positive", label="Ajak kembali", text="Terima kasih sudah mempercayakan servis kepada ServisRumah, {nama}. Jangan ragu pesan lagi bila ada alat lain yang perlu dicek."),
    ReplyTemplate(tone="neutral", label="Terima masukan", text="Terima kasih atas masukannya, {nama}. Kami akan terus memperbaiki layanan agar pengalaman berikutnya lebih baik."),
    ReplyTemplate(tone="neutral", label="Tanya kekurangan", text="Terima kasih, {nama}. Boleh ceritakan bagian mana yang kurang memuaskan? Tim kami siap membantu lewat WhatsApp."),
    ReplyTemplate(tone="negative", label="Minta maaf", text="Mohon maaf, {nama}, atas pengalaman yang kurang menyenangkan. Tim kami akan segera menghubungi Anda untuk menyelesaikannya."),
    ReplyTemplate(tone="negative", label="Tawarkan cek ulang", text="Mohon maaf atas kendalanya, {nama}. Kami siap mengirim teknisi untuk pengecekan ulang tanpa biaya selama masa garansi."),
    ReplyTemplate(tone="negative", label="Sudah ditindaklanjuti", text="Terima kasih atas laporannya, {nama}. Keluhan Anda sudah kami tindak lanjuti dan kami pastikan tidak terulang."),
]


async def get_reply_templates() -> list[ReplyTemplate]:
    document = await db.settings.find_one({"key": "reply_templates"})
    if document is None:
        return DEFAULT_TEMPLATES
    return [ReplyTemplate(**t) for t in document.get("templates", [])]
