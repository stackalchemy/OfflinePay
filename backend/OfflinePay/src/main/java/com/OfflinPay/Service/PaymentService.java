package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.PaymentRequestDTO;
import com.OfflinPay.DTO.response.PaymentResponseDTO;
import com.OfflinPay.DTO.response.TransactionHistoryResponseDTO;
import com.OfflinPay.Entity.*;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.LedgerRepository;
import com.OfflinPay.Repository.PaymentRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class PaymentService {
    private PaymentRepository paymentRepository;
    private AccountRepository accountRepository;
    private final LedgerRepository ledgerRepository;

    public PaymentService(PaymentRepository paymentRepository,
                          AccountRepository accountRepository,LedgerRepository ledgerRepository) {
        this.accountRepository = accountRepository;
        this.paymentRepository = paymentRepository;
        this.ledgerRepository=ledgerRepository;
    }

    @Transactional(rollbackFor = Exception.class)
    //sending the payment
    public PaymentResponseDTO initiatePayment(PaymentRequestDTO paymentRequestDTO,String idempotencyKey) {

        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new IllegalArgumentException("Idempotency key is required");
        }
        if (idempotencyKey.length() > 100) {
            throw new IllegalArgumentException(
                    "Idempotency key cannot exceed 100 characters");
        }

        List<Account> lockedAccounts =
                accountRepository.findPaymentAccountsWithLock(
                        paymentRequestDTO.getSenderAccountId(),
                        paymentRequestDTO.getReceiverAccountNumber()
                );

        Account lockedSenderAccount = lockedAccounts.stream()
                .filter(a -> a.getId().equals(paymentRequestDTO.getSenderAccountId()))
                .findFirst()
                .orElseThrow(() ->
                        new ResourceNotFoundException("Sender account not found"));

        Account lockedReceiverAccount = lockedAccounts.stream()
                .filter(a -> a.getAccountNumber()
                        .equals(paymentRequestDTO.getReceiverAccountNumber()))
                .findFirst()
                .orElseThrow(() ->
                        new ResourceNotFoundException("Receiver account not found"));



        Optional<PaymentTransaction> existingPayment =
                paymentRepository.findByIdempotencyKey(idempotencyKey);

        if (existingPayment.isPresent()) {

            PaymentTransaction previousPayment = existingPayment.get();

            boolean sameRequest =
                    previousPayment.getSenderAccount().getId()
                            .equals(paymentRequestDTO.getSenderAccountId())
                            && previousPayment.getReceiverAccount().getAccountNumber()
                            .equals(paymentRequestDTO.getReceiverAccountNumber())
                            && previousPayment.getAmount()
                            .compareTo(paymentRequestDTO.getAmount()) == 0;

            if (!sameRequest) {
                throw new IllegalStateException(
                        "Idempotency key was already used for a different payment");
            }

            return mapToDTO(previousPayment);
        }

        if (lockedSenderAccount.getId().equals(lockedReceiverAccount.getId())) {
            throw new IllegalArgumentException("sender and receiver account ids belong to same account");
        }
        if (lockedSenderAccount.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Sender Account must be active for transmission");
        }

        if (lockedReceiverAccount.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalStateException("Receiver Account must be active for transmission");
        }

        if (paymentRequestDTO.getAmount()==null || paymentRequestDTO.getAmount().compareTo(BigDecimal.ZERO) <= 0 ){
            throw new IllegalArgumentException("negative and null values not allowed");
        }
        if (lockedSenderAccount.getBalance().compareTo(paymentRequestDTO.getAmount()) < 0) {
            throw new IllegalStateException("not sufficient balance");

        }

        if (lockedSenderAccount.getUser().getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("sender user has to be active to transfer");
        }

        if (lockedReceiverAccount.getUser().getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("Receiver User must be active to receive payments");
        }

        lockedSenderAccount.setBalance(lockedSenderAccount.getBalance().subtract(paymentRequestDTO.getAmount()));
        lockedReceiverAccount.setBalance(lockedReceiverAccount.getBalance().add(paymentRequestDTO.getAmount()));

        PaymentTransaction paymentTransaction=new PaymentTransaction();
        paymentTransaction.setSenderAccount(lockedSenderAccount);
        paymentTransaction.setReceiverAccount(lockedReceiverAccount);
        paymentTransaction.setAmount(paymentRequestDTO.getAmount());
        paymentTransaction.setStatus(TransactionStatus.SUCCESS);
        paymentTransaction.setTransactionReference(UUID.randomUUID().toString());
         paymentTransaction.setCompletedAt(LocalDateTime.now());
        paymentTransaction.setIdempotencyKey(idempotencyKey);
        accountRepository.save(lockedSenderAccount);
        accountRepository.save(lockedReceiverAccount);

        PaymentTransaction paymentTransaction1=paymentRepository.save(paymentTransaction);


        // Sender debit entry
        LedgerEntry debitEntry = new LedgerEntry();
        debitEntry.setPaymentTransaction(paymentTransaction1);
        debitEntry.setAccount(lockedSenderAccount);
        debitEntry.setEntryType(EntryType.DEBIT);
        debitEntry.setAmount(paymentRequestDTO.getAmount());

        // Receiver credit entry
        LedgerEntry creditEntry = new LedgerEntry();
        creditEntry.setPaymentTransaction(paymentTransaction1);
        creditEntry.setAccount(lockedReceiverAccount);
        creditEntry.setEntryType(EntryType.CREDIT);
        creditEntry.setAmount(paymentRequestDTO.getAmount());

        // Save both entries
        ledgerRepository.save(debitEntry);

        ledgerRepository.save(creditEntry);

         return mapToDTO(paymentTransaction1);
    }


    @Transactional(readOnly=true)
    public PaymentResponseDTO getPaymentById(Long transactionId) {

        PaymentTransaction transaction = paymentRepository.findById(transactionId)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Payment transaction not found"));

        return mapToDTO(transaction);
    }

    @Transactional(readOnly = true)
    public PaymentResponseDTO getPaymentByReference(String reference) {

        PaymentTransaction transaction =
                paymentRepository.findByTransactionReference(reference)
                        .orElseThrow(() ->
                                new ResourceNotFoundException("Payment transaction not found"));

        return mapToDTO(transaction);

    }

    @Transactional(readOnly = true)
    public Page<TransactionHistoryResponseDTO> getMyTransactionHistory(
            String email, Pageable pageable) {

        Account account = accountRepository.findByUser_Email(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Account not found for authenticated user"));

        Page<PaymentTransaction> transactions =
                paymentRepository.findBySenderAccount_IdOrReceiverAccount_Id(
                        account.getId(), account.getId(), pageable
                );

        return transactions.map(this::mapToHistoryDTO);
    }

    @Transactional(readOnly = true)
    public Page<TransactionHistoryResponseDTO> getAccountTransactionHistory(
            Long accountId, Pageable pageable) {

        if (!accountRepository.existsById(accountId)) {
            throw new ResourceNotFoundException("Account not found");
        }

        Page<PaymentTransaction> transactions =
                paymentRepository.findBySenderAccount_IdOrReceiverAccount_Id(
                        accountId, accountId, pageable
                );

        return transactions.map(this::mapToHistoryDTO);
    }

    private TransactionHistoryResponseDTO mapToHistoryDTO(
            PaymentTransaction transaction) {

        TransactionHistoryResponseDTO dto =
                new TransactionHistoryResponseDTO();

        dto.setTransactionId(transaction.getId());
        dto.setTransactionReference(transaction.getTransactionReference());
        dto.setPaymentId(transaction.getIdempotencyKey());
        dto.setIdempotencyKey(transaction.getIdempotencyKey());

        dto.setSenderAccountId(transaction.getSenderAccount().getId());
        dto.setSenderAccountNumber(
                transaction.getSenderAccount().getAccountNumber());

        dto.setReceiverAccountId(transaction.getReceiverAccount().getId());
        dto.setReceiverAccountNumber(
                transaction.getReceiverAccount().getAccountNumber());

        dto.setAmount(transaction.getAmount());
        dto.setStatus(transaction.getStatus());
        dto.setCreatedAt(transaction.getCreatedAt());
        dto.setCompletedAt(transaction.getCompletedAt());

        return dto;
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
