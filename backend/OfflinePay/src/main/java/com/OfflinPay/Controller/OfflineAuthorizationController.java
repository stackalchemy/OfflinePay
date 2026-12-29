
package com.OfflinPay.Controller;

import com.OfflinPay.DTO.request.OfflineAuthorizationRequestDTO;
import com.OfflinPay.DTO.response.OfflineAuthorizationResponseDTO;
import com.OfflinPay.Entity.OfflineAuthorization;
import com.OfflinPay.Service.OfflineAuthorizationService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/offline-authorizations")
public class OfflineAuthorizationController {

    private final OfflineAuthorizationService authorizationService;

    public OfflineAuthorizationController(
            OfflineAuthorizationService authorizationService) {
        this.authorizationService = authorizationService;
    }


    @GetMapping
    public ResponseEntity<List<OfflineAuthorizationResponseDTO>>
    getAuthorizations(Authentication authentication) {

        List<OfflineAuthorizationResponseDTO> authorizations =
                authorizationService.getAuthorizations(
                        authentication.getName()
                );

        return ResponseEntity.ok(authorizations);
    }

    @PostMapping
    public ResponseEntity<OfflineAuthorizationResponseDTO>
    createAuthorization(
            @Valid @RequestBody OfflineAuthorizationRequestDTO request,
            Authentication authentication) {

        String email = authentication.getName();

        OfflineAuthorization authorization =
                authorizationService.createAuthorization(
                        email,
                        request.getAmount(),
                        request.getExpiresAt(),
                        request.getDeviceIdentifier()
                );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(OfflineAuthorizationResponseDTO.fromEntity(
                        authorization
                ));
    }



    @DeleteMapping("/{authorizationId}")
    public ResponseEntity<OfflineAuthorizationResponseDTO>
    revokeAuthorization(
            @PathVariable String authorizationId,
            Authentication authentication) {

        OfflineAuthorization authorization =
                authorizationService.revokeAuthorization(
                        authentication.getName(),
                        authorizationId
                );

        return ResponseEntity.ok(
                OfflineAuthorizationResponseDTO.fromEntity(
                        authorization
                )
        );
    }

}
