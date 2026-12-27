
package com.OfflinPay.Service;

import com.OfflinPay.DTO.response.OfflineWalletLimitResponseDTO;
import com.OfflinPay.Entity.*;
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.OfflineWalletTransactionRepository;
import com.OfflinPay.Repository.UserRepository;
import com.OfflinPay.Repository.OfflineWalletRepository;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Repository.LedgerRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Service
public class OfflineWalletService {

    private final UserRepository userRepository;
    private final OfflineWalletRepository offlineWalletRepository;
    private final AccountRepository accountRepository;
    private final OfflineWalletTransactionRepository transactionRepository;
    private final LedgerRepository ledgerRepository;
    @Value("${offline.wallet.admin-max-balance}")
    private BigDecimal adminMaxBalance;

    @Value("${offline.wallet.admin-max-transaction}")
    private BigDecimal adminMaxTransaction;

    public OfflineWalletService(
            UserRepository userRepository,
            OfflineWalletRepository offlineWalletRepository, AccountRepository accountRepository, OfflineWalletTransactionRepository transactionRepository, LedgerRepository ledgerRepository) {

        this.userRepository = userRepository;
        this.offlineWalletRepository = offlineWalletRepository;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.ledgerRepository = ledgerRepository;
    }

    @Transactional
    public OfflineWallet createWallet(String email) {

        // 1. Find the authenticated user
        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        // 2. Check user status
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User account is not active");
        }

        // 3. Get the user's main account
        Account account = user.getAccount();

        if (account == null) {
            throw new ResourceNotFoundException(
                    "Main account not found");
        }

        if (account.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Main account is not active");
        }

        // 4. Prevent duplicate wallet creation
        if (offlineWalletRepository.existsByAccount_Id(account.getId())) {
            throw new IllegalStateException(
                    "Offline wallet already exists");
        }

        // 5. Create wallet with zero balance
        OfflineWallet wallet = new OfflineWallet();
        wallet.setAccount(account);

        // 6. Save wallet
        return offlineWalletRepository.save(wallet);
    }

    @Transactional(readOnly = true)
    public OfflineWallet getWallet(String email) {

        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        Account account = user.getAccount();

        if (account == null) {
            throw new ResourceNotFoundException("Main account not found");
        }

        return offlineWalletRepository.findByAccount_Id(account.getId())
                .orElseThrow(() ->
                        new ResourceNotFoundException("Offline wallet not found"));
    }

    @Transactional
    public OfflineWalletTransaction loadMoney(
            String email,
            BigDecimal amount,
            String idempotencyKey) {

        // 1. Validate amount
        if (idempotencyKey == null ||
                idempotencyKey.isBlank() ||
                idempotencyKey.length() > 100) {

            throw new IllegalArgumentException(
                    "A valid Idempotency-Key is required");
        }

        if (amount == null ||
                amount.compareTo(BigDecimal.ZERO) <= 0 ||
                amount.scale() > 2) {

            throw new IllegalArgumentException(
                    "Amount must be positive and have at most two decimal places");
        }
        // 2. Find authenticated user
        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User is not active");
        }

        // 3. Find user's main account
        Account account = user.getAccount();

        if (account == null) {
            throw new ResourceNotFoundException("Main account not found");
        }

        // 4. Lock main account first
        List<Account> lockedAccounts =
                accountRepository.findAccountsWithLock(
                        List.of(account.getId()));

        if (lockedAccounts.isEmpty()) {
            throw new ResourceNotFoundException("Account not found");
        }

        Account lockedAccount = lockedAccounts.get(0);

        if (lockedAccount.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalStateException("Main account is not active");
        }

        // 5. Lock offline wallet
        OfflineWallet wallet =
                offlineWalletRepository.findByAccountIdWithLock(
                                lockedAccount.getId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline wallet not found"));

        if (wallet.getStatus() != OfflineWalletStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Offline wallet is not active");
        }

        //check for duplicate request
        var existingTransaction =
                transactionRepository
                        .findByOfflineWallet_IdAndIdempotencyKey(
                                wallet.getId(),
                                idempotencyKey
                        );

        if (existingTransaction.isPresent()) {

            OfflineWalletTransaction existing =
                    existingTransaction.get();

            if (existing.getTransactionType()
                    != OfflineWalletTransactionType.LOAD ||
                    existing.getAmount().compareTo(amount) != 0) {

                throw new IllegalStateException(
                        "Idempotency key already used with different request");
            }

            return existing;
        }
        // 6. Check maximum transaction amount
        if (amount.compareTo(wallet.getMaxTransactionAmount()) > 0) {
            throw new IllegalStateException(
                    "Load amount exceeds the maximum transaction limit");
        }

// 7. Check maximum wallet balance
        BigDecimal newWalletBalance = wallet.getBalance().add(amount);

        if (newWalletBalance.compareTo(wallet.getMaxBalance()) > 0) {
            throw new IllegalStateException(
                    "Loading this amount would exceed the maximum wallet balance");
        }
        // 6. Check main account balance
        if (lockedAccount.getBalance().compareTo(amount) < 0) {
            throw new IllegalStateException(
                    "Insufficient main account balance");
        }

        // 7. Debit main account
        lockedAccount.setBalance(
                lockedAccount.getBalance().subtract(amount));

        // 8. Credit offline wallet
        wallet.setBalance(
                wallet.getBalance().add(amount));

        // 9. Create transaction record
        OfflineWalletTransaction transaction =
                new OfflineWalletTransaction();

        transaction.setOfflineWallet(wallet);
        transaction.setIdempotencyKey(idempotencyKey);
        transaction.setTransactionType(
                OfflineWalletTransactionType.LOAD);
        transaction.setAmount(amount);
        transaction.setStatus(
                OfflineWalletTransactionStatus.SUCCESS);
        transaction.setReference(
                "OW-" + UUID.randomUUID());

        // 10. Save transaction
        // 10. Save transaction
        OfflineWalletTransaction savedTransaction =
                transactionRepository.save(transaction);

// 11. Create corresponding ledger entries
        recordWalletLedgerEntries(
                savedTransaction,
                lockedAccount,
                wallet);

        return savedTransaction;
    }

    @Transactional
    public OfflineWalletTransaction withdrawMoney(
            String email,
            BigDecimal amount,
            String idempotencyKey) {

        if (idempotencyKey == null ||
                idempotencyKey.isBlank() ||
                idempotencyKey.length() > 100) {

            throw new IllegalArgumentException(
                    "A valid Idempotency-Key is required");
        }

        // 1. Validate amount
        if (amount == null ||
                amount.compareTo(BigDecimal.ZERO) <= 0 ||
                amount.scale() > 2) {
            throw new IllegalArgumentException(
                    "Amount must be positive and have at most two decimal places");
        }

        // 2. Find user
        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User is not active");
        }

        // 3. Find main account
        Account account = user.getAccount();

        if (account == null) {
            throw new ResourceNotFoundException("Main account not found");
        }

        // 4. Lock main account first
        List<Account> lockedAccounts =
                accountRepository.findAccountsWithLock(
                        List.of(account.getId()));

        if (lockedAccounts.isEmpty()) {
            throw new ResourceNotFoundException("Account not found");
        }

        Account lockedAccount = lockedAccounts.get(0);

        if (lockedAccount.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalStateException("Main account is not active");
        }

        // 5. Lock offline wallet
        OfflineWallet wallet =
                offlineWalletRepository.findByAccountIdWithLock(
                                lockedAccount.getId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline wallet not found"));

        if (wallet.getStatus() != OfflineWalletStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Offline wallet is not active");
        }

        // Check whether this request was already processed
        var existingTransaction =
                transactionRepository
                        .findByOfflineWallet_IdAndIdempotencyKey(
                                wallet.getId(),
                                idempotencyKey
                        );

        if (existingTransaction.isPresent()) {

            OfflineWalletTransaction existing =
                    existingTransaction.get();

            if (existing.getTransactionType()
                    != OfflineWalletTransactionType.WITHDRAW ||
                    existing.getAmount().compareTo(amount) != 0) {

                throw new IllegalStateException(
                        "Idempotency key already used with different request");
            }

            return existing;
        }

        // 6. Check available wallet balance
        if (wallet.getAvailableBalance().compareTo(amount) < 0) {
            throw new IllegalStateException(
                    "Insufficient available offline wallet balance");
        }

        // 7. Debit offline wallet
        wallet.setBalance(
                wallet.getBalance().subtract(amount));

        // 8. Credit main account
        lockedAccount.setBalance(
                lockedAccount.getBalance().add(amount));

        // 9. Create transaction record
        OfflineWalletTransaction transaction =
                new OfflineWalletTransaction();

        transaction.setOfflineWallet(wallet);
        transaction.setIdempotencyKey(idempotencyKey);
        transaction.setTransactionType(
                OfflineWalletTransactionType.WITHDRAW);
        transaction.setAmount(amount);
        transaction.setStatus(
                OfflineWalletTransactionStatus.SUCCESS);
        transaction.setReference(
                "OW-" + UUID.randomUUID());

        // 10. Save transaction
        OfflineWalletTransaction savedTransaction =
                transactionRepository.save(transaction);

        recordWalletLedgerEntries(
                savedTransaction,
                lockedAccount,
                wallet);

        return savedTransaction;
    }

    @Transactional(readOnly = true)
    public List<OfflineWalletTransaction> getTransactionHistory(String email) {

        // 1. Find authenticated user
        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        // 2. Find user's main account
        Account account = user.getAccount();

        if (account == null) {
            throw new ResourceNotFoundException("Main account not found");
        }

        // 3. Find offline wallet
        OfflineWallet wallet =
                offlineWalletRepository.findByAccount_Id(account.getId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline wallet not found"));

        // 4. Retrieve wallet transactions
        return transactionRepository
                .findByOfflineWallet_IdOrderByCreatedAtDesc(wallet.getId());
    }


    private void recordWalletLedgerEntries(
            OfflineWalletTransaction transaction,
            Account account,
            OfflineWallet wallet) {

        LedgerEntry debitEntry = new LedgerEntry();
        debitEntry.setOfflineWalletTransaction(transaction);
        debitEntry.setEntryType(EntryType.DEBIT);
        debitEntry.setAmount(transaction.getAmount());

        LedgerEntry creditEntry = new LedgerEntry();
        creditEntry.setOfflineWalletTransaction(transaction);
        creditEntry.setEntryType(EntryType.CREDIT);
        creditEntry.setAmount(transaction.getAmount());

        if (transaction.getTransactionType()
                == OfflineWalletTransactionType.LOAD) {

            debitEntry.setAccount(account);
            creditEntry.setOfflineWallet(wallet);

        } else if (transaction.getTransactionType()
                == OfflineWalletTransactionType.WITHDRAW) {

            debitEntry.setOfflineWallet(wallet);
            creditEntry.setAccount(account);

        } else {
            throw new IllegalStateException(
                    "Unsupported wallet transaction type");
        }

        ledgerRepository.saveAll(List.of(debitEntry, creditEntry));
    }

    @Transactional(readOnly = true)
    public OfflineWalletLimitResponseDTO getWalletLimits(String email) {

        OfflineWallet wallet = getWallet(email);

        return new OfflineWalletLimitResponseDTO(
                wallet.getBalance(),
                wallet.getMaxBalance(),
                wallet.getMaxTransactionAmount()
        );
    }

    @Transactional
    public OfflineWalletLimitResponseDTO updateWalletLimits(
            String email,
            BigDecimal maxBalance,
            BigDecimal maxTransactionAmount) {

        // 1. Validate requested limits
        if (maxBalance == null ||
                maxBalance.compareTo(BigDecimal.ZERO) <= 0 ||
                maxBalance.scale() > 2) {

            throw new IllegalArgumentException(
                    "Maximum wallet balance must be positive and have at most two decimal places");
        }

        if (maxTransactionAmount == null ||
                maxTransactionAmount.compareTo(BigDecimal.ZERO) <= 0 ||
                maxTransactionAmount.scale() > 2) {

            throw new IllegalArgumentException(
                    "Maximum transaction amount must be positive and have at most two decimal places");
        }

        // 2. Find authenticated user
        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        Account account = user.getAccount();

        if (account == null) {
            throw new ResourceNotFoundException("Main account not found");
        }

        // 3. Lock the wallet before changing limits
        OfflineWallet wallet =
                offlineWalletRepository.findByAccountIdWithLock(account.getId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException("Offline wallet not found"));

        // 4. Check wallet status
        if (wallet.getStatus() != OfflineWalletStatus.ACTIVE) {
            throw new IllegalStateException("Offline wallet is not active");
        }

        // 5. Enforce administrator ceilings
        if (maxBalance.compareTo(adminMaxBalance) > 0) {
            throw new IllegalArgumentException(
                    "Maximum wallet balance exceeds administrator limit");
        }

        if (maxTransactionAmount.compareTo(adminMaxTransaction) > 0) {
            throw new IllegalArgumentException(
                    "Maximum transaction amount exceeds administrator limit");
        }

        // 6. Transaction limit cannot exceed wallet balance limit
        if (maxTransactionAmount.compareTo(maxBalance) > 0) {
            throw new IllegalArgumentException(
                    "Maximum transaction amount cannot exceed maximum wallet balance");
        }

        // 7. New wallet limit cannot be below current balance
        if (maxBalance.compareTo(wallet.getBalance()) < 0) {
            throw new IllegalArgumentException(
                    "Maximum wallet balance cannot be below current wallet balance");
        }

        // 8. Update limits
        wallet.setMaxBalance(maxBalance);
        wallet.setMaxTransactionAmount(maxTransactionAmount);

        // 9. Save and return updated limits
        offlineWalletRepository.save(wallet);

        return new OfflineWalletLimitResponseDTO(
                wallet.getBalance(),
                wallet.getMaxBalance(),
                wallet.getMaxTransactionAmount()
        );
    }

}
