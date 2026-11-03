from datetime import datetime

from pydantic import BaseModel, Field

DEFAULT_TUTORIAL_TITLE = "Cara memesan servis di ServisRumah"
DEFAULT_TUTORIAL_STEPS = [
    "Pilih alat yang rusak dan keluhan utamanya.",
    "Isi nama, nomor WhatsApp, dan alamat lengkap, lalu bagikan lokasi.",
    "Pilih tanggal dan slot kunjungan, lampirkan foto kerusakan.",
    "Periksa ringkasan, pakai kode promo bila ada, lalu bayar biaya kunjungan.",
    "Pantau teknisi, setujui rincian biaya, dan terima bukti servis bergaransi.",
]


class TutorialVideo(BaseModel):
    """Public settings for the homepage "Tonton cara pesan" video."""
    available: bool
    title: str
    steps: list[str]
    video_url: str | None = None
    content_type: str | None = None
    size: int | None = None
    original_filename: str | None = None
    updated_at: datetime | None = None


class TutorialVideoDetails(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    steps: list[str] = Field(min_length=1, max_length=8)


class UploadSession(BaseModel):
    upload_id: str
    chunk_size: int
