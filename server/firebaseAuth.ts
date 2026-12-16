import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const FIREBASE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export interface FirebaseTokenVerifierOptions {
  projectId?: string;
  nowSeconds?: number;
  fetchFn?: typeof fetch;
}

interface CachedJwkKeys {
  keysByKid: Map<string, JsonWebKey>;
  expiresAtMs: number;
}

let cachedJwkKeys: CachedJwkKeys | null = null;

export function resetFirebaseJwkCacheForTests(): void {
  cachedJwkKeys = null;
}

export function getDefaultFirebaseProjectId(): string {
  return (
    (typeof process !== 'undefined' && process?.env?.FIREBASE_PROJECT_ID) ||
    firebaseConfig.projectId ||
    ''
  ).trim();
}

export function getDefaultFirestoreDatabaseId(): string {
  return (
    (typeof process !== 'undefined' && process?.env?.FIREBASE_DATABASE_ID) ||
    firebaseConfig.firestoreDatabaseId ||
    '(default)'
  ).trim();
}

function decodeBase64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function decodeJwtParts(token: string): {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signingInput: Uint8Array;
  signature: Uint8Array;
} {
  const segments = token.split('.');
  if (segments.length !== 3 || segments.some((s) => !s)) {
    throw new Error('Malformed bearer token.');
  }
  const [headerB64, payloadB64, sigB64] = segments;
  const decoder = new TextDecoder();
  const header = JSON.parse(decoder.decode(decodeBase64UrlToBytes(headerB64))) as Record<
    string,
    unknown
  >;
  const payload = JSON.parse(decoder.decode(decodeBase64UrlToBytes(payloadB64))) as Record<
    string,
    unknown
  >;
  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = decodeBase64UrlToBytes(sigB64);
  return { header, payload, signingInput, signature };
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = /max-age=(\d+)/i.exec(cacheControl);
  const parsed = match ? Number(match[1]) : 300;
  return Number.isFinite(parsed) && parsed > 30 ? Math.min(parsed, 3600) : 300;
}

async function fetchGoogleJwks(
  fetchFn: typeof fetch
): Promise<Map<string, JsonWebKey>> {
  const now = Date.now();
  if (cachedJwkKeys && now < cachedJwkKeys.expiresAtMs) {
    return cachedJwkKeys.keysByKid;
  }

  const res = await fetchFn(FIREBASE_JWK_URL);
  if (!res.ok) {
    throw new Error(`Unable to load Firebase public keys (${res.status}).`);
  }
  const body = (await res.json()) as { keys?: (JsonWebKey & { kid?: string })[] };
  const map = new Map<string, JsonWebKey>();
  for (const key of body.keys ?? []) {
    if (key.kid) {
      map.set(key.kid, key);
    }
  }
  if (map.size === 0) {
    throw new Error('Firebase public key set was empty.');
  }
  const maxAge = parseMaxAgeSeconds(res.headers.get('cache-control'));
  cachedJwkKeys = {
    keysByKid: map,
    expiresAtMs: now + maxAge * 1000,
  };
  return map;
}

export async function verifyJwtWithJwk(
  token: string,
  jwk: JsonWebKey,
  expectedProjectId: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<VerifiedFirebaseUser> {
  const { header, payload, signingInput, signature } = decodeJwtParts(token);

  if (header.alg !== 'RS256') {
    throw new Error('Unsupported token signing algorithm.');
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const sigValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signature as unknown as BufferSource,
    signingInput as unknown as BufferSource
  );
  if (!sigValid) {
    throw new Error('Invalid Firebase token signature.');
  }

  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (payload.aud !== expectedProjectId) {
    throw new Error('Firebase token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Firebase token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Invalid Firebase token subject.');
  }

  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : 0;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : iat;

  if (exp <= nowSeconds) {
    throw new Error('Firebase session token has expired. Please refresh or sign in again.');
  }
  if (iat > nowSeconds + 300 || authTime > nowSeconds + 300) {
    throw new Error('Firebase token issued-at timestamp is invalid.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: Boolean(payload.email_verified),
    name: typeof payload.name === 'string' ? payload.name : undefined,
  };
}

export async function verifyFirebaseIdToken(
  token: string,
  options: FirebaseTokenVerifierOptions = {}
): Promise<VerifiedFirebaseUser> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new Error('Missing Firebase authentication token.');
  }
  const projectId = (options.projectId || getDefaultFirebaseProjectId()).trim();
  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('Firebase project ID is not configured.');
  }

  const { header } = decodeJwtParts(cleanToken);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Invalid Firebase token header.');
  }

  const fetchFn = options.fetchFn ?? fetch;
  const keys = await fetchGoogleJwks(fetchFn);
  const jwk = keys.get(header.kid);
  if (!jwk) {
    cachedJwkKeys = null;
    const refreshed = await fetchGoogleJwks(fetchFn);
    const retryJwk = refreshed.get(header.kid);
    if (!retryJwk) {
      throw new Error('Signing key for Firebase token was not found.');
    }
    return verifyJwtWithJwk(cleanToken, retryJwk, projectId, options.nowSeconds);
  }

  return verifyJwtWithJwk(cleanToken, jwk, projectId, options.nowSeconds);
}

export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : null;
}

/**
 * Counts a user's Firestore monitoringRuns in the current UTC month via Firestore REST API
 * using the caller's verified Firebase ID token (zero IAM required).
 */
export async function countUserMonthlyRunsViaFirestoreRest(params: {
  idToken: string;
  uid: string;
  monthStartIso: string;
  projectId?: string;
  databaseId?: string;
  fetchFn?: typeof fetch;
}): Promise<number | null> {
  const projectId = (params.projectId || getDefaultFirebaseProjectId()).trim();
  const databaseId = (params.databaseId || getDefaultFirestoreDatabaseId()).trim();
  if (!projectId || !databaseId) return null;

  const fetchFn = params.fetchFn ?? fetch;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/users/${encodeURIComponent(
    params.uid
  )}:runQuery`;

  try {
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.idToken}`,
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'monitoringRuns' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'ownerId' },
              op: 'EQUAL',
              value: { stringValue: params.uid },
            },
          },
          select: { fields: [{ fieldPath: 'ownerId' }] },
          limit: 200,
        },
      }),
    });

    if (!res.ok) return null;
    const rows = (await res.json()) as {
      document?: { createTime?: string; updateTime?: string };
    }[];
    if (!Array.isArray(rows)) return null;
    const monthStartMs = Date.parse(params.monthStartIso);
    return rows.filter((row) => {
      if (!row.document) return false;
      const ts = Date.parse(row.document.createTime || row.document.updateTime || '');
      return Number.isFinite(ts) ? ts >= monthStartMs : true;
    }).length;
  } catch {
    return null;
  }
}

/**
 * Checks whether the verified caller has an /admins/{uid} document using their own
 * Firebase ID token via Firestore REST API (zero IAM required).
 */
export async function checkFirestoreAdminGrantViaRest(params: {
  idToken: string;
  uid: string;
  projectId?: string;
  databaseId?: string;
  fetchFn?: typeof fetch;
}): Promise<boolean> {
  const projectId = (params.projectId || getDefaultFirebaseProjectId()).trim();
  const databaseId = (params.databaseId || getDefaultFirestoreDatabaseId()).trim();
  if (!projectId || !databaseId || !params.idToken) return false;

  const fetchFn = params.fetchFn ?? fetch;
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(
    params.uid
  )}`;

  try {
    const res = await fetchFn(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${params.idToken}`,
      },
    });
    return res.ok;
  } catch {
    return false;
  }
}
