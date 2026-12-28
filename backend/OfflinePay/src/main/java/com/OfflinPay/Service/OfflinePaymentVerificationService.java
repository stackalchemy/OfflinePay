
package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.OfflinePaymentPacketDTO;
import com.OfflinPay.Entity.Account;
import com.OfflinPay.Entity.AccountStatus;
import com.OfflinPay.Entity.Device;
import com.OfflinPay.Entity.DeviceStatus;
import com.OfflinPay.Entity.OfflineAuthorization;
import com.OfflinPay.Entity.OfflineAuthorizationStatus;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.DeviceRepository;
import com.OfflinPay.Repository.OfflineAuthorizationRepository;
import com.OfflinPay.Util.DeviceSignatureVerifier;
import com.OfflinPay.Util.PaymentSigningPayload;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

@Service
public class OfflinePaymentVerificationService {

    private final DeviceRepository deviceRepository;
    private final OfflineAuthorizationRepository authorizationRepository;
    private final AccountRepository accountRepository;

    public OfflinePaymentVerificationService(
            DeviceRepository deviceRepository,
            OfflineAuthorizationRepository authorizationRepository,
            AccountRepository accountRepository) {

        this.deviceRepository = deviceRepository;
        this.authorizationRepository = authorizationRepository;
        this.accountRepository = accountRepository;
    }

    // Normal QR packet verification.
    @Transactional(readOnly = true)
    public boolean verifyPaymentPacket(OfflinePaymentPacketDTO packet) {

        validatePacketStructure(packet);

        Account receiverAccount = accountRepository
                .findByAccountNumber(packet.receiverAccountNumber())
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Receiver account not found"));

        OfflineAuthorization authorization =
                authorizationRepository
                        .findByAuthorizationId(packet.authorizationId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline authorization not found"));

        return verifyAgainstRecords(
                packet,
                receiverAccount,
                authorization,
                null
        );
    }

    // Settlement verification using already-locked records.
    @Transactional(readOnly = true)
    public boolean verifyPaymentPacket(
            OfflinePaymentPacketDTO packet,
            Account lockedReceiverAccount,
            OfflineAuthorization lockedAuthorization,
            Device lockedSenderDevice) {

        validatePacketStructure(packet);

        if (lockedSenderDevice == null) {
            throw new IllegalArgumentException(
                    "Locked sender device is required");
        }

        return verifyAgainstRecords(
                packet,
                lockedReceiverAccount,
                lockedAuthorization,
                lockedSenderDevice
        );
    }

    private void validatePacketStructure(
            OfflinePaymentPacketDTO packet) {

        if (packet == null) {
            throw new IllegalArgumentException(
                    "Payment packet is required");
        }

        if (!Integer.valueOf(1).equals(packet.packetVersion())) {
            throw new IllegalArgumentException(
                    "Unsupported payment packet version");
        }

        if (isBlank(packet.paymentId()) ||
                isBlank(packet.senderDeviceIdentifier()) ||
                isBlank(packet.authorizationId()) ||
                isBlank(packet.receiverAccountNumber()) ||
                isBlank(packet.amount()) ||
                isBlank(packet.currency()) ||
                isBlank(packet.signature())) {

            throw new IllegalArgumentException(
                    "Required payment packet fields are missing");
        }

        BigDecimal amount = parseAmount(packet.amount());

        if (amount.compareTo(BigDecimal.ZERO) <= 0 ||
                amount.scale() > 2) {

            throw new IllegalArgumentException(
                    "Invalid payment amount");
        }

        if (!"INR".equals(packet.currency())) {
            throw new IllegalArgumentException(
                    "Unsupported currency");
        }

        if (packet.createdAt() == null ||
                packet.expiresAt() == null ||
                packet.createdAt() <= 0 ||
                packet.expiresAt() <= packet.createdAt()) {

            throw new IllegalArgumentException(
                    "Invalid payment timestamps");
        }

        LocalDateTime now =
                LocalDateTime.now(ZoneOffset.UTC);

        LocalDateTime createdAt =
                LocalDateTime.ofInstant(
                        Instant.ofEpochMilli(packet.createdAt()),
                        ZoneOffset.UTC);

        LocalDateTime expiresAt =
                LocalDateTime.ofInstant(
                        Instant.ofEpochMilli(packet.expiresAt()),
                        ZoneOffset.UTC);

        if (createdAt.isAfter(now) ||
                !expiresAt.isAfter(now)) {

            throw new IllegalArgumentException(
                    "Payment packet is expired or has an invalid creation time");
        }
    }

    private boolean verifyAgainstRecords(
            OfflinePaymentPacketDTO packet,
            Account receiverAccount,
            OfflineAuthorization authorization,
            Device device) {

        // 1. Validate receiver account.
        if (receiverAccount == null ||
                receiverAccount.getStatus() != AccountStatus.ACTIVE ||
                !receiverAccount.getAccountNumber()
                        .equals(packet.receiverAccountNumber())) {

            throw new IllegalStateException(
                    "Receiver account is invalid or inactive");
        }

        // 2. Validate authorization.
        if (authorization == null ||
                authorization.getStatus()
                        != OfflineAuthorizationStatus.ACTIVE) {

            throw new IllegalStateException(
                    "Offline authorization is not active");
        }

        if (authorization.getDevice() == null ||
                authorization.getOfflineWallet() == null) {

            throw new IllegalStateException(
                    "Authorization relationships are invalid");
        }

        if (authorization.getDevice().getDeviceIdentifier() == null ||
                !authorization.getDevice().getDeviceIdentifier()
                        .equals(packet.senderDeviceIdentifier())) {

            throw new IllegalStateException(
                    "Authorization does not belong to sender device");
        }

        if (authorization.getExpiresAt() == null ||
                !authorization.getExpiresAt().isAfter(
                        LocalDateTime.now(ZoneOffset.UTC))) {

            throw new IllegalStateException(
                    "Offline authorization has expired");
        }

        // 3. Validate authorization amount.
        BigDecimal amount = parseAmount(packet.amount());

        if (authorization.getAuthorizedAmount() == null ||
                authorization.getRemainingAmount() == null ||
                authorization.getRemainingAmount()
                        .compareTo(BigDecimal.ZERO) < 0 ||
                authorization.getRemainingAmount()
                        .compareTo(authorization.getAuthorizedAmount()) > 0) {

            throw new IllegalStateException(
                    "Offline authorization consistency violation");
        }

        if (authorization.getRemainingAmount()
                .compareTo(amount) < 0) {

            throw new IllegalStateException(
                    "Insufficient authorized amount");
        }

        // 4. Load device only for normal QR verification.
        // Settlement passes the already-locked device.
        if (device == null) {
            device = deviceRepository
                    .findByDeviceIdentifier(
                            packet.senderDeviceIdentifier())
                    .orElseThrow(() ->
                            new ResourceNotFoundException(
                                    "Sender device not found"));
        }

        // 5. Validate sender device.
        if (device.getStatus() != DeviceStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Sender device is not active");
        }

        if (device.getDeviceIdentifier() == null ||
                !device.getDeviceIdentifier()
                        .equals(packet.senderDeviceIdentifier())) {

            throw new IllegalStateException(
                    "Sender device identifier mismatch");
        }

        if (!device.getId().equals(
                authorization.getDevice().getId())) {

            throw new IllegalStateException(
                    "Authorization device mismatch");
        }

        // 6. Reconstruct the exact signed payload.
        String signingPayload = PaymentSigningPayload.create(
                packet.packetVersion(),
                packet.paymentId(),
                packet.senderDeviceIdentifier(),
                packet.authorizationId(),
                packet.receiverAccountNumber(),
                packet.amount(),
                packet.currency(),
                packet.createdAt(),
                packet.expiresAt()
        );

        // 7. Verify ECDSA digital signature.
        boolean signatureValid = DeviceSignatureVerifier.verify(
                device.getPublicKey(),
                signingPayload,
                packet.signature()
        );

        if (!signatureValid) {
            throw new IllegalArgumentException(
                    "Invalid payment packet signature");
        }

        return true;
    }

    private BigDecimal parseAmount(String amount) {

        try {
            return new BigDecimal(amount);
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException(
                    "Invalid payment amount");
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
