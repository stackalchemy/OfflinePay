
package com.OfflinPay.Controller;

import com.OfflinPay.DTO.request.OfflineWalletLimitRequestDTO;
import com.OfflinPay.DTO.response.OfflineWalletLimitResponseDTO;
import com.OfflinPay.DTO.response.OfflineWalletResponseDTO;
import com.OfflinPay.DTO.response.OfflineWalletTransactionResponseDTO;
import com.OfflinPay.Entity.OfflineWallet;
import com.OfflinPay.Service.OfflineWalletService;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import com.OfflinPay.DTO.request.LoadOfflineWalletRequestDTO;
import com.OfflinPay.Entity.OfflineWalletTransaction;
import jakarta.validation.Valid;

import java.util.List;

@RestController
@RequestMapping("/api/v1/offline-wallet")
public class OfflineWalletController {

    private final OfflineWalletService offlineWalletService;

    public OfflineWalletController(
            OfflineWalletService offlineWalletService) {
        this.offlineWalletService = offlineWalletService;
    }

    @PostMapping
    public ResponseEntity<OfflineWalletResponseDTO> createWallet(
            @AuthenticationPrincipal Jwt jwt) {

        String email = jwt.getSubject();

        OfflineWallet wallet =
                offlineWalletService.createWallet(email);

        OfflineWalletResponseDTO response =
                new OfflineWalletResponseDTO(
                        wallet.getId(),
                        wallet.getBalance(),
                        wallet.getStatus(),
                        wallet.getCreatedAt()
                );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }
    @GetMapping
    public ResponseEntity<OfflineWalletResponseDTO> getWallet(
            @AuthenticationPrincipal Jwt jwt) {

        OfflineWallet wallet =
                offlineWalletService.getWallet(jwt.getSubject());

        OfflineWalletResponseDTO response =
                new OfflineWalletResponseDTO(
                        wallet.getId(),
                        wallet.getBalance(),
                        wallet.getStatus(),
                        wallet.getCreatedAt()
                );

        return ResponseEntity.ok(response);
    }

    @PostMapping("/load")
    public ResponseEntity<OfflineWalletTransactionResponseDTO> loadMoney(
            @Valid @RequestBody LoadOfflineWalletRequestDTO request,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader("Idempotency-Key") String idempotencyKey) {

        OfflineWalletTransaction transaction =
                offlineWalletService.loadMoney(
                        jwt.getSubject(),
                        request.getAmount(),
                        idempotencyKey
                );

        OfflineWalletTransactionResponseDTO response =
                new OfflineWalletTransactionResponseDTO(
                        transaction.getId(),
                        transaction.getReference(),
                        transaction.getTransactionType(),
                        transaction.getAmount(),
                        transaction.getStatus(),
                        transaction.getCreatedAt()
                );

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(response);
    }


    @PostMapping("/withdraw")
    public ResponseEntity<OfflineWalletTransactionResponseDTO> withdrawMoney(
            @Valid @RequestBody LoadOfflineWalletRequestDTO request,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader("Idempotency-Key") String idempotencyKey) {

        OfflineWalletTransaction transaction =
                offlineWalletService.withdrawMoney(
                        jwt.getSubject(),
                        request.getAmount(),
                        idempotencyKey
                );

        OfflineWalletTransactionResponseDTO response =
                new OfflineWalletTransactionResponseDTO(
                        transaction.getId(),
                        transaction.getReference(),
                        transaction.getTransactionType(),
                        transaction.getAmount(),
                        transaction.getStatus(),
                        transaction.getCreatedAt()
                );

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(response);
    }

    @GetMapping("/transactions")
    public ResponseEntity<List<OfflineWalletTransactionResponseDTO>>
    getTransactionHistory(
            @AuthenticationPrincipal Jwt jwt) {

        List<OfflineWalletTransaction> transactions =
                offlineWalletService.getTransactionHistory(
                        jwt.getSubject()
                );

        List<OfflineWalletTransactionResponseDTO> response =
                transactions.stream()
                        .map(transaction ->
                                new OfflineWalletTransactionResponseDTO(
                                        transaction.getId(),
                                        transaction.getReference(),
                                        transaction.getTransactionType(),
                                        transaction.getAmount(),
                                        transaction.getStatus(),
                                        transaction.getCreatedAt()
                                )
                        )
                        .toList();

        return ResponseEntity.ok(response);
    }

    @GetMapping("/limits")
    public ResponseEntity<OfflineWalletLimitResponseDTO> getWalletLimits(
            @AuthenticationPrincipal Jwt jwt) {

        OfflineWalletLimitResponseDTO response =
                offlineWalletService.getWalletLimits(jwt.getSubject());

        return ResponseEntity.ok(response);
    }


    @PutMapping("/limits")
    public ResponseEntity<OfflineWalletLimitResponseDTO> updateWalletLimits(
            @Valid @RequestBody OfflineWalletLimitRequestDTO request,
            @AuthenticationPrincipal Jwt jwt) {

        OfflineWalletLimitResponseDTO response =
                offlineWalletService.updateWalletLimits(
                        jwt.getSubject(),
                        request.getMaxBalance(),
                        request.getMaxTransactionAmount()
                );

        return ResponseEntity.ok(response);
    }




}
