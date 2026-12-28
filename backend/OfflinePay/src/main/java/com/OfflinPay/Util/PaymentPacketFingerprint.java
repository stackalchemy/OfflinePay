
package com.OfflinPay.Util;

import com.OfflinPay.DTO.request.OfflinePaymentPacketDTO;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

public final class PaymentPacketFingerprint {

    private PaymentPacketFingerprint() {
    }

    public static String calculate(OfflinePaymentPacketDTO packet) {

        String signingPayload = PaymentSigningPayload.create(
                packet.packetVersion(),
                packet.paymentId(),
                packet.senderDeviceIdentifier(),
                packet.authorizationId(),
                packet.receiverAccountNumber(),
                packet.amount(),
                packet.currency(),
                packet.createdAt(),
                packet.expiresAt()
        );

        // Include the signature as well as the canonical payload.
        String fingerprintInput =
                signingPayload + "\n" + packet.signature();

        try {
            MessageDigest digest =
                    MessageDigest.getInstance("SHA-256");

            byte[] hash = digest.digest(
                    fingerprintInput.getBytes(StandardCharsets.UTF_8)
            );

            return HexFormat.of().formatHex(hash);

        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(
                    "SHA-256 algorithm is unavailable",
                    exception
            );
        }
    }
}
