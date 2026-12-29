package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.OfflineAuthorization;
import com.OfflinPay.Entity.OfflineAuthorizationStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public class OfflineAuthorizationResponseDTO {

    private String authorizationId;
    private String deviceIdentifier;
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

        this(authorizationId, null, authorizedAmount, remainingAmount, status, createdAt, expiresAt);
    }

    public OfflineAuthorizationResponseDTO(
            String authorizationId,
            String deviceIdentifier,
            BigDecimal authorizedAmount,
            BigDecimal remainingAmount,
            OfflineAuthorizationStatus status,
            LocalDateTime createdAt,
            LocalDateTime expiresAt) {

        this.authorizationId = authorizationId;
        this.deviceIdentifier = deviceIdentifier;
        this.authorizedAmount = authorizedAmount;
        this.remainingAmount = remainingAmount;
        this.status = status;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    public static OfflineAuthorizationResponseDTO fromEntity(
            OfflineAuthorization authorization) {

        String deviceIdentifier = authorization.getDevice() != null
                ? authorization.getDevice().getDeviceIdentifier()
                : null;

        return new OfflineAuthorizationResponseDTO(
                authorization.getAuthorizationId(),
                deviceIdentifier,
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

    public String getDeviceIdentifier() {
        return deviceIdentifier;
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
