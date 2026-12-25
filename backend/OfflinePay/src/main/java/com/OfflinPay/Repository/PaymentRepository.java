package com.OfflinPay.Repository;


import com.OfflinPay.Entity.Account;
import com.OfflinPay.Entity.PaymentTransaction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PaymentRepository extends JpaRepository<PaymentTransaction, Long> {

    Optional<PaymentTransaction> findByTransactionReference(String transactionReference);

    Page<PaymentTransaction> findBySenderAccount_IdOrReceiverAccount_Id(
            Long senderId,
            Long receiverId,
            Pageable pageable
    );

    Optional<PaymentTransaction> findByIdempotencyKey(String idempotencyKey);



}


