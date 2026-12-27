
package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.OfflinePaymentPacketDTO;
import com.OfflinPay.Entity.Device;
import com.OfflinPay.Entity.DeviceStatus;
import com.OfflinPay.Entity.OfflineAuthorization;
import com.OfflinPay.Entity.OfflineAuthorizationStatus;
import com.OfflinPay.Exception.ResourceNotFoundException;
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

    public OfflinePaymentVerificationService(
            DeviceRepository deviceRepository,
            OfflineAuthorizationRepository authorizationRepository) {

        this.deviceRepository = deviceRepository;
        this.authorizationRepository = authorizationRepository;
    }

    @Transactional(readOnly = true)
    public boolean verifyPaymentPacket(OfflinePaymentPacketDTO packet) {

        // 1. Validate packet version
        if (packet.packetVersion() != 1) {
            throw new IllegalArgumentException(
                    "Unsupported payment packet version");
        }

        // 2. Validate amount
        BigDecimal amount;

        try {
            amount = new BigDecimal(packet.amount());
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException("Invalid payment amount");
        }

        if (amount.compareTo(BigDecimal.ZERO) <= 0 ||
                amount.scale() > 2) {
            throw new IllegalArgumentException("Invalid payment amount");
        }

        // 3. Validate currency
        if (!"INR".equals(packet.currency())) {
            throw new IllegalArgumentException("Unsupported currency");
        }

        // 4. Validate timestamps
        if (packet.createdAt() <= 0 ||
                packet.expiresAt() <= packet.createdAt()) {
            throw new IllegalArgumentException("Invalid payment timestamps");
        }

        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);

        LocalDateTime createdAt =
                LocalDateTime.ofInstant(
                        Instant.ofEpochMilli(packet.createdAt()),
                        ZoneOffset.UTC);

        LocalDateTime expiresAt =
                LocalDateTime.ofInstant(
                        Instant.ofEpochMilli(packet.expiresAt()),
                        ZoneOffset.UTC);

        if (createdAt.isAfter(now) || !expiresAt.isAfter(now)) {
            throw new IllegalArgumentException(
                    "Payment packet is expired or has an invalid creation time");
        }

        // 5. Find sender device
        Device device = deviceRepository
                .findByDeviceIdentifier(packet.senderDeviceIdentifier())
                .orElseThrow(() ->
                        new ResourceNotFoundException("Sender device not found"));

        if (device.getStatus() != DeviceStatus.ACTIVE) {
            throw new IllegalStateException("Sender device is not active");
        }

        // 6. Find authorization
        OfflineAuthorization authorization =
                authorizationRepository
                        .findByAuthorizationId(packet.authorizationId())
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Offline authorization not found"));

        if (authorization.getStatus() !=
                OfflineAuthorizationStatus.ACTIVE) {
            throw new IllegalStateException(
                    "Offline authorization is not active");
        }

        // 7. Verify authorization-device relationship
        if (authorization.getDevice() == null ||
                !authorization.getDevice()
                        .getDeviceIdentifier()
                        .equals(device.getDeviceIdentifier())) {

            throw new IllegalStateException(
                    "Authorization does not belong to sender device");
        }

        // 8. Verify authorization expiry
        if (!authorization.getExpiresAt().isAfter(now)) {
            throw new IllegalStateException(
                    "Offline authorization has expired");
        }

        // 9. Verify authorization amount
        if (authorization.getRemainingAmount() == null ||
                authorization.getRemainingAmount().compareTo(amount) < 0) {

            throw new IllegalStateException(
                    "Insufficient authorized amount");
        }

        // 10. Reconstruct exact signing payload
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
        System.out.println("JAVA SIGNING PAYLOAD:");
        System.out.println(signingPayload);

        System.out.println("JAVA PUBLIC KEY:");
        System.out.println(device.getPublicKey());

        System.out.println("JAVA SIGNATURE:");
        System.out.println(packet.signature());
        // 11. Verify digital signature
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
}
