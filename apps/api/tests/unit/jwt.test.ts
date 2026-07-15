import { describe, expect, it } from 'vitest';
import {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../src/plugins/jwt.js';

describe('jwt sign/verify', () => {
  const payload = { sub: 'user-1', role: 'admin' as const };

  it('round-trips an access token', () => {
    const token = signAccessToken(payload);
    expect(verifyAccessToken(token)).toMatchObject(payload);
  });

  it('round-trips a refresh token', () => {
    const token = signRefreshToken(payload);
    expect(verifyRefreshToken(token)).toMatchObject(payload);
  });

  it('returns null for an invalid access token', () => {
    expect(verifyAccessToken('not-a-real-token')).toBeNull();
  });

  it('returns null for an invalid refresh token', () => {
    expect(verifyRefreshToken('not-a-real-token')).toBeNull();
  });

  it('returns null for an access token verified as a refresh token', () => {
    const token = signAccessToken(payload);
    expect(verifyRefreshToken(token)).toBeNull();
  });

  it('throws when JWT_ACCESS_SECRET is not set', () => {
    const original = process.env.JWT_ACCESS_SECRET;
    delete process.env.JWT_ACCESS_SECRET;
    try {
      expect(() => signAccessToken(payload)).toThrow('JWT_ACCESS_SECRET is not set');
    } finally {
      process.env.JWT_ACCESS_SECRET = original;
    }
  });

  it('throws when JWT_REFRESH_SECRET is not set', () => {
    const original = process.env.JWT_REFRESH_SECRET;
    delete process.env.JWT_REFRESH_SECRET;
    try {
      expect(() => signRefreshToken(payload)).toThrow('JWT_REFRESH_SECRET is not set');
    } finally {
      process.env.JWT_REFRESH_SECRET = original;
    }
  });
});
