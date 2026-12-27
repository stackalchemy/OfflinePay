
package com.OfflinPay.Util;

import tools.jackson.databind.node.ObjectNode;
import tools.jackson.databind.json.JsonMapper;

public final class PaymentSigningPayload {

    private static final JsonMapper JSON_MAPPER =
            JsonMapper.builder().build();

    private PaymentSigningPayload() {
    }

    public static String create(
            int packetVersion,
            String paymentId,
            String senderDeviceIdentifier,
            String authorizationId,
            String receiverAccountNumber,
            String amount,
            String currency,
            long createdAt,
            long expiresAt
    ) {

        ObjectNode payload = JSON_MAPPER.createObjectNode();

        payload.put("packetVersion", packetVersion);
        payload.put("paymentId", paymentId);
        payload.put("senderDeviceIdentifier", senderDeviceIdentifier);
        payload.put("authorizationId", authorizationId);
        payload.put("receiverAccountNumber", receiverAccountNumber);
        payload.put("amount", amount);
        payload.put("currency", currency);
        payload.put("createdAt", createdAt);
        payload.put("expiresAt", expiresAt);

        return payload.toString();
    }
}
