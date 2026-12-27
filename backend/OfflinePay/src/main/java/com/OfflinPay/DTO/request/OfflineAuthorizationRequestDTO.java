
package com.OfflinPay.DTO.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public class OfflineAuthorizationRequestDTO {

    @NotNull(message = "Authorization amount is required")
    @DecimalMin(
            value = "0.01",
            message = "Authorization amount must be positive"
    )
    @Digits(integer = 17, fraction = 2)
    private BigDecimal amount;

    @NotNull(message = "Expiry date is required")
    @Future(message = "Expiry must be in the future")
    private LocalDateTime expiresAt;

    @NotBlank(message = "Device identifier is required")
    @Size(max = 100, message = "Device identifier is too long")
    private String deviceIdentifier;

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public LocalDateTime getExpiresAt() {
        return expiresAt;
    }

    public void setExpiresAt(LocalDateTime expiresAt) {
        this.expiresAt = expiresAt;
    }

    public String getDeviceIdentifier() {
        return deviceIdentifier;
    }

    public void setDeviceIdentifier(String deviceIdentifier) {
        this.deviceIdentifier = deviceIdentifier;
    }
}
