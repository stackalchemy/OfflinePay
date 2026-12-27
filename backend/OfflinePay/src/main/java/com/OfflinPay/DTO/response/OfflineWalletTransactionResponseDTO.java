
package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.OfflineWalletTransactionStatus;
import com.OfflinPay.Entity.OfflineWalletTransactionType;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public class OfflineWalletTransactionResponseDTO {

    private Long transactionId;
    private String reference;
    private OfflineWalletTransactionType transactionType;
    private BigDecimal amount;
    private OfflineWalletTransactionStatus status;
    private LocalDateTime createdAt;

    public OfflineWalletTransactionResponseDTO(
            Long transactionId,
            String reference,
            OfflineWalletTransactionType transactionType,
            BigDecimal amount,
            OfflineWalletTransactionStatus status,
            LocalDateTime createdAt) {

        this.transactionId = transactionId;
        this.reference = reference;
        this.transactionType = transactionType;
        this.amount = amount;
        this.status = status;
        this.createdAt = createdAt;
    }

    public Long getTransactionId() {
        return transactionId;
    }

    public String getReference() {
        return reference;
    }

    public OfflineWalletTransactionType getTransactionType() {
        return transactionType;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public OfflineWalletTransactionStatus getStatus() {
        return status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
