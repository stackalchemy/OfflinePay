package com.OfflinPay.Controller;

import com.OfflinPay.DTO.request.AccountCreateRequestDTO;
import com.OfflinPay.DTO.request.FundingRequestDTO;
import com.OfflinPay.DTO.response.AccountBalanceResponseDTO;
import com.OfflinPay.DTO.response.AccountCreateResponseDTO;
import com.OfflinPay.Service.AccountService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.parameters.P;
import org.springframework.web.bind.annotation.*;

import java.security.PublicKey;

@RestController
@RequestMapping("/api/v1/accounts")
public class AccountController {

    private AccountService accountService;
    public AccountController(AccountService accountService){
        this.accountService=accountService;
    }


    @PostMapping
    public ResponseEntity<AccountCreateResponseDTO> createAccount(
                                                @RequestBody AccountCreateRequestDTO accountCreateRequestDTO,
                                                Authentication authentication){
        AccountCreateResponseDTO response=accountService.createAccount(
                accountCreateRequestDTO,
                authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/me")
    public ResponseEntity<AccountCreateResponseDTO> getMyAccount(Authentication authentication){
        AccountCreateResponseDTO response = accountService.getAccountByUserEmail(authentication.getName());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<AccountCreateResponseDTO>getAccountById(
            @PathVariable Long id,
            Authentication authentication){
        AccountCreateResponseDTO response=accountService.getAccountByID(id, authentication.getName());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/number/{accountNumber}")
    public ResponseEntity<AccountCreateResponseDTO> getAccountByAccountNumber(
            @PathVariable String accountNumber,
            Authentication authentication){
       AccountCreateResponseDTO responseDTO= accountService.getAccountByAccountNumber(
               accountNumber,
               authentication.getName());
      return ResponseEntity.ok(responseDTO);
    }

    @PatchMapping("/{accountId}/block")
    public ResponseEntity<AccountCreateResponseDTO>blockAccount(
            @PathVariable Long accountId,
            Authentication authentication){
        AccountCreateResponseDTO responseDTO=accountService.blockAccount(accountId, authentication.getName());
        return ResponseEntity.ok(responseDTO);
    }

    @PatchMapping("/{accountId}/unblock")
    public ResponseEntity<AccountCreateResponseDTO>unblockAccount(
            @PathVariable Long accountId,
            Authentication authentication){
        AccountCreateResponseDTO responseDTO=accountService.unblockAccount(accountId, authentication.getName());
        return ResponseEntity.ok(responseDTO);
    }

    @PatchMapping("/{accountId}/close")
    public ResponseEntity<AccountCreateResponseDTO>closeAccount(
            @PathVariable Long accountId,
            Authentication authentication){
        AccountCreateResponseDTO responseDTO=accountService.closeAccount(accountId, authentication.getName());
        return ResponseEntity.ok(responseDTO);
    }

    @PostMapping("/fund")
    public ResponseEntity<AccountCreateResponseDTO>fundAccount(
            @Valid @RequestBody FundingRequestDTO fundingRequestDTO,
            Authentication authentication){
        AccountCreateResponseDTO fundingRequestDTO1=accountService.fundAccount(
                fundingRequestDTO,
                authentication.getName());
        return ResponseEntity.ok(fundingRequestDTO1);
    }

    @GetMapping("/{accountId}/balance")
    public ResponseEntity<AccountBalanceResponseDTO> getAccountBalance(
            @PathVariable Long accountId,
            Authentication authentication){
        AccountBalanceResponseDTO responseDTO= accountService.getAccountBalance(
                accountId,
                authentication.getName());
        return ResponseEntity.ok(responseDTO);
    }


}
