import { sha256Hex, generateUniqueId } from './crypto';
import { PHONE_REGEX, validatePaymentForm } from './validators';

export const QR_SCHEMA_VERSION = '1.0';
export const QR_APP_TAG = 'OFFLINEPAY_QR';

/**
 * Builds a structured, versioned QR payment request payload.
 * Security rule: NEVER include passwords, tokens, or sensitive personal data.
 */
export async function buildPaymentQrPayload({
  payeeName,
  payeePhone,
  payeeHandle,
  amount,
  note,
}) {
  const core = {
    app: QR_APP_TAG,
    v: QR_SCHEMA_VERSION,
    type: 'PAYMENT_REQUEST',
    requestId: generateUniqueId('QR'),
    payeeName: (payeeName || 'OfflinePay User').trim(),
    payeePhone: (payeePhone || '').trim(),
    payeeHandle: (payeeHandle || '').trim(),
    amount: amount ? Number(Number(amount).toFixed(2)) : null,
    currency: 'INR',
    note: (note || '').trim(),
    issuedAt: new Date().toISOString(),
  };

  const digest = await sha256Hex({
    app: core.app,
    v: core.v,
    requestId: core.requestId,
    payeePhone: core.payeePhone,
    payeeHandle: core.payeeHandle,
    amount: core.amount,
    issuedAt: core.issuedAt,
  });

  return JSON.stringify({ ...core, digest: digest.slice(0, 24) });
}

/**
 * Parses and validates a scanned or uploaded QR payload.
 * Supports OfflinePay structured JSON v1.0 as well as standard upi://pay URIs.
 */
export async function parseAndValidateQrPayload(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('QR code is empty or unreadable.');
  }

  const trimmed = rawText.trim();

  // Support standard UPI QR strings (upi://pay?pa=...&pn=...&am=...&tn=...)
  if (trimmed.toLowerCase().startsWith('upi://pay')) {
    let url;
    try {
      url = new URL(trimmed);
    } catch {
      throw new Error('Malformed UPI QR URI.');
    }
    const pa = url.searchParams.get('pa') || '';
    const pn = url.searchParams.get('pn') || 'UPI Recipient';
    const am = url.searchParams.get('am');
    const tn = url.searchParams.get('tn') || '';

    if (!pa) {
      throw new Error('UPI QR code is missing recipient address (pa).');
    }

    return {
      format: 'UPI_URI',
      version: '1.0',
      requestId: generateUniqueId('UPI'),
      payeeName: pn,
      payeePhone: PHONE_REGEX.test(pa.split('@')[0]) ? pa.split('@')[0] : '',
      payeeHandle: pa,
      amount: am && !Number.isNaN(Number(am)) ? Number(am) : null,
      note: tn,
      verifiedIntegrity: true,
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Unsupported QR code format. Scan an OfflinePay or UPI QR code.');
  }

  if (parsed.app !== QR_APP_TAG || parsed.type !== 'PAYMENT_REQUEST') {
    throw new Error('This QR code is not a valid OfflinePay payment request.');
  }

  if (parsed.v !== QR_SCHEMA_VERSION) {
    throw new Error(`Unsupported QR payload version (${parsed.v || 'unknown'}).`);
  }

  const receiver = parsed.payeePhone || parsed.payeeHandle;
  const checkErrors = validatePaymentForm({
    receiver,
    amount: parsed.amount ?? 1,
    note: parsed.note || '',
  });
  if (checkErrors.receiver) {
    throw new Error('QR payload contains an invalid recipient identifier.');
  }

  const expectedDigest = await sha256Hex({
    app: parsed.app,
    v: parsed.v,
    requestId: parsed.requestId,
    payeePhone: parsed.payeePhone || '',
    payeeHandle: parsed.payeeHandle || '',
    amount: parsed.amount ?? null,
    issuedAt: parsed.issuedAt,
  });

  const digestMatches = parsed.digest === expectedDigest.slice(0, 24);
  if (!digestMatches) {
    throw new Error('QR integrity check failed — payload may have been altered.');
  }

  return {
    format: 'OFFLINEPAY_V1',
    version: parsed.v,
    requestId: parsed.requestId,
    payeeName: parsed.payeeName || 'OfflinePay Recipient',
    payeePhone: parsed.payeePhone || '',
    payeeHandle: parsed.payeeHandle || '',
    amount: parsed.amount ? Number(parsed.amount) : null,
    note: parsed.note || '',
    issuedAt: parsed.issuedAt,
    verifiedIntegrity: true,
  };
}
