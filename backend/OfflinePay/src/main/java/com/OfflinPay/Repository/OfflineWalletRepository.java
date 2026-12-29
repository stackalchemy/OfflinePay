
package com.OfflinPay.Repository;

import com.OfflinPay.Entity.OfflineWallet;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface OfflineWalletRepository
        extends JpaRepository<OfflineWallet, Long> {

    Optional<OfflineWallet> findByAccount_Id(Long accountId);

    boolean existsByAccount_Id(Long accountId);

    List<OfflineWallet> findByAccount_IdIn(Collection<Long> accountIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
       SELECT w FROM OfflineWallet w
       WHERE w.account.id = :accountId
       """)
    Optional<OfflineWallet> findByAccountIdWithLock(
            @Param("accountId") Long accountId
    );

    @Query("SELECT COALESCE(SUM(w.balance), 0) FROM OfflineWallet w")
    BigDecimal sumTotalBalance();

    @Query("SELECT COALESCE(SUM(w.reservedBalance), 0) FROM OfflineWallet w")
    BigDecimal sumTotalReservedBalance();
}
