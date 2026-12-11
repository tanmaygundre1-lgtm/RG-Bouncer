import { describe, expect, it, vi } from 'vitest';
import { verifyTurnstileToken } from '../src/services/turnstile.js';

const env = { NODE_ENV: 'production', TURNSTILE_SITE_KEY: 'site-key', TURNSTILE_SECRET_KEY: 'secret-key' };

describe('Turnstile verification', () => {
  it('accepts a successful siteverify response and sends the token and client IP', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
    await expect(verifyTurnstileToken('challenge-token', { env, remoteIp: '203.0.113.1', fetchImpl })).resolves.toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      expect.objectContaining({
        method: 'POST',
        body: expect.any(URLSearchParams),
        signal: expect.any(AbortSignal)
      })
    );
    const body = fetchImpl.mock.calls[0][1].body;
    expect(body.get('secret')).toBe('secret-key');
    expect(body.get('response')).toBe('challenge-token');
    expect(body.get('remoteip')).toBe('203.0.113.1');
  });

  it('rejects missing tokens, unsuccessful responses and network errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: false }) });
    await expect(verifyTurnstileToken('', { env, fetchImpl })).resolves.toBe(false);
    await expect(verifyTurnstileToken('bad-token', { env, fetchImpl })).resolves.toBe(false);
    fetchImpl.mockRejectedValueOnce(new Error('network detail'));
    await expect(verifyTurnstileToken('token', { env, fetchImpl })).resolves.toBe(false);
  });

  it('skips verification in development only when both keys are empty', async () => {
    const fetchImpl = vi.fn();
    await expect(verifyTurnstileToken('', {
      env: { NODE_ENV: 'development', TURNSTILE_SITE_KEY: '', TURNSTILE_SECRET_KEY: '' },
      fetchImpl
    })).resolves.toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
