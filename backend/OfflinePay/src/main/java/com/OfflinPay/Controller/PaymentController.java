package com.OfflinPay.Controller;


import com.OfflinPay.DTO.request.PaymentRequestDTO;
import com.OfflinPay.DTO.response.PaymentResponseDTO;
import com.OfflinPay.DTO.response.TransactionHistoryResponseDTO;
import com.OfflinPay.Service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService){
        this.paymentService=paymentService;
    }


    @PostMapping
    public ResponseEntity<PaymentResponseDTO>paymentsTransfering
            (@Valid
             @RequestBody PaymentRequestDTO paymentRequestDTO,
             @RequestHeader("Idempotency-Key") String idempotencyKey,
             Authentication authentication)
    {

        PaymentResponseDTO paymentResponseDTO=paymentService.initiatePayment(
                paymentRequestDTO,
                idempotencyKey,
                authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(paymentResponseDTO);
    }


    @GetMapping("/{transactionId}")
    public ResponseEntity<PaymentResponseDTO> getPaymentById(
            @PathVariable Long transactionId,
            Authentication authentication) {

        return ResponseEntity.ok(
                paymentService.getPaymentById(transactionId, authentication.getName())
        );
    }

    @GetMapping("/reference/{reference}")
    public ResponseEntity<PaymentResponseDTO> getPaymentByReference(
            @PathVariable String reference,
            Authentication authentication) {

        return ResponseEntity.ok(
                paymentService.getPaymentByReference(reference, authentication.getName())
        );
    }

    @GetMapping("/me")
    public ResponseEntity<Page<TransactionHistoryResponseDTO>>
    getMyTransactionHistory(
            Authentication authentication,
            @PageableDefault(size = 20, sort = "createdAt",
                    direction = Sort.Direction.DESC) Pageable pageable) {

        return ResponseEntity.ok(
                paymentService.getMyTransactionHistory(
                        authentication.getName(), pageable)
        );
    }

    @GetMapping("/account/{accountId}")
    public ResponseEntity<Page<TransactionHistoryResponseDTO>>
    getAccountTransactionHistory(
            @PathVariable Long accountId,
            @PageableDefault(size = 10, sort = "createdAt",
                    direction = Sort.Direction.DESC) Pageable pageable,
            Authentication authentication) {

        return ResponseEntity.ok(
                paymentService.getAccountTransactionHistory(
                        accountId,
                        pageable,
                        authentication.getName())
        );
    }



}
