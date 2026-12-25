
package com.OfflinPay.Repository;

import com.OfflinPay.Entity.LedgerEntry;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LedgerRepository
        extends JpaRepository<LedgerEntry, Long> {

    List<LedgerEntry> findByPaymentTransaction_Id(Long transactionId);

    List<LedgerEntry> findByAccount_IdOrderByCreatedAtDesc(Long accountId);
}
