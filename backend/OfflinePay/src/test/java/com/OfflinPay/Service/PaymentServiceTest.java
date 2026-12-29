package com.OfflinPay.Service;

import com.OfflinPay.DTO.response.TransactionHistoryResponseDTO;
import com.OfflinPay.Entity.*;
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.LedgerRepository;
import com.OfflinPay.Repository.PaymentRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock private PaymentRepository paymentRepository;
    @Mock private AccountRepository accountRepository;
    @Mock private LedgerRepository ledgerRepository;

    private PaymentService paymentService;

    @BeforeEach
    void setUp() {
        paymentService = new PaymentService(paymentRepository, accountRepository, ledgerRepository);
    }

    @Test
    void getMyTransactionHistoryScopesToAuthenticatedUserAccountAndMapsPaymentId() {
        Account myAccount = new Account();
        myAccount.setId(10L);
        myAccount.setAccountNumber("111111111111");

        Account peerAccount = new Account();
        peerAccount.setId(20L);
        peerAccount.setAccountNumber("222222222222");

        PaymentTransaction tx = new PaymentTransaction();
        tx.setId(99L);
        tx.setTransactionReference("OFF-REF-99");
        tx.setIdempotencyKey("pay-uuid-99");
        tx.setSenderAccount(myAccount);
        tx.setReceiverAccount(peerAccount);
        tx.setAmount(new BigDecimal("250.00"));
        tx.setStatus(TransactionStatus.SUCCESS);
        tx.setCreatedAt(LocalDateTime.now().minusMinutes(5));
        tx.setCompletedAt(LocalDateTime.now());

        PageRequest pageRequest = PageRequest.of(0, 20);
        when(accountRepository.findByUser_Email("me@example.com"))
                .thenReturn(Optional.of(myAccount));
        when(paymentRepository.findBySenderAccount_IdOrReceiverAccount_Id(10L, 10L, pageRequest))
                .thenReturn(new PageImpl<>(List.of(tx), pageRequest, 1));

        Page<TransactionHistoryResponseDTO> page =
                paymentService.getMyTransactionHistory("me@example.com", pageRequest);

        assertEquals(1, page.getTotalElements());
        TransactionHistoryResponseDTO dto = page.getContent().get(0);
        assertEquals(99L, dto.getTransactionId());
        assertEquals("OFF-REF-99", dto.getTransactionReference());
        assertEquals("pay-uuid-99", dto.getPaymentId());
        assertEquals("pay-uuid-99", dto.getIdempotencyKey());
        assertEquals("111111111111", dto.getSenderAccountNumber());
        assertEquals("222222222222", dto.getReceiverAccountNumber());
        assertEquals(0, new BigDecimal("250.00").compareTo(dto.getAmount()));
        assertEquals(TransactionStatus.SUCCESS, dto.getStatus());
    }
}
