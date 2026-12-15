export interface ApiErrorInfo {
  readonly message: string;
  readonly kind: 'network' | 'timeout' | 'auth' | 'api';
}

export function parseApiError(err: unknown, fallbackMessage = 'Terjadi kesalahan pada server'): ApiErrorInfo {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return {
      kind: 'timeout',
      message: 'Permintaan ke server melebihi batas waktu (timeout). Periksa koneksi atau status layanan backend.',
    };
  }

  if (err instanceof TypeError && /fetch|network|failed to fetch/i.test(err.message)) {
    return {
      kind: 'network',
      message: 'Tidak dapat terhubung ke server API. Pastikan layanan backend sedang berjalan.',
    };
  }

  const rawMsg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const cleanMsg = rawMsg.trim() || fallbackMessage;

  if (/401|403|unauthorized|forbidden|token/i.test(cleanMsg)) {
    return {
      kind: 'auth',
      message: `Akses ditolak atau sesi berakhir (${cleanMsg}). Silakan periksa hak akses atau login ulang.`,
    };
  }

  return {
    kind: 'api',
    message: cleanMsg,
  };
}

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '').trim();
  if (digits.startsWith('+62')) return `0${digits.slice(3)}`;
  if (digits.startsWith('62')) return `0${digits.slice(2)}`;
  return digits;
}

export function validatePhoneInput(raw: string, required = true): string | null {
  const normalized = normalizePhoneNumber(raw);
  if (!normalized) {
    return required ? 'Nomor WhatsApp / HP wajib diisi.' : null;
  }
  if (!/^0\d{8,14}$/.test(normalized)) {
    return 'Format nomor HP/WA tidak valid (gunakan 9–15 digit angka, contoh: 08123456789).';
  }
  return null;
}

export function validatePositiveNumber(
  raw: string | number,
  label: string,
  options?: { readonly allowZero?: boolean; readonly min?: number },
): string | null {
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num)) {
    return `${label} harus berupa angka yang valid.`;
  }
  const minVal = options?.min ?? (options?.allowZero ? 0 : 0.01);
  if (options?.allowZero ? num < 0 : num <= 0 || num < minVal) {
    return options?.allowZero
      ? `${label} tidak boleh bernilai negatif.`
      : `${label} harus lebih besar dari ${options?.min ? options.min - 0.01 : 0}.`;
  }
  return null;
}