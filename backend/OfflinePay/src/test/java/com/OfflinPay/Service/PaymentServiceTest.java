package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.PaymentRequestDTO;
import com.OfflinPay.DTO.response.PaymentResponseDTO;
import com.OfflinPay.DTO.response.TransactionHistoryResponseDTO;
import com.OfflinPay.Entity.*;
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.LedgerRepository;
import com.OfflinPay.Repository.PaymentRepository;
import com.OfflinPay.Repository.UserRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock private PaymentRepository paymentRepository;
    @Mock private AccountRepository accountRepository;
    @Mock private LedgerRepository ledgerRepository;
    @Mock private UserRepository userRepository;

    private PaymentService paymentService;

    @BeforeEach
    void setUp() {
        paymentService = new PaymentService(paymentRepository, accountRepository, ledgerRepository, userRepository);
    }

    private static User user(Long id, String email, UserRole role) {
        User u = new User();
        u.setId(id);
        u.setEmail(email);
        u.setRole(role);
        u.setStatus(UserStatus.ACTIVE);
        return u;
    }

    private static Account account(Long id, String number, User owner, BigDecimal balance) {
        Account a = new Account();
        a.setId(id);
        a.setAccountNumber(number);
        a.setUser(owner);
        a.setBalance(balance);
        a.setStatus(AccountStatus.ACTIVE);
        return a;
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

    @Test
    void initiatePayment_userOwnSenderAccount_succeeds() {
        User alice = user(1L, "alice@example.com", UserRole.USER);
        User bob = user(2L, "bob@example.com", UserRole.USER);
        Account sender = account(10L, "111111111111", alice, new BigDecimal("1000.00"));
        Account receiver = account(20L, "222222222222", bob, new BigDecimal("100.00"));

        PaymentRequestDTO req = new PaymentRequestDTO();
        req.setSenderAccountId(10L);
        req.setReceiverAccountNumber("222222222222");
        req.setAmount(new BigDecimal("200.00"));

        when(accountRepository.findPaymentAccountsWithLock(10L, "222222222222"))
                .thenReturn(List.of(sender, receiver));
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(paymentRepository.findByIdempotencyKey("idem-1")).thenReturn(Optional.empty());
        when(paymentRepository.save(any(PaymentTransaction.class))).thenAnswer(inv -> inv.getArgument(0));

        PaymentResponseDTO res = paymentService.initiatePayment(req, "idem-1", "alice@example.com");
        assertEquals(TransactionStatus.SUCCESS, res.getStatus());
        assertEquals(0, new BigDecimal("800.00").compareTo(sender.getBalance()));
        assertEquals(0, new BigDecimal("300.00").compareTo(receiver.getBalance()));
        verify(ledgerRepository, times(2)).save(any(LedgerEntry.class));
    }

    @Test
    void initiatePayment_userCannotUseAnotherUsersSenderAccount_checkedBeforeIdempotency() {
        User alice = user(1L, "alice@example.com", UserRole.USER);
        User bob = user(2L, "bob@example.com", UserRole.USER);
        Account bobAccount = account(10L, "111111111111", bob, new BigDecimal("1000.00"));
        Account receiver = account(20L, "222222222222", alice, new BigDecimal("100.00"));

        PaymentRequestDTO req = new PaymentRequestDTO();
        req.setSenderAccountId(10L);
        req.setReceiverAccountNumber("222222222222");
        req.setAmount(new BigDecimal("200.00"));

        when(accountRepository.findPaymentAccountsWithLock(10L, "222222222222"))
                .thenReturn(List.of(bobAccount, receiver));
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));

        assertThrows(AccessDeniedException.class,
                () -> paymentService.initiatePayment(req, "idem-steal", "alice@example.com"));

        verify(paymentRepository, never()).findByIdempotencyKey(anyString());
        verify(paymentRepository, never()).save(any(PaymentTransaction.class));
        verify(ledgerRepository, never()).save(any(LedgerEntry.class));
        assertEquals(0, new BigDecimal("1000.00").compareTo(bobAccount.getBalance()));
        assertEquals(0, new BigDecimal("100.00").compareTo(receiver.getBalance()));
    }

    @Test
    void initiatePayment_adminCannotUseAnotherUsersSenderAccount() {
        User admin = user(99L, "admin@example.com", UserRole.ADMIN);
        User bob = user(2L, "bob@example.com", UserRole.USER);
        Account bobAccount = account(10L, "111111111111", bob, new BigDecimal("1000.00"));
        Account receiver = account(20L, "222222222222", admin, new BigDecimal("100.00"));

        PaymentRequestDTO req = new PaymentRequestDTO();
        req.setSenderAccountId(10L);
        req.setReceiverAccountNumber("222222222222");
        req.setAmount(new BigDecimal("200.00"));

        when(accountRepository.findPaymentAccountsWithLock(10L, "222222222222"))
                .thenReturn(List.of(bobAccount, receiver));
        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));

        assertThrows(AccessDeniedException.class,
                () -> paymentService.initiatePayment(req, "idem-admin", "admin@example.com"));

        verify(paymentRepository, never()).findByIdempotencyKey(anyString());
        verify(paymentRepository, never()).save(any(PaymentTransaction.class));
        verify(ledgerRepository, never()).save(any(LedgerEntry.class));
    }

    @Test
    void initiatePayment_sameUserIdempotentRetry_returnsExistingWithoutDoubleDebit() {
        User alice = user(1L, "alice@example.com", UserRole.USER);
        User bob = user(2L, "bob@example.com", UserRole.USER);
        Account sender = account(10L, "111111111111", alice, new BigDecimal("800.00"));
        Account receiver = account(20L, "222222222222", bob, new BigDecimal("300.00"));

        PaymentTransaction existing = new PaymentTransaction();
        existing.setTransactionReference("REF-ORIG");
        existing.setSenderAccount(sender);
        existing.setReceiverAccount(receiver);
        existing.setAmount(new BigDecimal("200.00"));
        existing.setStatus(TransactionStatus.SUCCESS);

        PaymentRequestDTO req = new PaymentRequestDTO();
        req.setSenderAccountId(10L);
        req.setReceiverAccountNumber("222222222222");
        req.setAmount(new BigDecimal("200.00"));

        when(accountRepository.findPaymentAccountsWithLock(10L, "222222222222"))
                .thenReturn(List.of(sender, receiver));
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(paymentRepository.findByIdempotencyKey("idem-1")).thenReturn(Optional.of(existing));

        PaymentResponseDTO res = paymentService.initiatePayment(req, "idem-1", "alice@example.com");
        assertEquals("REF-ORIG", res.getTransactionReference());
        assertEquals(0, new BigDecimal("800.00").compareTo(sender.getBalance()));
        verify(paymentRepository, never()).save(any(PaymentTransaction.class));
        verify(ledgerRepository, never()).save(any(LedgerEntry.class));
    }

    @Test
    void getPaymentByIdAndReference_allowsSenderReceiverAdmin_blocksThirdParty() {
        User senderUser = user(1L, "sender@example.com", UserRole.USER);
        User receiverUser = user(2L, "receiver@example.com", UserRole.USER);
        User thirdParty = user(3L, "eve@example.com", UserRole.USER);
        User admin = user(9L, "admin@example.com", UserRole.ADMIN);

        Account senderAcc = account(10L, "111", senderUser, BigDecimal.TEN);
        Account receiverAcc = account(20L, "222", receiverUser, BigDecimal.TEN);

        PaymentTransaction tx = new PaymentTransaction();
        tx.setId(55L);
        tx.setTransactionReference("REF-55");
        tx.setSenderAccount(senderAcc);
        tx.setReceiverAccount(receiverAcc);
        tx.setAmount(BigDecimal.ONE);
        tx.setStatus(TransactionStatus.SUCCESS);

        when(paymentRepository.findById(55L)).thenReturn(Optional.of(tx));
        when(paymentRepository.findByTransactionReference("REF-55")).thenReturn(Optional.of(tx));
        when(userRepository.findByEmail("sender@example.com")).thenReturn(Optional.of(senderUser));
        when(userRepository.findByEmail("receiver@example.com")).thenReturn(Optional.of(receiverUser));
        when(userRepository.findByEmail("eve@example.com")).thenReturn(Optional.of(thirdParty));
        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));

        assertEquals("REF-55", paymentService.getPaymentById(55L, "sender@example.com").getTransactionReference());
        assertEquals("REF-55", paymentService.getPaymentById(55L, "receiver@example.com").getTransactionReference());
        assertEquals("REF-55", paymentService.getPaymentById(55L, "admin@example.com").getTransactionReference());
        assertThrows(AccessDeniedException.class, () -> paymentService.getPaymentById(55L, "eve@example.com"));

        assertEquals("REF-55", paymentService.getPaymentByReference("REF-55", "sender@example.com").getTransactionReference());
        assertEquals("REF-55", paymentService.getPaymentByReference("REF-55", "receiver@example.com").getTransactionReference());
        assertEquals("REF-55", paymentService.getPaymentByReference("REF-55", "admin@example.com").getTransactionReference());
        assertThrows(AccessDeniedException.class, () -> paymentService.getPaymentByReference("REF-55", "eve@example.com"));
    }

    @Test
    void getAccountTransactionHistory_enforcesOwnerOrAdmin() {
        User alice = user(1L, "alice@example.com", UserRole.USER);
        User bob = user(2L, "bob@example.com", UserRole.USER);
        User admin = user(9L, "admin@example.com", UserRole.ADMIN);
        Account aliceAccount = account(10L, "111", alice, BigDecimal.TEN);
        PageRequest pageable = PageRequest.of(0, 10);

        when(accountRepository.findById(10L)).thenReturn(Optional.of(aliceAccount));
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(userRepository.findByEmail("bob@example.com")).thenReturn(Optional.of(bob));
        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));
        when(paymentRepository.findBySenderAccount_IdOrReceiverAccount_Id(10L, 10L, pageable))
                .thenReturn(Page.empty(pageable));

        assertEquals(0, paymentService.getAccountTransactionHistory(10L, pageable, "alice@example.com").getTotalElements());
        assertEquals(0, paymentService.getAccountTransactionHistory(10L, pageable, "admin@example.com").getTotalElements());
        assertThrows(AccessDeniedException.class,
                () -> paymentService.getAccountTransactionHistory(10L, pageable, "bob@example.com"));
    }
}
