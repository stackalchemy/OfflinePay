package com.OfflinPay.Repository;

import com.OfflinPay.Entity.Account;
import com.OfflinPay.Entity.AccountStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

import java.util.Optional;

public interface AccountRepository extends JpaRepository<Account, Long> {

    //checks whether a user has already account
    boolean existsByUser_Id(Long userId);

    //checks whether this account number exists
    boolean existsByAccountNumber(String accountNumber);

    // retreive account by account number
    Optional<Account> findByAccountNumber(String accountNumber);

    // retrieve account by user email
    Optional<Account> findByUser_Email(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Account a WHERE a.id IN :ids ORDER BY a.id")
    List<Account> findAccountsWithLock(@Param("ids") List<Long> accountIds);


    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
              SELECT a FROM Account a
              WHERE a.id =:senderId
              OR a.accountNumber= :receiverAccountNumber
              ORDER BY  a.id
            """)
    List<Account>findPaymentAccountsWithLock(
            @Param("senderId") Long senderId,
            @Param("receiverAccountNumber") String receiverAccountNumber
    );

    long countByStatus(AccountStatus status);
}
