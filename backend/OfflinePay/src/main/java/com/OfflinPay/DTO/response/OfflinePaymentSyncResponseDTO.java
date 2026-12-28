
package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.TransactionStatus;

public record OfflinePaymentSyncResponseDTO(

        String paymentId,

        String transactionReference,

        TransactionStatus status,

        String message

) {
}
