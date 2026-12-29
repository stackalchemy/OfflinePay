package com.OfflinPay.DTO.response;

import java.math.BigDecimal;

public record AdminOverviewResponseDTO(
        Long totalUsers,
        Long activeUsers,
        Long activeAccounts,
        Long blockedAccounts,
        BigDecimal totalWalletFloat,
        BigDecimal totalReservedFloat,
        Long activeDevices,
        Long revokedDevices,
        Long activeAuthorizations,
        Long pendingPayments,
        Long successPayments,
        Long failedPayments
) {
}
