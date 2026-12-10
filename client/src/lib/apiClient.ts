const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '';

export function isLiveBackendEnabled(): boolean {
  return API_BASE_URL.length > 0;
}

interface RequestOptions extends RequestInit {
  token?: string;
  tenantId?: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/**
 * Production HTTP client configured for Express + JWT + X-Tenant-ID verification.
 * Automatically injects Authorization & tenant context headers.
 */
export async function apiRequest<T>(
  path: string,
  { token, tenantId, headers, ...init }: RequestOptions = {}
): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error('VITE_API_URL is not configured');
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
      ...headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.error || `Request failed with status ${res.status}`, res.status);
  }

  return (await res.json()) as T;
}
