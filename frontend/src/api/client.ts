const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export function formatINR(paise: number, symbol = '₹'): string {
  return `${symbol}${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getToken(): string | null {
  return localStorage.getItem('ty_access_token');
}

export function setTokens(accessToken: string, refreshToken?: string): void {
  localStorage.setItem('ty_access_token', accessToken);
  if (refreshToken) {
    localStorage.setItem('ty_refresh_token', refreshToken);
  }
}

export function clearTokens(): void {
  localStorage.removeItem('ty_access_token');
  localStorage.removeItem('ty_refresh_token');
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && localStorage.getItem('ty_refresh_token')) {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: localStorage.getItem('ty_refresh_token') }),
    });
    if (refreshRes.ok) {
      const refreshed = await refreshRes.json();
      setTokens(refreshed.accessToken, refreshed.refreshToken);
      headers.Authorization = `Bearer ${refreshed.accessToken}`;
      const retry = await fetch(`${API_BASE}${path}`, { ...options, headers });
      const retryData = await retry.json();
      if (!retry.ok) throw new Error(retryData.error || 'Request failed');
      return retryData as T;
    } else {
      clearTokens();
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detailMsg = Array.isArray(data.details)
      ? data.details.map((d: { path?: string; message?: string }) => `${d.path}: ${d.message}`).join(', ')
      : '';
    throw new Error(detailMsg ? `${data.error} (${detailMsg})` : data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function uploadImageFile(file: File): Promise<string> {
  const token = getToken();
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${API_BASE}/uploads/image`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Image upload failed');
  }
  return data.imageUrl as string;
}
