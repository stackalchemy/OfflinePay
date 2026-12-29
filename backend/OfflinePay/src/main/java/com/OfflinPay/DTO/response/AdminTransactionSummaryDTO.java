package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.TransactionStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record AdminTransactionSummaryDTO(
        Long transactionId,
        String transactionReference,
        Long senderAccountId,
        String senderAccountNumber,
        Long receiverAccountId,
        String receiverAccountNumber,
        BigDecimal amount,
        TransactionStatus status,
        LocalDateTime createdAt,
        LocalDateTime completedAt
) {
}
