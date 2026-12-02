import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptPayload, encryptPayload, maskSensitiveValue } from './crypto';

test('encryptPayload and decryptPayload round-trip sensitive PII with AES-GCM', async () => {
  const secretData = {
    fullName: 'Aarav Mehta',
    phone: '+919876543210',
    address: '42 Indiranagar 100ft Rd, Bengaluru',
    upiId: 'aarav@okaxis',
  };

  const passphrase = 'user-vault-session-key-2026';
  const encrypted = await encryptPayload(secretData, passphrase);
  const parsed = JSON.parse(encrypted);

  assert.equal(parsed.v, 1);
  assert.equal(parsed.alg, 'AES-GCM');
  assert.equal(encrypted.includes('aarav@okaxis'), false);
  assert.equal(encrypted.includes('+919876543210'), false);

  const decrypted = await decryptPayload<typeof secretData>(encrypted, passphrase);
  assert.deepEqual(decrypted, secretData);
});

test('decryptPayload rejects wrong passphrase', async () => {
  const encrypted = await encryptPayload({ pin: '9912' }, 'correct-key');
  await assert.rejects(async () => {
    await decryptPayload(encrypted, 'wrong-key');
  });
});

test('maskSensitiveValue hides leading characters and keeps trailing digits', () => {
  assert.equal(maskSensitiveValue('+919876543210', 4), '••••••••3210');
  assert.equal(maskSensitiveValue('', 4), '••••');
});
