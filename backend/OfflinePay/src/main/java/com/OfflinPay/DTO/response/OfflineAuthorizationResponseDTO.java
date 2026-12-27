
package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.OfflineAuthorization;
import com.OfflinPay.Entity.OfflineAuthorizationStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public class OfflineAuthorizationResponseDTO {

    private String authorizationId;
    private BigDecimal authorizedAmount;
    private BigDecimal remainingAmount;
    private OfflineAuthorizationStatus status;
    private LocalDateTime createdAt;
    private LocalDateTime expiresAt;

    public OfflineAuthorizationResponseDTO(
            String authorizationId,
            BigDecimal authorizedAmount,
            BigDecimal remainingAmount,
            OfflineAuthorizationStatus status,
            LocalDateTime createdAt,
            LocalDateTime expiresAt) {

        this.authorizationId = authorizationId;
        this.authorizedAmount = authorizedAmount;
        this.remainingAmount = remainingAmount;
        this.status = status;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    public static OfflineAuthorizationResponseDTO fromEntity(
            OfflineAuthorization authorization) {

        return new OfflineAuthorizationResponseDTO(
                authorization.getAuthorizationId(),
                authorization.getAuthorizedAmount(),
                authorization.getRemainingAmount(),
                authorization.getStatus(),
                authorization.getCreatedAt(),
                authorization.getExpiresAt()
        );
    }

    public String getAuthorizationId() {
        return authorizationId;
    }

    public BigDecimal getAuthorizedAmount() {
        return authorizedAmount;
    }

    public BigDecimal getRemainingAmount() {
        return remainingAmount;
    }

    public OfflineAuthorizationStatus getStatus() {
        return status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getExpiresAt() {
        return expiresAt;
    }
}
