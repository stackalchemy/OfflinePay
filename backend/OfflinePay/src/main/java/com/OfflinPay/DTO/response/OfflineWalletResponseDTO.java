
package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.OfflineWalletStatus;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public class OfflineWalletResponseDTO {

    private Long walletId;
    private BigDecimal balance;
    private OfflineWalletStatus status;
    private LocalDateTime createdAt;

    public OfflineWalletResponseDTO(
            Long walletId,
            BigDecimal balance,
            OfflineWalletStatus status,
            LocalDateTime createdAt) {

        this.walletId = walletId;
        this.balance = balance;
        this.status = status;
        this.createdAt = createdAt;
    }

    public Long getWalletId() {
        return walletId;
    }

    public BigDecimal getBalance() {
        return balance;
    }

    public OfflineWalletStatus getStatus() {
        return status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
