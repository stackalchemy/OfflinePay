
package com.OfflinPay.DTO.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record OfflinePaymentPacketDTO(

        @NotNull
        @Positive
        Integer packetVersion,

        @NotBlank
        String paymentId,

        @NotBlank
        String senderDeviceIdentifier,

        @NotBlank
        String authorizationId,

        @NotBlank
        String receiverAccountNumber,

        @NotBlank
        String amount,

        @NotBlank
        String currency,

        @NotNull
        Long createdAt,

        @NotNull
        Long expiresAt,

        @NotBlank
        String signature

) {
}
