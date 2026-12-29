
package com.OfflinPay.Service;

import com.OfflinPay.DTO.response.OfflineAuthorizationResponseDTO;
import com.OfflinPay.Entity.*;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Repository.DeviceRepository;
import com.OfflinPay.Repository.OfflineAuthorizationRepository;
import com.OfflinPay.Repository.OfflineWalletRepository;
import com.OfflinPay.Repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import com.OfflinPay.Repository.AccountRepository;
import java.util.List;

@Service
public class OfflineAuthorizationService {

    private final UserRepository userRepository;
    private final OfflineWalletRepository offlineWalletRepository;
    private final OfflineAuthorizationRepository authorizationRepository;
    private final DeviceRepository deviceRepository;
    private final AccountRepository accountRepository;
    private Clock clock = Clock.systemUTC();

    public OfflineAuthorizationService(
            UserRepository userRepository,
            OfflineWalletRepository offlineWalletRepository,
            OfflineAuthorizationRepository authorizationRepository,
            DeviceRepository deviceRepository, AccountRepository accountRepository) {

        this.userRepository = userRepository;
        this.offlineWalletRepository = offlineWalletRepository;
        this.authorizationRepository = authorizationRepository;
        this.deviceRepository = deviceRepository;
        this.accountRepository = accountRepository;
    }

    void setClock(Clock clock) {
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    private LocalDateTime utcNow() {
        return LocalDateTime.now(clock.withZone(ZoneOffset.UTC));
    }

    @Transactional(readOnly = true)
    public List<OfflineAuthorizationResponseDTO> getAuthorizations(String email) {

        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User is not active");
        }

        Account account = user.getAccount();

        if (account == null) {
            throw new ResourceNotFoundException("Main account not found");
        }

        OfflineWallet wallet = offlineWalletRepository
                .findByAccount_Id(account.getId())
                .orElseThrow(() ->
                        new ResourceNotFoundException("Offline wallet not found"));

        return authorizationRepository
                .findByOfflineWalletId(wallet.getId())
                .stream()
                .map(OfflineAuthorizationResponseDTO::fromEntity)
                .toList();
    }

    @Transactional
    public OfflineAuthorization createAuthorization(
            String email,
            BigDecimal amount,
            LocalDateTime expiresAt,
            String deviceIdentifier) {

        // 1. Validate authorization amount
        if (amount == null ||
                amount.compareTo(BigDecimal.ZERO) <= 0 ||
                amount.scale() > 2) {

            throw new IllegalArgumentException(
                    "Authorization amount must be positive and have at most two decimal places");
        }

        // 2. Validate expiry (UTC)
        if (expiresAt == null ||
                !expiresAt.isAfter(utcNow())) {

            throw new IllegalArgumentException(
                    "Authorization expiry must be in the future");
        }

        // 3. Find authenticated user
        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User is not active");
        }
        // Verify device identifier

// 1. Validate device identifier
        if (deviceIdentifier == null || deviceIdentifier.isBlank()) {
            throw new IllegalArgumentException(
                    "Device identifier is required");
        }

// 2. Find main account
        Account account = user.getAccount();

        if (account == null) {
            throw new ResourceNotFoundException(
                    "Main account not found");
        }

// 3. Lock main account
        List<Account> lockedAccounts =
                accountRepository.findAccountsWithLock(
                        List.of(account.getId()));

        if (lockedAccounts.isEmpty()) {
            throw new ResourceNotFoundException(
                    "Main account not found");
        }

        Account lockedAccount = lockedAccounts.get(0);

        if (lockedAccount.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Main account is not active");
        }

// 4. Lock offline wallet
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

// 5. Lock device
        Device device = deviceRepository
                .findByDeviceIdentifierWithLock(deviceIdentifier)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Device not found"));

// 6. Verify device ownership
        if (!device.getUser().getId().equals(user.getId())) {
            throw new AccessDeniedException(
                    "This device does not belong to the authenticated user");
        }

// 7. Verify device status
        if (device.getStatus() != DeviceStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Device is not active");
        }


        // 6. Calculate available balance
        BigDecimal availableBalance =
                wallet.getAvailableBalance();

        // 7. Check available balance
        if (availableBalance.compareTo(amount) < 0) {
            throw new IllegalStateException(
                    "Insufficient available wallet balance");
        }

        // 8. Reserve funds
        wallet.setReservedBalance(
                wallet.getReservedBalance().add(amount));

        offlineWalletRepository.save(wallet);

        // 9. Create authorization
        OfflineAuthorization authorization =
                new OfflineAuthorization();

        authorization.setOfflineWallet(wallet);
        authorization.setAuthorizedAmount(amount);
        authorization.setRemainingAmount(amount);
        authorization.setExpiresAt(expiresAt);
        authorization.setDevice(device);
        authorization.setStatus(
                OfflineAuthorizationStatus.ACTIVE);

        // 10. Save authorization
        return authorizationRepository.save(authorization);
    }


    @Transactional
    public OfflineAuthorization revokeAuthorization(
            String email,
            String authorizationId) {

        // 1. Find authenticated user
        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User is not active");
        }

        if (user.getRole() == null) {
            throw new AccessDeniedException("User role is missing");
        }

        // 2. Find authorization to identify its wallet

// 2. Find authorization to identify its wallet
        OfflineAuthorization reference =
                authorizationRepository.findByAuthorizationId(authorizationId)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Authorization not found"));

        Long walletId = reference.getOfflineWallet().getId();

// 3. Find wallet's account
        OfflineWallet walletReference =
                offlineWalletRepository.findById(walletId)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline wallet not found"));

        Account accountReference = walletReference.getAccount();

        if (accountReference == null) {
            throw new ResourceNotFoundException("Main account not found");
        }

// 4. Lock main account
        List<Account> lockedAccounts =
                accountRepository.findAccountsWithLock(
                        List.of(accountReference.getId()));

        if (lockedAccounts.isEmpty()) {
            throw new ResourceNotFoundException("Main account not found");
        }

// 5. Lock offline wallet
        OfflineWallet wallet =
                offlineWalletRepository.findByAccountIdWithLock(
                                accountReference.getId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline wallet not found"));

// 6. Verify wallet identity
        if (!wallet.getId().equals(walletId)) {
            throw new IllegalStateException("Authorization wallet mismatch");
        }

        // 4. Lock and reload authorization
        OfflineAuthorization authorization =
                authorizationRepository
                        .findByAuthorizationIdWithLock(authorizationId)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Authorization not found"));

        // 5. Verify authorization belongs to the locked wallet
        if (!authorization.getOfflineWallet().getId().equals(walletId)) {
            throw new IllegalStateException(
                    "Authorization wallet mismatch");
        }

        // 6. Verify ownership for USER
        if (user.getRole() == UserRole.USER) {

            if (!wallet.getAccount().getUser().getId().equals(user.getId())) {
                throw new AccessDeniedException(
                        "You cannot revoke another user's authorization");
            }

        } else if (user.getRole() != UserRole.ADMIN) {

            throw new AccessDeniedException("Unauthorized role");
        }

        // 7. Only active authorizations can be revoked
        if (authorization.getStatus()
                != OfflineAuthorizationStatus.ACTIVE) {

            throw new IllegalStateException(
                    "Only active authorizations can be revoked");
        }

        // 8. Determine whether authorization has expired (UTC)
        boolean expired = !authorization.getExpiresAt()
                .isAfter(utcNow());

// 9. Release only unused reserved amount
        BigDecimal remainingAmount = authorization.getRemainingAmount();

        if (remainingAmount == null ||
                remainingAmount.compareTo(BigDecimal.ZERO) < 0 ||
                wallet.getReservedBalance().compareTo(remainingAmount) < 0) {

            throw new IllegalStateException(
                    "Invalid reserved balance state");
        }

// 10. Release unused reserved funds
        wallet.setReservedBalance(
                wallet.getReservedBalance().subtract(remainingAmount));

// 11. Set the correct final status
        authorization.setStatus(
                expired
                        ? OfflineAuthorizationStatus.EXPIRED
                        : OfflineAuthorizationStatus.REVOKED
        );

        offlineWalletRepository.save(wallet);

        // Ensure associated device identifier is initialized before leaving transaction
        if (authorization.getDevice() != null) {
            authorization.getDevice().getDeviceIdentifier();
        }

        return authorizationRepository.save(authorization);

    }

    @Transactional
    public void expireAuthorization(String authorizationId) {

        // 1. Find authorization to identify its wallet

// 1. Find authorization to identify its wallet
        OfflineAuthorization reference =
                authorizationRepository.findByAuthorizationId(authorizationId)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Authorization not found"));

// 2. Identify the main account
        OfflineWallet walletReference =
                offlineWalletRepository.findById(
                                reference.getOfflineWallet().getId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline wallet not found"));

        Account accountReference = walletReference.getAccount();

        if (accountReference == null) {
            throw new ResourceNotFoundException("Main account not found");
        }

// 3. Lock main account
        List<Account> lockedAccounts =
                accountRepository.findAccountsWithLock(
                        List.of(accountReference.getId()));

        if (lockedAccounts.isEmpty()) {
            throw new ResourceNotFoundException("Main account not found");
        }

// 4. Lock offline wallet
        OfflineWallet wallet =
                offlineWalletRepository.findByAccountIdWithLock(
                                accountReference.getId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline wallet not found"));

        if (!wallet.getId().equals(walletReference.getId())) {
            throw new IllegalStateException("Authorization wallet mismatch");
        }

        // 3. Lock and reload authorization
        OfflineAuthorization authorization =
                authorizationRepository
                        .findByAuthorizationIdWithLock(authorizationId)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Authorization not found"));

        // 4. Skip if already processed
        if (authorization.getStatus()
                != OfflineAuthorizationStatus.ACTIVE) {
            return;
        }

        // 5. Confirm expiry has actually occurred (UTC)
        if (authorization.getExpiresAt().isAfter(utcNow())) {
            return;
        }

        // 6. Get unused authorized amount
        BigDecimal remainingAmount =
                authorization.getRemainingAmount();

        if (remainingAmount == null ||
                remainingAmount.compareTo(BigDecimal.ZERO) < 0 ||
                wallet.getReservedBalance().compareTo(remainingAmount) < 0) {

            throw new IllegalStateException(
                    "Invalid reserved balance state");
        }

        // 7. Release unused reserved funds
        wallet.setReservedBalance(
                wallet.getReservedBalance().subtract(remainingAmount));

        // 8. Mark authorization as expired
        authorization.setStatus(
                OfflineAuthorizationStatus.EXPIRED);

        // 9. Save changes
        offlineWalletRepository.save(wallet);
        authorizationRepository.save(authorization);
    }


}
