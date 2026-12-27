
package com.OfflinPay.DTO.response;

public record OfflinePaymentVerificationResponseDTO(
        boolean verified,
        String paymentId,
        String message
) {
}
