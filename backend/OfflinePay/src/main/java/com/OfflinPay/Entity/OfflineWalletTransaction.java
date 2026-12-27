
package com.OfflinPay.Entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(
        name = "offline_wallet_transactions",
        uniqueConstraints = {
                @UniqueConstraint(
                        name = "uk_wallet_idempotency",
                        columnNames = {"offline_wallet_id", "idempotency_key"}
                )
        }
)
public class OfflineWalletTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "offline_wallet_id", nullable = false)
    private OfflineWallet offlineWallet;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private OfflineWalletTransactionType transactionType;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private OfflineWalletTransactionStatus status;

    @Column(nullable = false, unique = true)
    private String reference;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "idempotency_key", length = 100)
    private String idempotencyKey;

    public OfflineWalletTransaction() {
    }

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public OfflineWallet getOfflineWallet() {
        return offlineWallet;
    }

    public void setOfflineWallet(OfflineWallet offlineWallet) {
        this.offlineWallet = offlineWallet;
    }

    public OfflineWalletTransactionType getTransactionType() {
        return transactionType;
    }

    public void setTransactionType(
            OfflineWalletTransactionType transactionType) {
        this.transactionType = transactionType;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public OfflineWalletTransactionStatus getStatus() {
        return status;
    }

    public void setStatus(OfflineWalletTransactionStatus status) {
        this.status = status;
    }

    public String getReference() {
        return reference;
    }

    public void setReference(String reference) {
        this.reference = reference;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public String getIdempotencyKey() {
        return idempotencyKey;
    }

    public void setIdempotencyKey(String idempotencyKey) {
        this.idempotencyKey = idempotencyKey;
    }
}
