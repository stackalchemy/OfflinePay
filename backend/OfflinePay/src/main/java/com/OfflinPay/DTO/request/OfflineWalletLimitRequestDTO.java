package com.OfflinPay.DTO.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public class OfflineWalletLimitRequestDTO {

    @NotNull(message = "Maximum wallet balance is required")
    @DecimalMin(value = "0.01", message = "Maximum wallet balance must be positive")
    @Digits(integer = 17, fraction = 2)
    private BigDecimal maxBalance;

    @NotNull(message = "Maximum transaction amount is required")
    @DecimalMin(value = "0.01", message = "Maximum transaction amount must be positive")
    @Digits(integer = 17, fraction = 2)
    private BigDecimal maxTransactionAmount;

    public BigDecimal getMaxBalance() {
        return maxBalance;
    }

    public void setMaxBalance(BigDecimal maxBalance) {
        this.maxBalance = maxBalance;
    }

    public BigDecimal getMaxTransactionAmount() {
        return maxTransactionAmount;
    }

    public void setMaxTransactionAmount(BigDecimal maxTransactionAmount) {
        this.maxTransactionAmount = maxTransactionAmount;
    }
}