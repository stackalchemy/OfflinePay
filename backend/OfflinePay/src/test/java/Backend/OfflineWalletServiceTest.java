
package com.OfflinPay.Service;

import com.OfflinPay.Entity.*;
import com.OfflinPay.Repository.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OfflineWalletServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private OfflineWalletRepository offlineWalletRepository;

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private OfflineWalletTransactionRepository transactionRepository;

    @Mock
    private LedgerRepository ledgerRepository;

    private OfflineWalletService offlineWalletService;

    private User user;
    private Account account;
    private Account lockedAccount;
    private OfflineWallet wallet;

    @BeforeEach
    void setUp() {

        offlineWalletService = new OfflineWalletService(
                userRepository,
                offlineWalletRepository,
                accountRepository,
                transactionRepository,
                ledgerRepository
        );

        user = mock(User.class);
        account = mock(Account.class);
        lockedAccount = mock(Account.class);
        wallet = mock(OfflineWallet.class);
    }


    @Test
    void loadMoneyShouldRejectAmountExceedingMaximumWalletBalance() {

        String email = "rahul@example.com";
        String idempotencyKey = "wallet-limit-test-001";

        BigDecimal loadAmount = new BigDecimal("7000.00");

        // Arrange: authenticated user
        when(userRepository.findByEmail(email))
                .thenReturn(Optional.of(user));

        when(user.getStatus()).thenReturn(UserStatus.ACTIVE);

        when(user.getAccount()).thenReturn(account);
        when(account.getId()).thenReturn(3L);

        // Arrange: lock main account
        when(accountRepository.findAccountsWithLock(List.of(3L)))
                .thenReturn(List.of(lockedAccount));

        when(lockedAccount.getId()).thenReturn(3L);
        when(lockedAccount.getStatus())
                .thenReturn(AccountStatus.ACTIVE);


        // Arrange: lock offline wallet
        when(offlineWalletRepository.findByAccountIdWithLock(3L))
                .thenReturn(Optional.of(wallet));

        when(wallet.getId()).thenReturn(10L);
        when(wallet.getStatus())
                .thenReturn(OfflineWalletStatus.ACTIVE);
        when(wallet.getBalance())
                .thenReturn(new BigDecimal("1150.00"));
        when(wallet.getMaxBalance())
                .thenReturn(new BigDecimal("8000.00"));
        when(wallet.getMaxTransactionAmount())
                .thenReturn(new BigDecimal("8000.00"));

        // Arrange: no previous idempotent transaction
        when(transactionRepository
                .findByOfflineWallet_IdAndIdempotencyKey(
                        10L,
                        idempotencyKey))
                .thenReturn(Optional.empty());

        // Act & Assert
        IllegalStateException exception = assertThrows(
                IllegalStateException.class,
                () -> offlineWalletService.loadMoney(
                        email,
                        loadAmount,
                        idempotencyKey
                )
        );

        assertEquals(
                "Loading this amount would exceed the maximum wallet balance",
                exception.getMessage()
        );

        // Verify no transaction was created
        verify(transactionRepository, never()).save(any());
        verify(ledgerRepository, never()).saveAll(anyList());

        // Verify balances were not modified
        verify(lockedAccount, never()).setBalance(any());
        verify(wallet, never()).setBalance(any());
    }

    @Test
    void loadMoneyShouldSucceedWhenWithinMaximumWalletBalance() {

        String email = "rahul@example.com";
        String idempotencyKey = "wallet-valid-load-001";

        BigDecimal loadAmount = new BigDecimal("1000.00");

        // Arrange: authenticated user
        when(userRepository.findByEmail(email))
                .thenReturn(Optional.of(user));

        when(user.getStatus()).thenReturn(UserStatus.ACTIVE);
        when(user.getAccount()).thenReturn(account);
        when(account.getId()).thenReturn(3L);

        // Arrange: main account
        when(accountRepository.findAccountsWithLock(List.of(3L)))
                .thenReturn(List.of(lockedAccount));

        when(lockedAccount.getId()).thenReturn(3L);
        when(lockedAccount.getStatus())
                .thenReturn(AccountStatus.ACTIVE);
        when(lockedAccount.getBalance())
                .thenReturn(new BigDecimal("10000.00"));

        // Arrange: offline wallet
        when(offlineWalletRepository.findByAccountIdWithLock(3L))
                .thenReturn(Optional.of(wallet));

        when(wallet.getId()).thenReturn(10L);
        when(wallet.getStatus())
                .thenReturn(OfflineWalletStatus.ACTIVE);
        when(wallet.getBalance())
                .thenReturn(new BigDecimal("1150.00"));
        when(wallet.getMaxBalance())
                .thenReturn(new BigDecimal("8000.00"));
        when(wallet.getMaxTransactionAmount())
                .thenReturn(new BigDecimal("2000.00"));


        // Arrange: no previous transaction
        when(transactionRepository
                .findByOfflineWallet_IdAndIdempotencyKey(
                        10L, idempotencyKey))
                .thenReturn(Optional.empty());

        // Arrange: transaction save
        when(transactionRepository.save(any(OfflineWalletTransaction.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        // Act
        OfflineWalletTransaction result =
                offlineWalletService.loadMoney(
                        email,
                        loadAmount,
                        idempotencyKey
                );

        // Assert: transaction
        assertNotNull(result);

        assertEquals(
                OfflineWalletTransactionType.LOAD,
                result.getTransactionType()
        );

        assertEquals(
                OfflineWalletTransactionStatus.SUCCESS,
                result.getStatus()
        );

        assertEquals(0, loadAmount.compareTo(result.getAmount()));

        // Assert: balance updates
        verify(lockedAccount).setBalance(
                new BigDecimal("9000.00")
        );

        verify(wallet).setBalance(
                new BigDecimal("2150.00")
        );

        // Assert: transaction and ledger
        verify(transactionRepository, times(1))
                .save(any(OfflineWalletTransaction.class));

        verify(ledgerRepository, times(1))
                .saveAll(anyList());
    }

    @Test
    void loadMoneyShouldRejectAmountExceedingMaximumTransactionLimit() {

        String email = "rahul@example.com";
        String idempotencyKey = "wallet-transaction-limit-001";

        BigDecimal loadAmount = new BigDecimal("2500.00");

        when(userRepository.findByEmail(email))
                .thenReturn(Optional.of(user));

        when(user.getStatus()).thenReturn(UserStatus.ACTIVE);
        when(user.getAccount()).thenReturn(account);
        when(account.getId()).thenReturn(3L);

        when(accountRepository.findAccountsWithLock(List.of(3L)))
                .thenReturn(List.of(lockedAccount));

        when(lockedAccount.getId()).thenReturn(3L);
        when(lockedAccount.getStatus())
                .thenReturn(AccountStatus.ACTIVE);

        when(offlineWalletRepository.findByAccountIdWithLock(3L))
                .thenReturn(Optional.of(wallet));

        when(wallet.getId()).thenReturn(10L);
        when(wallet.getStatus())
                .thenReturn(OfflineWalletStatus.ACTIVE);


        when(wallet.getMaxTransactionAmount())
                .thenReturn(new BigDecimal("2000.00"));

        when(transactionRepository
                .findByOfflineWallet_IdAndIdempotencyKey(
                        10L, idempotencyKey))
                .thenReturn(Optional.empty());

        IllegalStateException exception = assertThrows(
                IllegalStateException.class,
                () -> offlineWalletService.loadMoney(
                        email,
                        loadAmount,
                        idempotencyKey
                )
        );

        assertEquals(
                "Load amount exceeds the maximum transaction limit",
                exception.getMessage()
        );

        verify(transactionRepository, never()).save(any());
        verify(ledgerRepository, never()).saveAll(anyList());

        verify(lockedAccount, never()).setBalance(any());
        verify(wallet, never()).setBalance(any());
    }

}
