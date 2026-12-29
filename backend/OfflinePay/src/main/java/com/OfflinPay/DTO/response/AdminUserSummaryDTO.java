package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.AccountStatus;
import com.OfflinPay.Entity.UserRole;
import com.OfflinPay.Entity.UserStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record AdminUserSummaryDTO(
        Long id,
        String fullName,
        String email,
        String phoneNumber,
        UserRole role,
        UserStatus status,
        LocalDateTime createdAt,
        Long accountId,
        String accountNumber,
        AccountStatus accountStatus,
        BigDecimal accountBalance,
        BigDecimal walletBalance,
        BigDecimal reservedBalance
) {
}
