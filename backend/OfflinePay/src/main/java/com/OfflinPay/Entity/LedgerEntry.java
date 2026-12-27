
package com.OfflinPay.Entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "LedgerEntry")
public class LedgerEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long Id;

    // Reference to a normal account-to-account payment
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payment_transaction_id")
    private PaymentTransaction paymentTransaction;

    // Reference to an offline wallet load or withdrawal
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "offline_wallet_transaction_id")
    private OfflineWalletTransaction offlineWalletTransaction;

    // Financial owner: either main account or offline wallet
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "account_id")
    private Account account;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "offline_wallet_id")
    private OfflineWallet offlineWallet;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EntryType entryType;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }

    public LedgerEntry() {
    }

    public Long getId() {
        return Id;
    }

    public void setId(Long id) {
        Id = id;
    }

    public PaymentTransaction getPaymentTransaction() {
        return paymentTransaction;
    }

    public void setPaymentTransaction(PaymentTransaction paymentTransaction) {
        this.paymentTransaction = paymentTransaction;
    }

    public OfflineWalletTransaction getOfflineWalletTransaction() {
        return offlineWalletTransaction;
    }

    public void setOfflineWalletTransaction(
            OfflineWalletTransaction offlineWalletTransaction) {
        this.offlineWalletTransaction = offlineWalletTransaction;
    }

    public Account getAccount() {
        return account;
    }

    public void setAccount(Account account) {
        this.account = account;
    }

    public OfflineWallet getOfflineWallet() {
        return offlineWallet;
    }

    public void setOfflineWallet(OfflineWallet offlineWallet) {
        this.offlineWallet = offlineWallet;
    }

    public EntryType getEntryType() {
        return entryType;
    }

    public void setEntryType(EntryType entryType) {
        this.entryType = entryType;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
