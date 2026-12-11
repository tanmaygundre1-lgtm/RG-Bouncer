export async function verifyTurnstileToken(token, {
  env,
  remoteIp,
  fetchImpl = fetch
} = {}) {
  const siteKey = env?.TURNSTILE_SITE_KEY || '';
  const secretKey = env?.TURNSTILE_SECRET_KEY || '';
  if (!siteKey && !secretKey && env?.NODE_ENV !== 'production') return true;
  if (!token || !siteKey || !secretKey) return false;

  const body = new URLSearchParams({ secret: secretKey, response: token });
  if (remoteIp) body.set('remoteip', remoteIp);

  try {
    const response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(3000)
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result.success === true;
  } catch {
    return false;
  }
}
