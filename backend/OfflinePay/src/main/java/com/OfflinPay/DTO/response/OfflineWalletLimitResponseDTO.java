package com.OfflinPay.DTO.response;

import java.math.BigDecimal;

public class OfflineWalletLimitResponseDTO {

    private BigDecimal currentBalance;
    private BigDecimal maxBalance;
    private BigDecimal maxTransactionAmount;

    public OfflineWalletLimitResponseDTO(
            BigDecimal currentBalance,
            BigDecimal maxBalance,
            BigDecimal maxTransactionAmount) {

        this.currentBalance = currentBalance;
        this.maxBalance = maxBalance;
        this.maxTransactionAmount = maxTransactionAmount;
    }

    public BigDecimal getCurrentBalance() {
        return currentBalance;
    }

    public BigDecimal getMaxBalance() {
        return maxBalance;
    }

    public BigDecimal getMaxTransactionAmount() {
        return maxTransactionAmount;
    }
}