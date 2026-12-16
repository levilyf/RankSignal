import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyJwtWithJwk } from './firebaseAuth.ts';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function signTestJwt(
  payload: Record<string, unknown>,
  privateKey: CryptoKey,
  kid = 'test-key-1'
): Promise<string> {
  const encoder = new TextEncoder();
  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })));
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signingInput = encoder.encode(`${header}.${body}`);
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, signingInput)
  );
  return `${header}.${body}.${toBase64Url(sig)}`;
}

test('verifyJwtWithJwk verifies valid Firebase RS256 ID tokens and rejects tampered/expired/wrong-aud tokens', async () => {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );

  const publicJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey;
  const now = 1_800_000_000;
  const projectId = 'ranksignal-prod';

  const validJwt = await signTestJwt(
    {
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'uid_verified_01',
      email: 'founder@acme.io',
      email_verified: true,
      name: 'Alex Founder',
      iat: now - 60,
      auth_time: now - 60,
      exp: now + 3600,
    },
    keyPair.privateKey
  );

  const user = await verifyJwtWithJwk(validJwt, publicJwk, projectId, now);
  assert.equal(user.uid, 'uid_verified_01');
  assert.equal(user.email, 'founder@acme.io');
  assert.equal(user.emailVerified, true);

  // Expired token rejected
  const expiredJwt = await signTestJwt(
    {
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'uid_verified_01',
      email: 'founder@acme.io',
      email_verified: true,
      iat: now - 4000,
      exp: now - 10,
    },
    keyPair.privateKey
  );
  await assert.rejects(() => verifyJwtWithJwk(expiredJwt, publicJwk, projectId, now), /expired/);

  // Wrong project audience rejected
  const wrongAudJwt = await signTestJwt(
    {
      aud: 'other-firebase-project',
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'uid_verified_01',
      iat: now - 60,
      exp: now + 3600,
    },
    keyPair.privateKey
  );
  await assert.rejects(() => verifyJwtWithJwk(wrongAudJwt, publicJwk, projectId, now), /audience/);

  // Tampered payload rejected
  const parts = validJwt.split('.');
  const tamperedPayload = toBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: 'uid_admin_spoof',
        iat: now - 60,
        exp: now + 3600,
      })
    )
  );
  await assert.rejects(
    () => verifyJwtWithJwk(`${parts[0]}.${tamperedPayload}.${parts[2]}`, publicJwk, projectId, now),
    /signature/
  );
});
