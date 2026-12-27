
/**
 * Validates the offline payment details.
 */
export function validatePaymentDetails({
                                           senderDeviceIdentifier,
                                           authorizationId,
                                           receiverAccountNumber,
                                           amount,
                                           expiresAt,
                                       }) {
    if (!senderDeviceIdentifier?.trim()) {
        throw new Error("Sender device identifier is required.");
    }

    if (!authorizationId?.trim()) {
        throw new Error("Authorization ID is required.");
    }

    if (!receiverAccountNumber?.trim()) {
        throw new Error("Receiver account number is required.");
    }

    if (
        typeof amount !== "string" ||
        !/^\d+(\.\d{1,2})?$/.test(amount) ||
        Number(amount) <= 0
    ) {
        throw new Error(
            "Amount must be positive with at most two decimal places."
        );
    }

    if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) {
        throw new Error("Payment expiry must be a future timestamp.");
    }
}

/**
 * Creates the unsigned payment packet.
 */
export function createUnsignedPaymentPacket({
                                                senderDeviceIdentifier,
                                                authorizationId,
                                                receiverAccountNumber,
                                                amount,
                                                expiresAt,
                                            }) {
    validatePaymentDetails({
        senderDeviceIdentifier,
        authorizationId,
        receiverAccountNumber,
        amount,
        expiresAt,
    });

    return {
        packetVersion: 1,
        paymentId: crypto.randomUUID(),
        senderDeviceIdentifier,
        authorizationId,
        receiverAccountNumber,
        amount,
        currency: "INR",
        createdAt: Date.now(),
        expiresAt,
    };
}

/**
 * Produces deterministic signing data.
 *
 * Both frontend and backend must use the same
 * field order and serialization format.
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
