/**
 * OfflinePay Payment Packet Module
 *
 * CRITICAL BACKEND COMPATIBILITY:
 * Field names, field order, types, and JSON.stringify serialization
 * match the existing OfflinePay Spring Boot implementation and
 * C:\Users\risha\OfflinePay\frontend\src\utils\paymentPacket.js exactly.
 *
 * Expected packet fields:
 * - packetVersion (number: 1)
 * - paymentId (string UUID)
 * - senderDeviceIdentifier (string)
 * - authorizationId (string)
 * - receiverAccountNumber (string)
 * - amount (string matching /^\d+(\.\d{1,2})?$/)
 * - currency (string: "INR")
 * - createdAt (epoch ms safe integer)
 * - expiresAt (epoch ms safe integer)
 * - signature (Base64 ECDSA P-256 SHA-256 signature)
 */

export const PACKET_VERSION = 1;
export const DEFAULT_CURRENCY = 'INR';

export function validatePaymentDetails({
  senderDeviceIdentifier,
  authorizationId,
  receiverAccountNumber,
  amount,
  expiresAt,
}) {
  if (!senderDeviceIdentifier || typeof senderDeviceIdentifier !== 'string' || !senderDeviceIdentifier.trim()) {
    throw new Error('Sender device identifier is required.');
  }

  if (!authorizationId || typeof authorizationId !== 'string' || !authorizationId.trim()) {
    throw new Error('Authorization ID is required.');
  }

  if (!receiverAccountNumber || typeof receiverAccountNumber !== 'string' || !receiverAccountNumber.trim()) {
    throw new Error('Receiver account number is required.');
  }

  if (
    typeof amount !== 'string' ||
    !/^\d+(\.\d{1,2})?$/.test(amount) ||
    Number(amount) <= 0
  ) {
    throw new Error('Amount must be positive with at most two decimal places.');
  }

  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) {
    throw new Error('Payment expiry must be a future timestamp.');
  }
}

export function createUnsignedPaymentPacket({
  senderDeviceIdentifier,
  authorizationId,
  receiverAccountNumber,
  amount,
  expiresAt,
  currency = DEFAULT_CURRENCY,
}) {
  validatePaymentDetails({
    senderDeviceIdentifier,
    authorizationId,
    receiverAccountNumber,
    amount,
    expiresAt,
  });

  const paymentId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
          const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15) >> 0;
          const v = c === 'x' ? r : (r & 0x3) | 0x8;
          return v.toString(16);
        });

  return {
    packetVersion: PACKET_VERSION,
    paymentId,
    senderDeviceIdentifier: senderDeviceIdentifier.trim(),
    authorizationId: authorizationId.trim(),
    receiverAccountNumber: receiverAccountNumber.trim(),
    amount,
    currency,
    createdAt: Date.now(),
    expiresAt,
  };
}

/**
 * Produces deterministic signing payload matching backend field order & serialization.
 * Do NOT change key ordering or formatting.
 */
export function createSigningPayload(packet) {
  const {
    packetVersion,
    paymentId,
    senderDeviceIdentifier,
    authorizationId,
    receiverAccountNumber,
    amount,
    currency,
    createdAt,
    expiresAt,
  } = packet;

  return JSON.stringify({
    packetVersion,
    paymentId,
    senderDeviceIdentifier,
    authorizationId,
    receiverAccountNumber,
    amount,
    currency,
    createdAt,
    expiresAt,
  });
}

/**
 * Validates the structure of a decoded incoming signed payment packet.
 * Returns { valid: boolean, errors: string[], isExpired: boolean }
 */
export function validateSignedPacketStructure(packet) {
  const errors = [];

  if (!packet || typeof packet !== 'object' || Array.isArray(packet)) {
    return { valid: false, errors: ['Packet must be a valid JSON object.'], isExpired: false };
  }

  if (packet.packetVersion !== PACKET_VERSION) {
    errors.push(`Unsupported packetVersion: expected ${PACKET_VERSION}, got ${String(packet.packetVersion)}.`);
  }
  if (typeof packet.paymentId !== 'string' || !packet.paymentId.trim()) {
    errors.push('Missing or invalid paymentId.');
  }
  if (typeof packet.senderDeviceIdentifier !== 'string' || !packet.senderDeviceIdentifier.trim()) {
    errors.push('Missing or invalid senderDeviceIdentifier.');
  }
  if (typeof packet.authorizationId !== 'string' || !packet.authorizationId.trim()) {
    errors.push('Missing or invalid authorizationId.');
  }
  if (typeof packet.receiverAccountNumber !== 'string' || !packet.receiverAccountNumber.trim()) {
    errors.push('Missing or invalid receiverAccountNumber.');
  }
  if (typeof packet.amount !== 'string' || !/^\d+(\.\d{1,2})?$/.test(packet.amount) || Number(packet.amount) <= 0) {
    errors.push('Missing or invalid amount string (expected positive decimal with up to 2 places).');
  }
  if (typeof packet.currency !== 'string' || !packet.currency.trim()) {
    errors.push('Missing or invalid currency.');
  }
  if (!Number.isSafeInteger(packet.createdAt)) {
    errors.push('Missing or invalid createdAt epoch timestamp.');
  }
  if (!Number.isSafeInteger(packet.expiresAt)) {
    errors.push('Missing or invalid expiresAt epoch timestamp.');
  }
  if (typeof packet.signature !== 'string' || !packet.signature.trim()) {
    errors.push('Missing digital signature.');
  }

  const isExpired = Number.isSafeInteger(packet.expiresAt) ? packet.expiresAt <= Date.now() : false;

  return {
    valid: errors.length === 0,
    errors,
    isExpired,
  };
}
