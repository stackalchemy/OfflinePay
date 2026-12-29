
package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.OfflinePaymentPacketDTO;
import com.OfflinPay.DTO.request.OfflinePaymentSyncRequestDTO;
import com.OfflinPay.DTO.response.OfflinePaymentSyncResponseDTO;
import com.OfflinPay.Entity.*;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.DeviceRepository;
import com.OfflinPay.Repository.LedgerRepository;
import com.OfflinPay.Repository.OfflineAuthorizationRepository;
import com.OfflinPay.Repository.OfflineWalletRepository;
import com.OfflinPay.Repository.PaymentRepository;
import com.OfflinPay.Repository.UserRepository;
import com.OfflinPay.Util.PaymentPacketFingerprint;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

@Service
public class OfflinePaymentSyncService {

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final OfflineWalletRepository walletRepository;
    private final OfflineAuthorizationRepository authorizationRepository;
    private final PaymentRepository paymentRepository;
    private final LedgerRepository ledgerRepository;
    private final OfflinePaymentVerificationService verificationService;
    private final DeviceRepository deviceRepository;

    public OfflinePaymentSyncService(
            UserRepository userRepository,
            AccountRepository accountRepository,
            OfflineWalletRepository walletRepository,
            OfflineAuthorizationRepository authorizationRepository,
            PaymentRepository paymentRepository,
            LedgerRepository ledgerRepository,
            OfflinePaymentVerificationService verificationService, DeviceRepository deviceRepository) {

        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.walletRepository = walletRepository;
        this.authorizationRepository = authorizationRepository;
        this.paymentRepository = paymentRepository;
        this.ledgerRepository = ledgerRepository;
        this.verificationService = verificationService;
        this.deviceRepository = deviceRepository;
    }

    @Transactional(rollbackFor = Exception.class)
    public OfflinePaymentSyncResponseDTO synchronizePayment(
            String receiverEmail,
            OfflinePaymentSyncRequestDTO request) {

        OfflinePaymentPacketDTO packet = request.packet();
        String packetFingerprint =
                PaymentPacketFingerprint.calculate(packet);

        // 1. Validate payment ID.
        if (packet.paymentId() == null ||
                packet.paymentId().isBlank() ||
                packet.paymentId().length() > 100) {

            throw new IllegalArgumentException(
                    "Invalid payment ID");
        }

        // 2. Parse payment amount.
        BigDecimal amount;

        try {
            amount = new BigDecimal(packet.amount());
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException(
                    "Invalid payment amount");
        }

        if (amount.compareTo(BigDecimal.ZERO) <= 0 ||
                amount.scale() > 2) {

            throw new IllegalArgumentException(
                    "Invalid payment amount");
        }

        // 3. Identify authenticated receiver.
        User receiver = userRepository.findByEmail(receiverEmail)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Authenticated receiver not found"));

        if (receiver.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Receiver account is not active");
        }

        // 4. Preliminary authorization lookup.
        // Used only to identify the sender's wallet/account.
        OfflineAuthorization preliminaryAuthorization =
                authorizationRepository
                        .findByAuthorizationId(packet.authorizationId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline authorization not found"));

        OfflineWallet preliminaryWallet =
                preliminaryAuthorization.getOfflineWallet();

        if (preliminaryWallet == null ||
                preliminaryWallet.getAccount() == null) {

            throw new IllegalStateException(
                    "Authorization wallet is invalid");
        }

        Long senderAccountId =
                preliminaryWallet.getAccount().getId();

        // 5. Lock sender and receiver accounts.
        // Repository query orders account locks by account ID.
        List<Account> lockedAccounts =
                accountRepository.findPaymentAccountsWithLock(
                        senderAccountId,
                        packet.receiverAccountNumber());

        Account senderAccount = lockedAccounts.stream()
                .filter(account ->
                        account.getId().equals(senderAccountId))
                .findFirst()
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Sender account not found"));

        Account receiverAccount = lockedAccounts.stream()
                .filter(account ->
                        account.getAccountNumber().equals(
                                packet.receiverAccountNumber()))
                .findFirst()
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Receiver account not found"));

        if (senderAccount.getId().equals(receiverAccount.getId())) {
            throw new IllegalArgumentException(
                    "Sender and receiver accounts must be different");
        }

        // 6. Verify receiver ownership.
        if (receiverAccount.getUser() == null ||
                !receiverAccount.getUser().getId()
                        .equals(receiver.getId())) {

            throw new IllegalStateException(
                    "Receiver account does not belong to authenticated user");
        }

        if (receiverAccount.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Receiver account is not active");
        }

        if (senderAccount.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Sender account is not active");
        }

        // 7. Check whether this payment was already settled (locking read before device/wallet/auth
        // status checks so retrying an already-settled packet succeeds even if the authorization
        // later expired/exhausted or the sender device was later revoked).
        var existingPayment =
                paymentRepository.findByIdempotencyKeyWithLock(
                        packet.paymentId());

        if (existingPayment.isPresent()) {

            PaymentTransaction existing = existingPayment.get();

            boolean samePayment =
                    existing.getSenderAccount().getId()
                            .equals(senderAccount.getId()) &&
                            existing.getReceiverAccount().getId()
                                    .equals(receiverAccount.getId()) &&
                            existing.getAmount().compareTo(amount) == 0 &&
                            existing.getPacketFingerprint() != null &&
                            existing.getPacketFingerprint().equals(packetFingerprint);

            if (!samePayment) {
                throw new IllegalStateException(
                        "Payment ID already used with different payment details");
            }

            return new OfflinePaymentSyncResponseDTO(
                    packet.paymentId(),
                    existing.getTransactionReference(),
                    existing.getStatus(),
                    "Payment was already synchronized."
            );
        }

        // 8. Lock sender's offline wallet.
        OfflineWallet wallet =
                walletRepository.findByAccountIdWithLock(
                                senderAccount.getId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Sender offline wallet not found"));

        if (wallet.getStatus() != OfflineWalletStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Sender offline wallet is not active");
        }


// 9. Lock sender device before locking authorization.
        Device senderDevice = deviceRepository
                .findByDeviceIdentifierWithLock(
                        packet.senderDeviceIdentifier())
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Sender device not found"));

        if (senderDevice.getStatus() != DeviceStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Sender device is not active");
        }


        if (senderDevice.getUser() == null ||
                !senderDevice.getUser().getId()
                        .equals(senderAccount.getUser().getId())) {

            throw new IllegalStateException(
                    "Sender device does not belong to sender account");
        }

        // 9. Lock authorization.
        OfflineAuthorization authorization =
                authorizationRepository
                        .findByAuthorizationIdWithLock(
                                packet.authorizationId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline authorization not found"));

        // 10. Verify authorization-wallet relationship.
        if (!authorization.getOfflineWallet().getId()
                .equals(wallet.getId())) {

            throw new IllegalStateException(
                    "Authorization does not belong to sender wallet");
        }

        // Recheck duplicate with a locking read after acquiring wallet and authorization locks.
        // Prevents MySQL REPEATABLE READ snapshot misses during concurrent first-time syncs.
        var duplicatePayment =
                paymentRepository.findByIdempotencyKeyWithLock(packet.paymentId());

        if (duplicatePayment.isPresent()) {

            PaymentTransaction existing = duplicatePayment.get();

            boolean samePayment =
                    existing.getSenderAccount().getId()
                            .equals(senderAccount.getId()) &&
                            existing.getReceiverAccount().getId()
                                    .equals(receiverAccount.getId()) &&
                            existing.getAmount().compareTo(amount) == 0 &&
                            existing.getPacketFingerprint() != null &&
                            existing.getPacketFingerprint().equals(packetFingerprint);

            if (!samePayment) {
                throw new IllegalStateException(
                        "Payment ID already used with different payment details");
            }

            return new OfflinePaymentSyncResponseDTO(
                    packet.paymentId(),
                    existing.getTransactionReference(),
                    existing.getStatus(),
                    "Payment was already synchronized."
            );
        }

        // 11. Verify the signed packet.
        // Existing verification checks signature, device,
        // expiry, receiver account and authorization.
        verificationService.verifyPaymentPacket(
                packet,
                receiverAccount,
                authorization,
                senderDevice
        );
        // 12. Recheck locked authorization state.
        // Verify authorization amount consistency.
        if (authorization.getAuthorizedAmount() == null ||
                authorization.getRemainingAmount() == null ||
                authorization.getRemainingAmount()
                        .compareTo(BigDecimal.ZERO) < 0 ||
                authorization.getRemainingAmount()
                        .compareTo(authorization.getAuthorizedAmount()) > 0) {

            throw new IllegalStateException(
                    "Offline authorization consistency violation");
        }
        if (authorization.getStatus() !=
                OfflineAuthorizationStatus.ACTIVE) {

            throw new IllegalStateException(
                    "Offline authorization is not active");
        }

        LocalDateTime now =
                LocalDateTime.now(ZoneOffset.UTC);

        if (authorization.getExpiresAt() == null ||
                !authorization.getExpiresAt().isAfter(now)) {

            throw new IllegalStateException(
                    "Offline authorization has expired");
        }

        if (authorization.getRemainingAmount() == null ||
                authorization.getRemainingAmount()
                        .compareTo(amount) < 0) {

            throw new IllegalStateException(
                    "Insufficient authorized amount");
        }

        // 13. Validate wallet limits and balances.
        // Verify wallet balance invariants.
        if (wallet.getBalance() == null ||
                wallet.getReservedBalance() == null ||
                wallet.getReservedBalance().compareTo(BigDecimal.ZERO) < 0 ||
                wallet.getReservedBalance().compareTo(wallet.getBalance()) > 0) {

            throw new IllegalStateException(
                    "Offline wallet balance consistency violation");
        }

        // Validate wallet transaction limit.
        if (wallet.getMaxTransactionAmount() == null) {
            throw new IllegalStateException(
                    "Wallet transaction limit is not configured");
        }

// Check maximum transaction amount.

        if (amount.compareTo(wallet.getMaxTransactionAmount()) > 0) {
            throw new IllegalStateException(
                    "Payment exceeds wallet transaction limit");
        }

        if (wallet.getBalance().compareTo(amount) < 0) {
            throw new IllegalStateException(
                    "Insufficient offline wallet balance");
        }

        if (wallet.getReservedBalance().compareTo(amount) < 0) {
            throw new IllegalStateException(
                    "Insufficient reserved wallet balance");
        }

        // 14. Debit sender's offline wallet.
        wallet.setBalance(
                wallet.getBalance().subtract(amount));

        wallet.setReservedBalance(
                wallet.getReservedBalance().subtract(amount));

        // 15. Consume authorization amount.
        BigDecimal remainingAmount =
                authorization.getRemainingAmount().subtract(amount);

        authorization.setRemainingAmount(remainingAmount);

        if (remainingAmount.compareTo(BigDecimal.ZERO) == 0) {
            authorization.setStatus(
                    OfflineAuthorizationStatus.EXHAUSTED);
        }

        // 16. Credit receiver's main account.
        // 16. Validate receiver account balance.
        if (receiverAccount.getBalance() == null) {
            throw new IllegalStateException(
                    "Receiver account balance is not initialized");
        }

// 17. Credit receiver's main account.
        receiverAccount.setBalance(
                receiverAccount.getBalance().add(amount));

        // 17. Create payment transaction.
        PaymentTransaction transaction =
                new PaymentTransaction();

        transaction.setTransactionReference(
                "OFF-" + UUID.randomUUID());

        transaction.setSenderAccount(senderAccount);
        transaction.setReceiverAccount(receiverAccount);
        transaction.setAmount(amount);
        transaction.setStatus(TransactionStatus.SUCCESS);
        transaction.setCompletedAt(now);
        transaction.setIdempotencyKey(packet.paymentId());
        transaction.setPacketFingerprint(packetFingerprint);

        PaymentTransaction savedTransaction =
                paymentRepository.save(transaction);

        // 18. Create sender wallet debit ledger entry.
        LedgerEntry debitEntry = new LedgerEntry();

        debitEntry.setPaymentTransaction(savedTransaction);
        debitEntry.setOfflineWallet(wallet);
        debitEntry.setEntryType(EntryType.DEBIT);
        debitEntry.setAmount(amount);

        // 19. Create receiver account credit ledger entry.
        LedgerEntry creditEntry = new LedgerEntry();

        creditEntry.setPaymentTransaction(savedTransaction);
        creditEntry.setAccount(receiverAccount);
        creditEntry.setEntryType(EntryType.CREDIT);
        creditEntry.setAmount(amount);

        ledgerRepository.saveAll(
                List.of(debitEntry, creditEntry));

        // Managed entities are updated by JPA dirty checking.
        // All changes commit together.

        return new OfflinePaymentSyncResponseDTO(
                packet.paymentId(),
                savedTransaction.getTransactionReference(),
                TransactionStatus.SUCCESS,
                "Offline payment settled successfully."
        );
    }
}
