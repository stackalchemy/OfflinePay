import {
  createUnsignedPaymentPacket,
  createSigningPayload,
} from './paymentPacket';

/**
 * Generates an ECDSA P-256 device key pair using the Web Crypto API.
 * - Private key is NON-EXTRACTABLE (cannot be exported or read from JS).
 * - Public key is exportable in JWK format for backend registration.
 */
export async function generateDeviceKeyPair() {
  if (!window.crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable. Use HTTPS or localhost.');
  }

  return window.crypto.subtle.generateKey(
    {
      name: 'ECDSA',
      namedCurve: 'P-256',
    },
    false,
    ['sign', 'verify']
  );
}

export async function signData(privateKey, data) {
  const encoded = new TextEncoder().encode(data);
  return window.crypto.subtle.sign(
    {
      name: 'ECDSA',
      hash: 'SHA-256',
    },
    privateKey,
    encoded
  );
}

export async function verifySignature(publicKey, data, signatureBytes) {
  const encoded = new TextEncoder().encode(data);
  return window.crypto.subtle.verify(
    {
      name: 'ECDSA',
      hash: 'SHA-256',
    },
    publicKey,
    signatureBytes,
    encoded
  );
}

export function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

export function base64ToUint8Array(base64) {
  const clean = String(base64).trim();
  const binary = window.atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// Aliases matching existing backend-integrated frontend naming
export const signatureToBase64 = arrayBufferToBase64;
export const base64ToSignature = base64ToUint8Array;

export async function createSignedPaymentPacket(paymentDetails, privateKey) {
  if (!privateKey) {
    throw new Error('Device private key is missing. Register this device first.');
  }
  const unsignedPacket = createUnsignedPaymentPacket(paymentDetails);
  const signingData = createSigningPayload(unsignedPacket);
  const signature = await signData(privateKey, signingData);

  return {
    ...unsignedPacket,
    signature: arrayBufferToBase64(signature),
  };
}

export async function verifySignedPaymentPacket(packet, publicKey) {
  if (!packet || typeof packet.signature !== 'string' || !publicKey) {
    return false;
  }
  const { signature, ...unsignedPacket } = packet;
  const signingData = createSigningPayload(unsignedPacket);
  let signatureBytes;
  try {
    signatureBytes = base64ToUint8Array(signature);
  } catch {
    return false;
  }
  return verifySignature(publicKey, signingData, signatureBytes);
}

/**
 * Exports ONLY the public key as a JSON-stringified JWK.
 * Rejects any JWK containing private component `d`.
 */
export async function exportDevicePublicKey(publicKey) {
  if (!publicKey) {
    throw new Error('Device public key is missing.');
  }

  const jwk = await window.crypto.subtle.exportKey('jwk', publicKey);

  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y || jwk.d) {
    throw new Error('Invalid ECDSA P-256 public key format.');
  }

  return JSON.stringify(jwk);
}

export async function importPublicKeyFromJwk(publicKeyInput) {
  let jwk;
  try {
    jwk = typeof publicKeyInput === 'string' ? JSON.parse(publicKeyInput) : publicKeyInput;
  } catch {
    throw new Error('Public key is not valid JSON.');
  }

  if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y || jwk.d) {
    throw new Error('Invalid ECDSA P-256 public key JWK.');
  }

  return window.crypto.subtle.importKey(
    'jwk',
    jwk,
    {
      name: 'ECDSA',
      namedCurve: 'P-256',
    },
    false,
    ['verify']
  );
}

export async function sha256Hex(input) {
  const text = typeof input === 'string' ? input : JSON.stringify(input);
  const encoded = new TextEncoder().encode(text);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function getPublicKeyFingerprint(publicKey) {
  try {
    const jwkJson = typeof publicKey === 'string' ? publicKey : await exportDevicePublicKey(publicKey);
    const hex = await sha256Hex(jwkJson);
    return hex.slice(0, 16).toUpperCase().match(/.{1,4}/g).join(':');
  } catch {
    return 'Unavailable';
  }
}
