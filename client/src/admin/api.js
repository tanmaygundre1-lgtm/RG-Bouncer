let csrfToken = null;

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (csrfToken && !['GET', 'HEAD'].includes((options.method || 'GET').toUpperCase())) headers.set('x-csrf-token', csrfToken);
  const response = await fetch(`/api/v1${path}`, { credentials: 'include', ...options, headers });
  if (response.status === 204) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'The request could not be completed.');
    error.status = response.status;
    error.details = result.details;
    throw error;
  }
  return result;
}

export function setCsrfToken(value) { csrfToken = value || null; }
export function getCsrfToken() { return csrfToken; }
