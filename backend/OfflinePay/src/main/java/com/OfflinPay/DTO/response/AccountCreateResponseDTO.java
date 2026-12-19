package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.AccountStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public class AccountCreateResponseDTO {

    private Long Id;

    private String accountNumber;

    private BigDecimal balance;

    private AccountStatus status;

    private LocalDateTime createdAt;

    private Long userId;

    public AccountCreateResponseDTO() {
    }

    public Long getId() {
        return Id;
    }

    public void setId(Long id) {
        Id = id;
    }

    public String getAccountNumber() {
        return accountNumber;
    }

    public void setAccountNumber(String accountNumber) {
        this.accountNumber = accountNumber;
    }

    public BigDecimal getBalance() {
        return balance;
    }

    public void setBalance(BigDecimal balance) {
        this.balance = balance;
    }

    public AccountStatus getStatus() {
        return status;
    }

    public void setStatus(AccountStatus status) {
        this.status = status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }
}
