export interface ApiError {
  code: string;
  message: string;
  status?: number;
}

const STATUS_CODE: Record<number, string> = {
  400: 'INVALID_ARGUMENT',
  401: 'UNAUTHENTICATED',
  403: 'PERMISSION_DENIED',
  404: 'NOT_FOUND',
  409: 'ALREADY_EXISTS',
  429: 'RESOURCE_EXHAUSTED',
  500: 'INTERNAL',
};

interface AxiosLike {
  isAxiosError?: boolean;
  response?: { status?: number; data?: unknown };
  message?: string;
}

/**
 * Normalisasi error jaringan/HTTP ke bentuk yang sama dengan web:
 * `{ code, message, status }`. Tidak ada HTTP response → UNAVAILABLE.
 */
export function toApiError(error: unknown): ApiError {
  const err = error as AxiosLike | null;

  if (!err?.isAxiosError) {
    if (error && typeof error === 'object' && 'code' in error && 'message' in error) {
      const typed = error as { code: string; message: string; status?: number };
      return { code: typed.code, message: typed.message, status: typed.status };
    }
    return { code: 'INTERNAL', message: 'Unexpected error' };
  }

  if (!err.response) {
    return { code: 'UNAVAILABLE', message: 'Network unavailable' };
  }

  const status = err.response.status ?? 0;
  const data = (err.response.data ?? {}) as Record<string, unknown>;

  return {
    code: typeof data.code === 'string' ? data.code : STATUS_CODE[status] ?? 'INTERNAL',
    message: typeof data.message === 'string' ? data.message : 'Request failed',
    status: status || undefined,
  };
}
