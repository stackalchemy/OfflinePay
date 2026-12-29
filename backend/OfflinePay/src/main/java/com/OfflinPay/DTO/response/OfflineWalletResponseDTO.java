package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.OfflineWallet;
import com.OfflinPay.Entity.OfflineWalletStatus;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public class OfflineWalletResponseDTO {

    private Long walletId;
    private BigDecimal balance;
    private BigDecimal reservedBalance;
    private BigDecimal availableBalance;
    private OfflineWalletStatus status;
    private LocalDateTime createdAt;

    public OfflineWalletResponseDTO(
            Long walletId,
            BigDecimal balance,
            OfflineWalletStatus status,
            LocalDateTime createdAt) {

        this(walletId, balance, BigDecimal.ZERO, balance, status, createdAt);
    }

    public OfflineWalletResponseDTO(
            Long walletId,
            BigDecimal balance,
            BigDecimal reservedBalance,
            BigDecimal availableBalance,
            OfflineWalletStatus status,
            LocalDateTime createdAt) {

        this.walletId = walletId;
        this.balance = balance;
        this.reservedBalance = reservedBalance;
        this.availableBalance = availableBalance;
        this.status = status;
        this.createdAt = createdAt;
    }

    public static OfflineWalletResponseDTO fromEntity(OfflineWallet wallet) {
        if (wallet == null) {
            throw new IllegalArgumentException("Offline wallet is required");
        }

        BigDecimal balance = wallet.getBalance();
        BigDecimal reservedBalance = wallet.getReservedBalance();

        if (balance == null || reservedBalance == null) {
            throw new IllegalStateException("Wallet balance state is incomplete");
        }

        if (reservedBalance.compareTo(BigDecimal.ZERO) < 0
                || reservedBalance.compareTo(balance) > 0) {
            throw new IllegalStateException("Invalid wallet reserved balance state");
        }

        BigDecimal availableBalance = balance.subtract(reservedBalance);

        return new OfflineWalletResponseDTO(
                wallet.getId(),
                balance,
                reservedBalance,
                availableBalance,
                wallet.getStatus(),
                wallet.getCreatedAt()
        );
    }

    public Long getWalletId() {
        return walletId;
    }

    public BigDecimal getBalance() {
        return balance;
    }

    public BigDecimal getReservedBalance() {
        return reservedBalance;
    }

    public BigDecimal getAvailableBalance() {
        return availableBalance;
    }

    public OfflineWalletStatus getStatus() {
        return status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
