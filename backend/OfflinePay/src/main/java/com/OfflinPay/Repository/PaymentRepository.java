package com.OfflinPay.Repository;


import com.OfflinPay.Entity.Account;
import com.OfflinPay.Entity.PaymentTransaction;
import com.OfflinPay.Entity.TransactionStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;

public interface PaymentRepository extends JpaRepository<PaymentTransaction, Long> {

    Optional<PaymentTransaction> findByTransactionReference(String transactionReference);

    Page<PaymentTransaction> findBySenderAccount_IdOrReceiverAccount_Id(
            Long senderId,
            Long receiverId,
            Pageable pageable
    );

    Optional<PaymentTransaction> findByIdempotencyKey(String idempotencyKey);

    boolean existsByIdempotencyKey(String idempotencyKey);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
       SELECT p FROM PaymentTransaction p
       WHERE p.idempotencyKey = :idempotencyKey
       """)
    Optional<PaymentTransaction> findByIdempotencyKeyWithLock(
            @Param("idempotencyKey") String idempotencyKey);

    long countByStatus(TransactionStatus status);

    Page<PaymentTransaction> findAllByOrderByCreatedAtDesc(Pageable pageable);
}


