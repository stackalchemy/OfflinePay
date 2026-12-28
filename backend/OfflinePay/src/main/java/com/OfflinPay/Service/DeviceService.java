
package com.OfflinPay.Service;

import com.OfflinPay.Entity.*;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Repository.DeviceRepository;
import com.OfflinPay.Repository.UserRepository;
import com.OfflinPay.Repository.OfflineWalletRepository;
import com.OfflinPay.Repository.OfflineAuthorizationRepository;

import com.OfflinPay.Util.PublicKeyValidator;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import com.OfflinPay.Repository.AccountRepository;

@Service
public class DeviceService {

    private final DeviceRepository deviceRepository;
    private final UserRepository userRepository;
    private final OfflineWalletRepository offlineWalletRepository;
    private final OfflineAuthorizationRepository authorizationRepository;
    private final AccountRepository accountRepository;

    public DeviceService(
            DeviceRepository deviceRepository,
            UserRepository userRepository,
            OfflineWalletRepository offlineWalletRepository,
            OfflineAuthorizationRepository authorizationRepository, AccountRepository accountRepository) {

        this.deviceRepository = deviceRepository;
        this.userRepository = userRepository;
        this.offlineWalletRepository = offlineWalletRepository;
        this.authorizationRepository = authorizationRepository;
        this.accountRepository = accountRepository;
    }

    @Transactional
    public Device registerDevice(
            String email,
            String deviceName,
            String publicKey) {

        if (deviceName == null || deviceName.isBlank()) {
            throw new IllegalArgumentException("Device name is required");
        }

        if (publicKey == null || publicKey.isBlank()) {
            throw new IllegalArgumentException("Public key is required");
        }

// Validate ECDSA P-256 public key
        PublicKeyValidator.validateEcdsaP256PublicKey(publicKey);

        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User is not active");
        }

        Device device = new Device();

        device.setDeviceIdentifier(UUID.randomUUID().toString());
        device.setDeviceName(deviceName.trim());
        device.setUser(user);
        device.setPublicKey(publicKey);
        device.setStatus(DeviceStatus.ACTIVE);

        return deviceRepository.save(device);
    }

    @Transactional
    public Device revokeDevice(String email, String deviceIdentifier) {

        // 1. Find authenticated user
        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User is not active");
        }

        // 2. Lock device first

// 2. Find the user's main account
        Account account = user.getAccount();

        if (account == null) {
            throw new ResourceNotFoundException("Main account not found");
        }

// 3. Lock main account
        List<Account> lockedAccounts =
                accountRepository.findAccountsWithLock(
                        List.of(account.getId()));

        if (lockedAccounts.isEmpty()) {
            throw new ResourceNotFoundException("Main account not found");
        }

        Account lockedAccount = lockedAccounts.get(0);

// 4. Lock offline wallet
        OfflineWallet wallet = offlineWalletRepository
                .findByAccountIdWithLock(lockedAccount.getId())
                .orElseThrow(() ->
                        new ResourceNotFoundException("Offline wallet not found"));

// 5. Lock device after account and wallet
        Device device = deviceRepository
                .findByDeviceIdentifierWithLock(deviceIdentifier)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Device not found"));

// 6. Verify ownership
        if (!device.getUser().getId().equals(user.getId())) {
            throw new AccessDeniedException(
                    "You cannot revoke another user's device");
        }

        if (device.getStatus() == DeviceStatus.REVOKED) {
            throw new IllegalStateException("Device is already revoked");
        }


        // 5. Find active authorizations for this device
        List<OfflineAuthorization> activeAuthorizations =
                authorizationRepository.findByDeviceIdAndStatus(
                        device.getId(),
                        OfflineAuthorizationStatus.ACTIVE
                );

        // 6. Lock and revoke each authorization
        for (OfflineAuthorization reference : activeAuthorizations) {

            OfflineAuthorization authorization =
                    authorizationRepository
                            .findByAuthorizationIdWithLock(
                                    reference.getAuthorizationId())
                            .orElseThrow(() ->
                                    new ResourceNotFoundException(
                                            "Authorization not found"));

            // Recheck status after obtaining lock
            if (authorization.getStatus()
                    != OfflineAuthorizationStatus.ACTIVE) {
                continue;
            }

            BigDecimal remainingAmount =
                    authorization.getRemainingAmount();

            if (remainingAmount == null ||
                    remainingAmount.compareTo(BigDecimal.ZERO) < 0 ||
                    wallet.getReservedBalance().compareTo(remainingAmount) < 0) {

                throw new IllegalStateException(
                        "Invalid reserved balance state");
            }

            // Release unused reserved amount
            wallet.setReservedBalance(
                    wallet.getReservedBalance().subtract(remainingAmount));

            // Revoke authorization
            // Set status according to expiry time
            if (!authorization.getExpiresAt()
                    .isAfter(LocalDateTime.now())) {

                authorization.setStatus(
                        OfflineAuthorizationStatus.EXPIRED);

            } else {

                authorization.setStatus(
                        OfflineAuthorizationStatus.REVOKED);
            }

            authorizationRepository.save(authorization);
        }

        // 7. Revoke device
        device.setStatus(DeviceStatus.REVOKED);

        offlineWalletRepository.save(wallet);

        return deviceRepository.save(device);
    }


    @Transactional(readOnly = true)
    public List<Device> getMyDevices(String email) {

        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User is not active");
        }

        return deviceRepository.findByUserId(user.getId());
    }

    @Transactional(readOnly = true)
    public Device getMyDevice(String email, String deviceIdentifier) {

        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User is not active");
        }

        Device device = deviceRepository
                .findByDeviceIdentifier(deviceIdentifier)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Device not found"));

        if (!device.getUser().getId().equals(user.getId())) {
            throw new AccessDeniedException(
                    "You cannot access another user's device");
        }

        return device;
    }

    @Transactional(readOnly = true)
    public Device getActiveDevicePublicKey(String deviceIdentifier) {

        Device device = deviceRepository
                .findByDeviceIdentifier(deviceIdentifier)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Device not found"));

        if (device.getStatus() != DeviceStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Sender device is not active"
            );
        }

        return device;
    }

}
