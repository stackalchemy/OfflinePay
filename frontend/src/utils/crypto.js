/**
 * Browser Web Crypto API helpers for OfflinePay.
 * Used strictly for non-secret client-side unique identifiers, idempotency keys,
 * and SHA-256 integrity digests of payment envelopes / QR payloads.
 * Never used to store passwords, PINs, or auth tokens.
 */

export function generateUniqueId(prefix = 'TXN') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().toUpperCase()}`;
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${hex.toUpperCase()}`;
}

export function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return generateUniqueId('IDEMP').toLowerCase();
}

export async function sha256Hex(input) {
  const text = typeof input === 'string' ? input : JSON.stringify(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Minimal deterministic fallback only if subtle crypto is unavailable in an insecure context
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
