package com.OfflinPay.DTO.response;

public record SignatureVerificationResponseDTO(
        boolean valid,
        String message
) {
}