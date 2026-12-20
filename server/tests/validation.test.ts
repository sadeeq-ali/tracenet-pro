import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateRegistration, validateLogin } from '../src/utils/authValidation.js';

test('registration normalizes name/email but preserves the password exactly', () => {
  const input = validateRegistration({ name: '  Test Person  ', email: ' PERSON@Example.com ', password: ' a-long-password ' });
  assert.deepEqual(input, { name: 'Test Person', email: 'person@example.com', password: ' a-long-password ' });
});

test('rejects invalid bodies, short/oversized passwords, injected objects, and supplied roles', () => {
  const valid = { name: 'Test Person', email: 'person@example.com', password: 'a-long-test-password' };
  for (const body of [null, [], 'text', { ...valid, name: 'a' }, { ...valid, email: 'invalid' },
    { ...valid, email: { $ne: null } }, { ...valid, password: 'short' }, { ...valid, password: '🔑'.repeat(19) },
    { ...valid, role: 'Admin' }, { ...valid, passwordHash: 'anything' }]) {
    assert.throws(() => validateRegistration(body));
  }
});

test('login validates Remember me instead of accepting truthy strings', () => {
  assert.throws(() => validateLogin({ email: 'person@example.com', password: 'password', rememberMe: 'false' }));
  assert.equal(validateLogin({ email: 'person@example.com', password: 'password' }).rememberMe, false);
});
