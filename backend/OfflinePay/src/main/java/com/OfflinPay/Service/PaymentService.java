package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.PaymentRequestDTO;
import com.OfflinPay.DTO.response.PaymentResponseDTO;
import com.OfflinPay.Entity.*;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.PaymentRepository;
import jakarta.transaction.Transactional;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Service
public class PaymentService {
    private PaymentRepository paymentRepository;
    private AccountRepository accountRepository;

    public PaymentService(PaymentRepository paymentRepository,
                          AccountRepository accountRepository) {
        this.accountRepository = accountRepository;
        this.paymentRepository = paymentRepository;
    }

    @Transactional
    //sending the payment
    public PaymentResponseDTO initiatePayment(PaymentRequestDTO paymentRequestDTO) {
        Account senderAccount = accountRepository.findById(paymentRequestDTO.getSenderAccountId())
                .orElseThrow(() -> new ResourceNotFoundException("Account does not exists"));

        Account receiverAccount = accountRepository.findByAccountNumber(paymentRequestDTO.getReceiverAccountNumber())
                .orElseThrow(() -> new ResourceNotFoundException("account does not exists"));

        if (senderAccount.getId().equals(receiverAccount.getId())) {
            throw new IllegalArgumentException("sender and receiver account ids belong to same account");
        }
        if (senderAccount.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Sender Account must be active for transmission");
        }

        if (receiverAccount.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalStateException("Receiver Account must be active for transmission");
        }

        if (paymentRequestDTO.getAmount()==null || paymentRequestDTO.getAmount().compareTo(BigDecimal.ZERO) <= 0 ){
            throw new IllegalArgumentException("negative and null values not allowed");
        }
        if (senderAccount.getBalance().compareTo(paymentRequestDTO.getAmount()) < 0) {
            throw new IllegalStateException("not sufficient balance");

        }

        if (senderAccount.getUser().getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("sender user has to be active to transfer");
        }

        if (receiverAccount.getUser().getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("Receiver User must be active to receive payments");
        }

        senderAccount.setBalance(senderAccount.getBalance().subtract(paymentRequestDTO.getAmount()));
        receiverAccount.setBalance(receiverAccount.getBalance().add(paymentRequestDTO.getAmount()));

        PaymentTransaction paymentTransaction=new PaymentTransaction();
        paymentTransaction.setSenderAccount(senderAccount);
        paymentTransaction.setReceiverAccount(receiverAccount);
        paymentTransaction.setAmount(paymentRequestDTO.getAmount());
        paymentTransaction.setStatus(TransactionStatus.SUCCESS);
        paymentTransaction.setTransactionReference(UUID.randomUUID().toString());
         paymentTransaction.setCompletedAt(LocalDateTime.now());
        accountRepository.save(senderAccount);
        accountRepository.save(receiverAccount);

        PaymentTransaction paymentTransaction1=paymentRepository.save(paymentTransaction);
        return mapToDTO(paymentTransaction1);

    }

    public PaymentResponseDTO mapToDTO(PaymentTransaction paymentTransaction){
        PaymentResponseDTO responseDTO=new PaymentResponseDTO();
        responseDTO.setTransactionReference(paymentTransaction.getTransactionReference());
        responseDTO.setSenderAccountId(paymentTransaction.getSenderAccount().getId());
        responseDTO.setReceiverAccountNumber(paymentTransaction.getReceiverAccount().getAccountNumber());
        responseDTO.setAmount(paymentTransaction.getAmount());
        responseDTO.setStatus(paymentTransaction.getStatus());
        responseDTO.setCreatedAt(paymentTransaction.getCreatedAt());
        return responseDTO;
    }
}
