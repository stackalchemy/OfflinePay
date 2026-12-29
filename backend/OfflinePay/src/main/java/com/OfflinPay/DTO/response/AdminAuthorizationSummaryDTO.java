package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.OfflineAuthorizationStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record AdminAuthorizationSummaryDTO(
        String authorizationId,
        String deviceIdentifier,
        Long ownerId,
        String ownerEmail,
        BigDecimal authorizedAmount,
        BigDecimal remainingAmount,
        OfflineAuthorizationStatus status,
        LocalDateTime createdAt,
        LocalDateTime expiresAt
) {
}
