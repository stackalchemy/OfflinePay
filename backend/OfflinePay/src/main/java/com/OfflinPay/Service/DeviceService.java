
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
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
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

        String normalizedPublicKey = publicKey.trim();

// Validate ECDSA P-256 public key
        PublicKeyValidator.validateEcdsaP256PublicKey(normalizedPublicKey);

        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("User is not active");
        }

        // Prevent duplicate registration for the same user + public key.
        // Note: Without a DB unique constraint on a fixed-length hash of public_key,
        // concurrent requests can still race past this application-level check.
        List<Device> existingDevices =
                deviceRepository.findByUserIdAndPublicKey(user.getId(), normalizedPublicKey);

        for (Device existing : existingDevices) {
            if (existing.getStatus() == DeviceStatus.ACTIVE) {
                return existing;
            }
        }

        if (!existingDevices.isEmpty()) {
            throw new IllegalStateException(
                    "This device public key was previously revoked and cannot be re-registered");
        }

        Device device = new Device();

        device.setDeviceIdentifier(UUID.randomUUID().toString());
        device.setDeviceName(deviceName.trim());
        device.setUser(user);
        device.setPublicKey(normalizedPublicKey);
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

        // 2. Find and lock the user's main account (if present) and optional offline wallet
        // Lock order: Account -> OfflineWallet -> Device -> OfflineAuthorization
        Account account = user.getAccount();
        OfflineWallet wallet = null;

        if (account != null) {
            List<Account> lockedAccounts =
                    accountRepository.findAccountsWithLock(
                            List.of(account.getId()));

            if (lockedAccounts.isEmpty()) {
                throw new ResourceNotFoundException("Main account not found");
            }

            Account lockedAccount = lockedAccounts.get(0);

            Optional<OfflineWallet> walletOpt =
                    offlineWalletRepository.findByAccountIdWithLock(lockedAccount.getId());

            if (walletOpt.isPresent()) {
                wallet = walletOpt.get();
            }
        }

        // 3. Lock device after account and wallet (if present)
        Device device = deviceRepository
                .findByDeviceIdentifierWithLock(deviceIdentifier)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Device not found"));

        // 4. Verify ownership
        if (!device.getUser().getId().equals(user.getId())) {
            throw new AccessDeniedException(
                    "You cannot revoke another user's device");
        }

        if (device.getStatus() == DeviceStatus.REVOKED) {
            throw new IllegalStateException("Device is already revoked");
        }

        // 5. Revoke/expire active authorizations, release unused reserved funds, and revoke device
        return revokeLockedDeviceAndAuthorizations(device, wallet);
    }

    @Transactional
    public Device revokeDeviceAsAdmin(String adminEmail, String deviceIdentifier) {

        // 1. Validate active ADMIN caller
        User admin = userRepository.findByEmail(adminEmail)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Authenticated user not found"));

        if (admin.getStatus() != UserStatus.ACTIVE) {
            throw new AccessDeniedException("Authenticated user is not active");
        }

        if (admin.getRole() != UserRole.ADMIN) {
            throw new AccessDeniedException("Only administrators can revoke another user's device");
        }

        // 2. Preliminary unlocked lookup to identify the device owner and owner's account/wallet
        Device reference = deviceRepository
                .findByDeviceIdentifier(deviceIdentifier)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Device not found"));

        User owner = reference.getUser();
        if (owner == null || owner.getId() == null) {
            throw new IllegalStateException("Device owner information is missing");
        }
        Long ownerId = owner.getId();
        Account ownerAccount = owner.getAccount();

        // 3. Lock owner's resources in canonical order:
        //    Owner Account -> Owner OfflineWallet -> Device -> OfflineAuthorization
        //    (Supports inactive owners — intentionally does not require owner.status == ACTIVE.)
        OfflineWallet wallet = null;

        if (ownerAccount != null) {
            List<Account> lockedAccounts =
                    accountRepository.findAccountsWithLock(
                            List.of(ownerAccount.getId()));

            if (lockedAccounts.isEmpty()) {
                throw new ResourceNotFoundException("Owner main account not found");
            }

            Account lockedAccount = lockedAccounts.get(0);

            Optional<OfflineWallet> walletOpt =
                    offlineWalletRepository.findByAccountIdWithLock(lockedAccount.getId());

            if (walletOpt.isPresent()) {
                wallet = walletOpt.get();
            }
        }

        // 4. Lock device after owner account and wallet (if present)
        Device device = deviceRepository
                .findByDeviceIdentifierWithLock(deviceIdentifier)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Device not found"));

        // 5. Revalidate ownership and status after acquiring locks
        if (device.getUser() == null || !device.getUser().getId().equals(ownerId)) {
            throw new IllegalStateException("Device ownership changed during revocation");
        }

        if (device.getStatus() == DeviceStatus.REVOKED) {
            throw new IllegalStateException("Device is already revoked");
        }

        // 6. Revoke/expire active authorizations, release unused reserved funds, and revoke device
        return revokeLockedDeviceAndAuthorizations(device, wallet);
    }

    private Device revokeLockedDeviceAndAuthorizations(Device device, OfflineWallet wallet) {
        if (wallet != null) {
            List<OfflineAuthorization> activeAuthorizations =
                    authorizationRepository.findByDeviceIdAndStatus(
                            device.getId(),
                            OfflineAuthorizationStatus.ACTIVE
                    );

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

                // Set status according to expiry time (UTC)
                if (!authorization.getExpiresAt()
                        .isAfter(LocalDateTime.now(ZoneOffset.UTC))) {

                    authorization.setStatus(
                            OfflineAuthorizationStatus.EXPIRED);

                } else {

                    authorization.setStatus(
                            OfflineAuthorizationStatus.REVOKED);
                }

                authorizationRepository.save(authorization);
            }

            offlineWalletRepository.save(wallet);
        }

        device.setStatus(DeviceStatus.REVOKED);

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
