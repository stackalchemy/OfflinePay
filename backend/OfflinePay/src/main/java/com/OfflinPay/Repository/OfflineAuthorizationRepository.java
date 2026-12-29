
package com.OfflinPay.Repository;

import com.OfflinPay.Entity.OfflineAuthorization;
import com.OfflinPay.Entity.OfflineAuthorizationStatus;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface OfflineAuthorizationRepository
        extends JpaRepository<OfflineAuthorization, Long> {

    Optional<OfflineAuthorization> findByAuthorizationId(
            String authorizationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT a FROM OfflineAuthorization a
            WHERE a.authorizationId = :authorizationId
            """)
    Optional<OfflineAuthorization> findByAuthorizationIdWithLock(
            @Param("authorizationId") String authorizationId);

    List<OfflineAuthorization> findByOfflineWalletId(Long walletId);

    List<OfflineAuthorization> findByOfflineWalletIdAndStatus(
            Long walletId,
            OfflineAuthorizationStatus status);

    List<OfflineAuthorization> findByStatusAndExpiresAtLessThanEqual(
            OfflineAuthorizationStatus status,
            LocalDateTime expiresAt
    );

    List<OfflineAuthorization> findByDeviceIdAndStatus(Long id, OfflineAuthorizationStatus offlineAuthorizationStatus);

    long countByStatus(OfflineAuthorizationStatus status);

    @Query(
            value = """
                    SELECT a FROM OfflineAuthorization a
                    JOIN FETCH a.offlineWallet w
                    JOIN FETCH w.account acc
                    JOIN FETCH acc.user u
                    LEFT JOIN FETCH a.device d
                    ORDER BY a.createdAt DESC
                    """,
            countQuery = "SELECT COUNT(a) FROM OfflineAuthorization a"
    )
    Page<OfflineAuthorization> findAllWithDetails(Pageable pageable);
}
