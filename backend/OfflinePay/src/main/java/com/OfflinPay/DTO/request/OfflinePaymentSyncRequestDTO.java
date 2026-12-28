
package com.OfflinPay.DTO.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record OfflinePaymentSyncRequestDTO(

        @NotNull
        @Valid
        OfflinePaymentPacketDTO packet

) {
}
