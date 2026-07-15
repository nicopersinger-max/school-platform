import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/lib/password.js';

describe('password hashing', () => {
  it('round-trips a correct password', async () => {
    const hash = await hashPassword('Password123!');
    await expect(verifyPassword('Password123!', hash)).resolves.toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const hash = await hashPassword('Password123!');
    await expect(verifyPassword('WrongPassword!', hash)).resolves.toBe(false);
  });

  it('rejects a malformed stored hash', async () => {
    await expect(verifyPassword('Password123!', 'not-a-valid-hash')).resolves.toBe(false);
  });

  it('rejects a stored hash whose key length does not match', async () => {
    await expect(verifyPassword('Password123!', 'aabbcc:112233')).resolves.toBe(false);
  });
});
