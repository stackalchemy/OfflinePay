
package com.OfflinPay.Controller;

import com.OfflinPay.DTO.request.OfflinePaymentPacketDTO;
import com.OfflinPay.DTO.request.SignatureVerificationRequestDTO;
import com.OfflinPay.DTO.response.OfflinePaymentSyncResponseDTO;
import com.OfflinPay.DTO.response.OfflinePaymentVerificationResponseDTO;
import com.OfflinPay.DTO.response.SignatureVerificationResponseDTO;
import com.OfflinPay.Service.OfflinePaymentSyncService;
import com.OfflinPay.Service.OfflinePaymentVerificationService;
import com.OfflinPay.Util.DeviceSignatureVerifier;
import com.OfflinPay.DTO.request.OfflinePaymentSyncRequestDTO;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
public class OfflinePaymentController {

    private final OfflinePaymentVerificationService verificationService;
    private final OfflinePaymentSyncService syncService;

    public OfflinePaymentController(
            OfflinePaymentVerificationService verificationService, OfflinePaymentSyncService syncService) {
        this.verificationService = verificationService;
        this.syncService = syncService;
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
        );}


        @PostMapping("/api/v1/offline-payments/sync")
        public ResponseEntity<OfflinePaymentSyncResponseDTO> synchronizePayment(
                @Valid @RequestBody OfflinePaymentSyncRequestDTO request,
                @AuthenticationPrincipal Jwt jwt) {

            OfflinePaymentSyncResponseDTO response =
                    syncService.synchronizePayment(
                            jwt.getSubject(),
                            request
                    );

            return ResponseEntity.ok(response);
        }

}
