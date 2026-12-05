'use strict';

/**
 * KATALOG KODE GALAT — dipakai SEMUA service.
 * Format respons galat (SRS Bab 10.3):
 * { "error": { "code": "QUOTA_LOCKED", "message": "...", "details": {...}, "request_id": "..." } }
 * Tambahkan kode baru di sini (jangan di dalam service) agar konsisten.
 */
const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: { status: 422, message: 'Input tidak valid.' },
  BAD_REQUEST: { status: 400, message: 'Permintaan tidak valid.' },
  UNAUTHENTICATED: { status: 401, message: 'Autentikasi diperlukan.' },
  INVALID_CREDENTIALS: { status: 401, message: 'Email/nomor atau kata sandi salah.' },
  TOKEN_EXPIRED: { status: 401, message: 'Token kedaluwarsa.' },
  TOKEN_REVOKED: { status: 401, message: 'Token sudah dicabut.' },
  TOKEN_INVALID: { status: 401, message: 'Token tidak valid.' },
  INVALID_SIGNATURE: { status: 401, message: 'Tanda tangan tidak valid.' },
  ACCOUNT_LOCKED: { status: 423, message: 'Akun terkunci sementara.' },
  FORBIDDEN: { status: 403, message: 'Anda tidak memiliki akses.' },
  TENANT_SUSPENDED: { status: 403, message: 'Lembaga sedang ditangguhkan.' },
  TENANT_MISMATCH: { status: 403, message: 'Token tidak berlaku untuk lembaga ini.' },
  TENANT_NOT_FOUND: { status: 404, message: 'Lembaga tidak ditemukan.' },
  NOT_FOUND: { status: 404, message: 'Data tidak ditemukan.' },
  ROUTE_NOT_FOUND: { status: 404, message: 'Endpoint tidak ditemukan.' },
  CONFLICT: { status: 409, message: 'Terjadi konflik data.' },
  INVALID_STATE_TRANSITION: { status: 409, message: 'Perubahan status tidak diizinkan.' },
  PLAN_LIMIT_REACHED: { status: 409, message: 'Batas paket langganan tercapai.' },
  SCHEDULE_CONFLICT: { status: 409, message: 'Jadwal bentrok.' },
  QUOTA_LOCKED: { status: 409, message: 'Sesi ditahan karena kuota habis.' },
  IDEMPOTENCY_CONFLICT: { status: 409, message: 'Idempotency-Key dipakai dengan isi berbeda.' },
  IDEMPOTENCY_IN_PROGRESS: { status: 409, message: 'Permintaan yang sama sedang diproses.' },
  RATE_LIMITED: { status: 429, message: 'Terlalu banyak permintaan.' },
  NOT_IMPLEMENTED: { status: 501, message: 'Endpoint belum diimplementasikan.' },
  SERVICE_UNAVAILABLE: { status: 503, message: 'Layanan tujuan tidak tersedia.' },
  UPSTREAM_TIMEOUT: { status: 504, message: 'Layanan tujuan tidak merespons.' },
  INTERNAL_ERROR: { status: 500, message: 'Terjadi kesalahan pada server.' },
});

module.exports = { ERROR_CODES };
