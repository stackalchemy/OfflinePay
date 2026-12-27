package com.OfflinPay.DTO.request;

import jakarta.validation.constraints.NotBlank;

public record SignatureVerificationRequestDTO(

        @NotBlank
        String publicKey,

        @NotBlank
        String signingPayload,

        @NotBlank
        String signature

) {
}