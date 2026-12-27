
package com.OfflinPay.Repository;

import com.OfflinPay.Entity.OfflineWalletTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface OfflineWalletTransactionRepository
        extends JpaRepository<OfflineWalletTransaction, Long> {

    List<OfflineWalletTransaction>
    findByOfflineWallet_IdOrderByCreatedAtDesc(Long walletId);

    Optional<OfflineWalletTransaction>
    findByOfflineWallet_IdAndIdempotencyKey(
            Long walletId,
            String idempotencyKey
    );
}
