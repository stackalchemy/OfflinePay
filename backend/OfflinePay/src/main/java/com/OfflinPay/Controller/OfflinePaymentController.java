
package com.OfflinPay.Controller;

import com.OfflinPay.DTO.request.OfflinePaymentPacketDTO;
import com.OfflinPay.DTO.request.SignatureVerificationRequestDTO;
import com.OfflinPay.DTO.response.OfflinePaymentVerificationResponseDTO;
import com.OfflinPay.DTO.response.SignatureVerificationResponseDTO;
import com.OfflinPay.Service.OfflinePaymentVerificationService;
import com.OfflinPay.Util.DeviceSignatureVerifier;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
public class OfflinePaymentController {

    private final OfflinePaymentVerificationService verificationService;

    public OfflinePaymentController(
            OfflinePaymentVerificationService verificationService) {
        this.verificationService = verificationService;
    }

    @PostMapping("/api/v1/offline-payments/verify-signature")
    public ResponseEntity<SignatureVerificationResponseDTO>
    verifySignature(
            @Valid @RequestBody SignatureVerificationRequestDTO request) {

        boolean valid = DeviceSignatureVerifier.verify(
                request.publicKey(),
                request.signingPayload(),
                request.signature()
        );

        return ResponseEntity.ok(
                new SignatureVerificationResponseDTO(
                        valid,
                        valid
                                ? "Signature verified successfully."
                                : "Invalid signature."
                )
        );
    }

    @PostMapping("/api/v1/offline-payments/verify")
    public ResponseEntity<OfflinePaymentVerificationResponseDTO>
    verifyPayment(
            @Valid @RequestBody OfflinePaymentPacketDTO packet) {

        boolean verified =
                verificationService.verifyPaymentPacket(packet);

        return ResponseEntity.ok(
                new OfflinePaymentVerificationResponseDTO(
                        verified,
                        packet.paymentId(),
                        "Offline payment packet verified successfully."
                )
        );
    }
}
