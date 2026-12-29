import { axiosClient } from './axiosClient';

/**
 * Offline Payment Verification & Settlement API — Confirmed Spring Boot Endpoints
 *
 * - POST /offline-payments/verify-signature -> SignatureVerificationResponseDTO { valid, message }
 * - POST /offline-payments/verify           -> OfflinePaymentVerificationResponseDTO { verified, paymentId, message }
 * - POST /offline-payments/sync             -> { packet } -> OfflinePaymentSyncResponseDTO { paymentId, transactionReference, status, message }
 * - GET  /payments/me?page=0&size=20        -> Page<TransactionHistoryResponseDTO> (sender & receiver history)
 */
export const PAYMENT_API_STATUS = {
  confirmed: true,
  note: 'Integrated with /api/v1/offline-payments/{verify-signature,verify,sync} and GET /api/v1/payments/me.',
};

/**
 * Extracts ONLY the exact OfflinePaymentPacketDTO fields without mutating
 * values, key ordering, signature encoding, or paymentId.
 */
export function toPaymentPacketDto(packet) {
  if (!packet || typeof packet !== 'object') {
    throw new Error('A valid signed payment packet is required.');
  }
  return {
    packetVersion: packet.packetVersion,
    paymentId: packet.paymentId,
    senderDeviceIdentifier: packet.senderDeviceIdentifier,
    authorizationId: packet.authorizationId,
    receiverAccountNumber: packet.receiverAccountNumber,
    amount: String(packet.amount),
    currency: packet.currency,
    createdAt: packet.createdAt,
    expiresAt: packet.expiresAt,
    signature: packet.signature,
  };
}

export const paymentApi = {
  async verifySignature({ publicKey, signingPayload, signature }) {
    const response = await axiosClient.post('/offline-payments/verify-signature', {
      publicKey,
      signingPayload,
      signature,
    });
    return {
      valid: Boolean(response.data?.valid),
      message: response.data?.message || '',
    };
  },

  async verifyPaymentPacket(packet) {
    const response = await axiosClient.post(
      '/offline-payments/verify',
      toPaymentPacketDto(packet)
    );
    return {
      verified: Boolean(response.data?.verified),
      paymentId: response.data?.paymentId ?? packet.paymentId,
      message: response.data?.message || '',
    };
  },

  async syncPaymentPacket(packet) {
    const response = await axiosClient.post('/offline-payments/sync', {
      packet: toPaymentPacketDto(packet),
    });
    const data = response.data || {};
    return {
      paymentId: data.paymentId ?? packet.paymentId,
      transactionReference: data.transactionReference ?? null,
      status: data.status ?? null,
      message: data.message || '',
    };
  },

  // Preserved alias for clarity
  submitSignedPacket(packet) {
    return this.syncPaymentPacket(packet);
  },

  async getMyPaymentHistory({ page = 0, size = 20 } = {}) {
    const response = await axiosClient.get('/payments/me', {
      params: { page, size },
    });
    const data = response.data || {};
    const content = Array.isArray(data.content) ? data.content : [];
    return {
      content: content.map((tx) => ({
        transactionId: tx.transactionId ?? null,
        transactionReference: tx.transactionReference ?? null,
        paymentId: tx.paymentId ?? tx.idempotencyKey ?? null,
        idempotencyKey: tx.idempotencyKey ?? tx.paymentId ?? null,
        senderAccountId: tx.senderAccountId ?? null,
        senderAccountNumber: tx.senderAccountNumber ?? null,
        receiverAccountId: tx.receiverAccountId ?? null,
        receiverAccountNumber: tx.receiverAccountNumber ?? null,
        amount: tx.amount !== null && tx.amount !== undefined ? Number(tx.amount) : null,
        status: tx.status ?? null,
        createdAt: tx.createdAt ?? null,
        completedAt: tx.completedAt ?? null,
      })),
      totalElements: Number(data.totalElements ?? content.length),
      totalPages: Number(data.totalPages ?? 1),
      number: Number(data.number ?? page),
      size: Number(data.size ?? size),
    };
  },
};
