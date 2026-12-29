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
                                                @RequestBody AccountCreateRequestDTO accountCreateRequestDTO){
        AccountCreateResponseDTO response=accountService.createAccount(accountCreateRequestDTO);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/me")
    public ResponseEntity<AccountCreateResponseDTO> getMyAccount(Authentication authentication){
        AccountCreateResponseDTO response = accountService.getAccountByUserEmail(authentication.getName());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<AccountCreateResponseDTO>getAccountById(@PathVariable Long id){
        AccountCreateResponseDTO response=accountService.getAccountByID(id);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/number/{accountNumber}")
    public ResponseEntity<AccountCreateResponseDTO> getAccountByAccountNumber(@PathVariable String accountNumber){
       AccountCreateResponseDTO responseDTO= accountService.getAccountByAccountNumber(accountNumber);
      return ResponseEntity.ok(responseDTO);
    }

    @PatchMapping("/{accountId}/block")
    public ResponseEntity<AccountCreateResponseDTO>blockAccount(@PathVariable Long accountId){
        AccountCreateResponseDTO responseDTO=accountService.blockAccount(accountId);
        return ResponseEntity.ok(responseDTO);
    }

    @PatchMapping("/{accountId}/unblock")
    public ResponseEntity<AccountCreateResponseDTO>unblockAccount(@PathVariable Long accountId){
        AccountCreateResponseDTO responseDTO=accountService.unblockAccount(accountId);
        return ResponseEntity.ok(responseDTO);
    }

    @PatchMapping("/{accountId}/close")
    public ResponseEntity<AccountCreateResponseDTO>closeAccount(@PathVariable Long accountId){
        AccountCreateResponseDTO responseDTO=accountService.closeAccount(accountId);
        return ResponseEntity.ok(responseDTO);
    }

    @PostMapping("/fund")
    public ResponseEntity<AccountCreateResponseDTO>fundAccount(@Valid @RequestBody FundingRequestDTO fundingRequestDTO){
        AccountCreateResponseDTO fundingRequestDTO1=accountService.fundAccount(fundingRequestDTO);
        return ResponseEntity.ok(fundingRequestDTO1);
    }

    @GetMapping("/{accountId}/balance")
    public ResponseEntity<AccountBalanceResponseDTO> getAccountBalance(@PathVariable Long accountId){
        AccountBalanceResponseDTO responseDTO= accountService.getAccountBalance(accountId);
        return ResponseEntity.ok(responseDTO);
    }


}
