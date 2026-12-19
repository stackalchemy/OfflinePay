package com.OfflinPay.DTO.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public class PaymentRequestDTO {

    @NotNull
    private Long senderAccountId;

    @NotBlank
    private String receiverAccountNumber;

    @NotNull
    @DecimalMin("0.01")
    private BigDecimal amount;





    public @NotNull Long getSenderAccountId() {
        return senderAccountId;
    }

    public void setSenderAccountId(@NotNull Long senderAccountId) {
        this.senderAccountId = senderAccountId;
    }

    public @NotBlank String getReceiverAccountNumber() {
        return receiverAccountNumber;
    }

    public void setReceiverAccountNumber(@NotBlank String receiverAccountNumber) {
        this.receiverAccountNumber = receiverAccountNumber;
    }

    public @NotNull @DecimalMin("0.01") BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(@NotNull @DecimalMin("0.01") BigDecimal amount) {
        this.amount = amount;
    }
}
