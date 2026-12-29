package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.OfflinePaymentPacketDTO;
import com.OfflinPay.DTO.request.OfflinePaymentSyncRequestDTO;
import com.OfflinPay.DTO.response.OfflinePaymentSyncResponseDTO;
import com.OfflinPay.Entity.*;
import com.OfflinPay.Repository.*;
import com.OfflinPay.Util.PaymentPacketFingerprint;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * Mocked unit tests for OfflinePaymentSyncService.
 * NOTE: These verify service logic, invariants, and idempotency paths in isolation;
 * they do NOT simulate real MySQL InnoDB pessimistic row locking.
 */
@ExtendWith(MockitoExtension.class)
class OfflinePaymentSyncServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private AccountRepository accountRepository;
    @Mock private OfflineWalletRepository walletRepository;
    @Mock private OfflineAuthorizationRepository authorizationRepository;
    @Mock private PaymentRepository paymentRepository;
    @Mock private LedgerRepository ledgerRepository;
    @Mock private OfflinePaymentVerificationService verificationService;
    @Mock private DeviceRepository deviceRepository;

    private OfflinePaymentSyncService syncService;

    private User senderUser;
    private User receiverUser;
    private Account senderAccount;
    private Account receiverAccount;
    private OfflineWallet senderWallet;
    private Device senderDevice;
    private OfflineAuthorization authorization;
    private OfflinePaymentPacketDTO packet;

    @BeforeEach
    void setUp() {
        syncService = new OfflinePaymentSyncService(
                userRepository,
                accountRepository,
                walletRepository,
                authorizationRepository,
                paymentRepository,
                ledgerRepository,
                verificationService,
                deviceRepository
        );

        senderUser = new User();
        senderUser.setId(1L);
        senderUser.setEmail("sender@example.com");
        senderUser.setStatus(UserStatus.ACTIVE);

        receiverUser = new User();
        receiverUser.setId(2L);
        receiverUser.setEmail("receiver@example.com");
        receiverUser.setStatus(UserStatus.ACTIVE);

        senderAccount = new Account();
        senderAccount.setId(10L);
        senderAccount.setAccountNumber("111111111111");
        senderAccount.setUser(senderUser);
        senderAccount.setBalance(new BigDecimal("5000.00"));
        senderAccount.setStatus(AccountStatus.ACTIVE);

        receiverAccount = new Account();
        receiverAccount.setId(20L);
        receiverAccount.setAccountNumber("222222222222");
        receiverAccount.setUser(receiverUser);
        receiverAccount.setBalance(new BigDecimal("1000.00"));
        receiverAccount.setStatus(AccountStatus.ACTIVE);

        senderWallet = new OfflineWallet();
        senderWallet.setId(100L);
        senderWallet.setAccount(senderAccount);
        senderWallet.setBalance(new BigDecimal("1000.00"));
        senderWallet.setReservedBalance(new BigDecimal("200.00"));
        senderWallet.setMaxTransactionAmount(new BigDecimal("1000.00"));
        senderWallet.setStatus(OfflineWalletStatus.ACTIVE);

        senderDevice = new Device();
        senderDevice.setId(500L);
        senderDevice.setDeviceIdentifier("dev-sender-01");
        senderDevice.setUser(senderUser);
        senderDevice.setStatus(DeviceStatus.ACTIVE);

        authorization = new OfflineAuthorization();
        authorization.setAuthorizationId("auth-001");
        authorization.setOfflineWallet(senderWallet);
        authorization.setDevice(senderDevice);
        authorization.setAuthorizedAmount(new BigDecimal("200.00"));
        authorization.setRemainingAmount(new BigDecimal("200.00"));
        authorization.setExpiresAt(LocalDateTime.now(ZoneOffset.UTC).plusHours(12));
        authorization.setStatus(OfflineAuthorizationStatus.ACTIVE);

        long nowMs = Instant.now().toEpochMilli();
        packet = new OfflinePaymentPacketDTO(
                1,
                "pay-uuid-123",
                "dev-sender-01",
                "auth-001",
                "222222222222",
                "200.00",
                "INR",
                nowMs - 5000,
                nowMs + 300000,
                "VALID_BASE64_SIGNATURE"
        );
    }

    private void stubCommonReceiverAndAccounts() {
        when(userRepository.findByEmail("receiver@example.com"))
                .thenReturn(Optional.of(receiverUser));
        when(authorizationRepository.findByAuthorizationId("auth-001"))
                .thenReturn(Optional.of(authorization));
        when(accountRepository.findPaymentAccountsWithLock(10L, "222222222222"))
                .thenReturn(List.of(senderAccount, receiverAccount));
    }

    @Test
    void duplicateIdenticalPacketRetryReturnsExistingResultEvenWhenAuthExpiredOrExhausted() {
        // Simulate authorization already EXHAUSTED and device REVOKED after original settlement
        authorization.setStatus(OfflineAuthorizationStatus.EXHAUSTED);
        authorization.setExpiresAt(LocalDateTime.now(ZoneOffset.UTC).minusHours(1));
        senderDevice.setStatus(DeviceStatus.REVOKED);

        PaymentTransaction existing = new PaymentTransaction();
        existing.setTransactionReference("OFF-EXISTING-001");
        existing.setSenderAccount(senderAccount);
        existing.setReceiverAccount(receiverAccount);
        existing.setAmount(new BigDecimal("200.00"));
        existing.setStatus(TransactionStatus.SUCCESS);
        existing.setIdempotencyKey("pay-uuid-123");
        existing.setPacketFingerprint(PaymentPacketFingerprint.calculate(packet));

        stubCommonReceiverAndAccounts();
        when(paymentRepository.findByIdempotencyKeyWithLock("pay-uuid-123"))
                .thenReturn(Optional.of(existing));

        OfflinePaymentSyncResponseDTO res = syncService.synchronizePayment(
                "receiver@example.com",
                new OfflinePaymentSyncRequestDTO(packet)
        );

        assertEquals("pay-uuid-123", res.paymentId());
        assertEquals("OFF-EXISTING-001", res.transactionReference());
        assertEquals(TransactionStatus.SUCCESS, res.status());
        verify(walletRepository, never()).findByAccountIdWithLock(anyLong());
        verify(ledgerRepository, never()).saveAll(anyList());
        assertEquals(0, new BigDecimal("1000.00").compareTo(receiverAccount.getBalance()));
    }

    @Test
    void differentPacketReusingExistingPaymentIdIsRejected() {
        PaymentTransaction existing = new PaymentTransaction();
        existing.setTransactionReference("OFF-EXISTING-002");
        existing.setSenderAccount(senderAccount);
        existing.setReceiverAccount(receiverAccount);
        existing.setAmount(new BigDecimal("200.00"));
        existing.setStatus(TransactionStatus.SUCCESS);
        existing.setIdempotencyKey("pay-uuid-123");
        existing.setPacketFingerprint("DIFFERENT_FINGERPRINT");

        stubCommonReceiverAndAccounts();
        when(paymentRepository.findByIdempotencyKeyWithLock("pay-uuid-123"))
                .thenReturn(Optional.of(existing));

        IllegalStateException ex = assertThrows(
                IllegalStateException.class,
                () -> syncService.synchronizePayment(
                        "receiver@example.com",
                        new OfflinePaymentSyncRequestDTO(packet)
                )
        );

        assertTrue(ex.getMessage().contains("different payment details"));
        verify(ledgerRepository, never()).saveAll(anyList());
    }

    @Test
    @SuppressWarnings("unchecked")
    void successfulSettlementUpdatesBalancesAuthorizationAndAtomicLedgerEntries() {
        stubCommonReceiverAndAccounts();
        when(paymentRepository.findByIdempotencyKeyWithLock("pay-uuid-123"))
                .thenReturn(Optional.empty());
        when(walletRepository.findByAccountIdWithLock(10L))
                .thenReturn(Optional.of(senderWallet));
        when(deviceRepository.findByDeviceIdentifierWithLock("dev-sender-01"))
                .thenReturn(Optional.of(senderDevice));
        when(authorizationRepository.findByAuthorizationIdWithLock("auth-001"))
                .thenReturn(Optional.of(authorization));
        when(verificationService.verifyPaymentPacket(packet, receiverAccount, authorization, senderDevice))
                .thenReturn(true);
        when(paymentRepository.save(any(PaymentTransaction.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        OfflinePaymentSyncResponseDTO res = syncService.synchronizePayment(
                "receiver@example.com",
                new OfflinePaymentSyncRequestDTO(packet)
        );

        assertEquals(TransactionStatus.SUCCESS, res.status());
        assertEquals(0, new BigDecimal("800.00").compareTo(senderWallet.getBalance()));
        assertEquals(0, BigDecimal.ZERO.compareTo(senderWallet.getReservedBalance()));
        assertEquals(0, new BigDecimal("800.00").compareTo(senderWallet.getAvailableBalance()));
        assertEquals(0, BigDecimal.ZERO.compareTo(authorization.getRemainingAmount()));
        assertEquals(OfflineAuthorizationStatus.EXHAUSTED, authorization.getStatus());
        assertEquals(0, new BigDecimal("1200.00").compareTo(receiverAccount.getBalance()));

        ArgumentCaptor<List<LedgerEntry>> ledgerCaptor = ArgumentCaptor.forClass(List.class);
        verify(ledgerRepository, times(1)).saveAll(ledgerCaptor.capture());
        List<LedgerEntry> entries = ledgerCaptor.getValue();
        assertEquals(2, entries.size());
        assertTrue(entries.stream().anyMatch(e ->
                e.getEntryType() == EntryType.DEBIT
                        && e.getOfflineWallet() == senderWallet
                        && e.getAmount().compareTo(new BigDecimal("200.00")) == 0));
        assertTrue(entries.stream().anyMatch(e ->
                e.getEntryType() == EntryType.CREDIT
                        && e.getAccount() == receiverAccount
                        && e.getAmount().compareTo(new BigDecimal("200.00")) == 0));
    }

    @Test
    void verificationFailureLeavesBalancesAuthorizationAndLedgerUnchanged() {
        stubCommonReceiverAndAccounts();
        when(paymentRepository.findByIdempotencyKeyWithLock("pay-uuid-123"))
                .thenReturn(Optional.empty());
        when(walletRepository.findByAccountIdWithLock(10L))
                .thenReturn(Optional.of(senderWallet));
        when(deviceRepository.findByDeviceIdentifierWithLock("dev-sender-01"))
                .thenReturn(Optional.of(senderDevice));
        when(authorizationRepository.findByAuthorizationIdWithLock("auth-001"))
                .thenReturn(Optional.of(authorization));
        when(verificationService.verifyPaymentPacket(packet, receiverAccount, authorization, senderDevice))
                .thenThrow(new IllegalArgumentException("Invalid payment packet signature"));

        assertThrows(
                IllegalArgumentException.class,
                () -> syncService.synchronizePayment(
                        "receiver@example.com",
                        new OfflinePaymentSyncRequestDTO(packet)
                )
        );

        assertEquals(0, new BigDecimal("1000.00").compareTo(senderWallet.getBalance()));
        assertEquals(0, new BigDecimal("200.00").compareTo(senderWallet.getReservedBalance()));
        assertEquals(0, new BigDecimal("200.00").compareTo(authorization.getRemainingAmount()));
        assertEquals(OfflineAuthorizationStatus.ACTIVE, authorization.getStatus());
        assertEquals(0, new BigDecimal("1000.00").compareTo(receiverAccount.getBalance()));
        verify(paymentRepository, never()).save(any());
        verify(ledgerRepository, never()).saveAll(anyList());
    }

    @Test
    void deviceBelongingToAnotherUserIsRejectedBeforeSettlement() {
        User otherUser = new User();
        otherUser.setId(999L);
        senderDevice.setUser(otherUser);

        stubCommonReceiverAndAccounts();
        when(paymentRepository.findByIdempotencyKeyWithLock("pay-uuid-123"))
                .thenReturn(Optional.empty());
        when(walletRepository.findByAccountIdWithLock(10L))
                .thenReturn(Optional.of(senderWallet));
        when(deviceRepository.findByDeviceIdentifierWithLock("dev-sender-01"))
                .thenReturn(Optional.of(senderDevice));

        IllegalStateException ex = assertThrows(
                IllegalStateException.class,
                () -> syncService.synchronizePayment(
                        "receiver@example.com",
                        new OfflinePaymentSyncRequestDTO(packet)
                )
        );

        assertTrue(ex.getMessage().contains("does not belong to sender account"));
        verify(paymentRepository, never()).save(any());
        verify(ledgerRepository, never()).saveAll(anyList());
    }
}
