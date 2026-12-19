package com.OfflinPay.Repository;

import com.OfflinPay.Entity.Account;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AccountRepository extends JpaRepository<Account, Long> {

    //checks whether a user has already account
    boolean existsByUser_Id(Long userId);

    //checks whether this account number exists
    boolean existsByAccountNumber(String accountNumber);

    // retreive account by account number
    Optional<Account> findByAccountNumber(String accountNumber);


}
