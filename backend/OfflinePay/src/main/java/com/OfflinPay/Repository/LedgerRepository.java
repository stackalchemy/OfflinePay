package com.OfflinPay.Repository;

import com.OfflinPay.Entity.LedgerEntry;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LedgerRepository extends JpaRepository<LedgerEntry, Long> {

    // Normal payment ledger entries
    List<LedgerEntry> findByPaymentTransaction_Id(Long transactionId);

    // Main account ledger history
    List<LedgerEntry> findByAccount_IdOrderByCreatedAtDesc(Long accountId);

    // Offline wallet transaction ledger entries
    List<LedgerEntry> findByOfflineWalletTransaction_Id(Long transactionId);

    // Offline wallet ledger history
    List<LedgerEntry> findByOfflineWallet_IdOrderByCreatedAtDesc(Long walletId);
}