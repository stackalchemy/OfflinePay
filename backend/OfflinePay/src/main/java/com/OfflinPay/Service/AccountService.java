package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.AccountCreateRequestDTO;
import com.OfflinPay.DTO.request.FundingRequestDTO;
import com.OfflinPay.DTO.response.AccountBalanceResponseDTO;
import com.OfflinPay.DTO.response.AccountCreateResponseDTO;
import com.OfflinPay.Entity.Account;
import com.OfflinPay.Entity.AccountStatus;
import com.OfflinPay.Entity.User;
import com.OfflinPay.Entity.UserRole;
import com.OfflinPay.Entity.UserStatus;
import com.OfflinPay.Exception.DuplicateResourceException;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.nio.channels.FileLockInterruptionException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Optional;

@Service
public class AccountService {

    private final AccountRepository accountRepository;
    private final UserRepository userRepository;
    private final SecureRandom secureRandom = new SecureRandom();

    public AccountService(AccountRepository accountRepository, UserRepository userRepository){
        this.accountRepository=accountRepository;
        this.userRepository=userRepository;

    }

    // create account
    @Transactional
    public AccountCreateResponseDTO createAccount(AccountCreateRequestDTO accountCreateRequestDTO){
        User user = userRepository.findById(accountCreateRequestDTO.getUserId())
                .orElseThrow(() ->
                        new ResourceNotFoundException("user with this user id" + accountCreateRequestDTO.getUserId() + "not exists"));


        if (accountRepository.existsByUser_Id(accountCreateRequestDTO.getUserId())) {
            throw new DuplicateResourceException("duplicate account detected");
        }


        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("Only active users can create accounts");
        }

        String accnumber=generateAccountNumber();
        Account account=new Account();
        account.setAccountNumber(accnumber);
        account.setBalance(BigDecimal.ZERO);
        account.setStatus(AccountStatus.ACTIVE);
        account.setCreatedAt(LocalDateTime.now());
        user.setAccount(account);


        Account savedAccount=accountRepository.save(account);
        return mapToDTO(savedAccount) ;
    }


    // Authorized create account entry point for HTTP requests
    @Transactional
    public AccountCreateResponseDTO createAccount(
            AccountCreateRequestDTO accountCreateRequestDTO,
            String callerEmail) {
        User caller = loadActiveCaller(callerEmail);
        if (caller.getRole() != UserRole.ADMIN
                && (accountCreateRequestDTO.getUserId() == null
                    || !caller.getId().equals(accountCreateRequestDTO.getUserId()))) {
            throw new AccessDeniedException("You cannot create an account for another user");
        }
        return createAccount(accountCreateRequestDTO);
    }


    //Retrieve account by Id
    public AccountCreateResponseDTO getAccountByID(Long Id, String callerEmail){
        User caller = loadActiveCaller(callerEmail);
        Account account=accountRepository.findById(Id)
                .orElseThrow(()->new ResourceNotFoundException("Account with id : " + Id + "does not exists"));
        requireOwnerOrAdmin(caller, account);
        return mapToDTO(account);
    }

    //Retrieve by account number
    public AccountCreateResponseDTO getAccountByAccountNumber(String accountNumber, String callerEmail){
        User caller = loadActiveCaller(callerEmail);
       Account account= accountRepository.findByAccountNumber(accountNumber)
               .orElseThrow(()->new ResourceNotFoundException("account with account number"+ accountNumber+ "does not exists"));
        requireOwnerOrAdmin(caller, account);
              return mapToDTO(account);
    }

    //Retrieve authenticated user's account by email
    public AccountCreateResponseDTO getAccountByUserEmail(String email){
        Account account = accountRepository.findByUser_Email(email)
                .orElseThrow(() -> new ResourceNotFoundException("Account not found for authenticated user"));
        return mapToDTO(account);
    }

    //Block an account
    @Transactional
    public AccountCreateResponseDTO blockAccount(Long accountId, String callerEmail) {
        User caller = loadActiveCaller(callerEmail);
        requireAdmin(caller, "Only administrators can block accounts");
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new ResourceNotFoundException("account didnt found"));
        if (account.getUser() != null && account.getUser().getId().equals(caller.getId())) {
            throw new AccessDeniedException("Administrators cannot block their own account");
        }
        if (account.getStatus() != AccountStatus.ACTIVE) {
            throw new IllegalStateException("only Active accounts can be blocked");
        }
        account.setStatus(AccountStatus.BLOCKED);
       accountRepository.save(account);
        return mapToDTO(account);
    }


    //Unblocking an account
    @Transactional
    public AccountCreateResponseDTO unblockAccount(Long accountId, String callerEmail){
        User caller = loadActiveCaller(callerEmail);
        requireAdmin(caller, "Only administrators can unblock accounts");
       Account account= accountRepository.findById(accountId)
               .orElseThrow(()->new ResourceNotFoundException("account does not exists"));

       if(account.getStatus()!=AccountStatus.BLOCKED){
           throw new IllegalStateException("only blocked accounts can be unblocked");
       }
       account.setStatus(AccountStatus.ACTIVE);
       accountRepository.save(account);
       return mapToDTO(account);
    }

    //closing an account
    @Transactional
    public AccountCreateResponseDTO closeAccount(Long accountId, String callerEmail){
        User caller = loadActiveCaller(callerEmail);
        requireAdmin(caller, "Only administrators can close accounts");
        Account account= accountRepository.findById(accountId)
                .orElseThrow(()->new ResourceNotFoundException("account does not exists"));
        if (account.getUser() != null && account.getUser().getId().equals(caller.getId())) {
            throw new AccessDeniedException("Administrators cannot close their own account");
        }

        if(account.getStatus()!=AccountStatus.ACTIVE && account.getStatus()!=AccountStatus.BLOCKED){
            throw new IllegalStateException("only Acitve and Blocked accounts can be closed" );
        }
        account.setStatus(AccountStatus.CLOSED);
        accountRepository.save(account);
        return mapToDTO(account);
    }

    //fund the account
    @Transactional
    public AccountCreateResponseDTO fundAccount(FundingRequestDTO request, String callerEmail){
        User caller = loadActiveCaller(callerEmail);
        requireAdmin(caller, "Only administrators can fund accounts");
        Account account=accountRepository.findById(request.getAccountId())
                .orElseThrow(()->new ResourceNotFoundException("account not found"));
        if(account.getStatus()!=AccountStatus.ACTIVE){
            throw new IllegalStateException("only acitve accounts can be funded");
        }
        if(request.getAmount().compareTo(BigDecimal.ZERO) <= 0){
            throw new IllegalStateException(" can't process zero and negative amounts");
        }

       account.setBalance(request.getAmount().add(account.getBalance()));
        accountRepository.save(account);
        return mapToDTO(account);
    }

    //getting account balance
    public AccountBalanceResponseDTO getAccountBalance(Long accountId, String callerEmail){
        User caller = loadActiveCaller(callerEmail);
        Account account =accountRepository.findById(accountId)
                .orElseThrow(()-> new ResourceNotFoundException("account not found"));
        requireOwnerOrAdmin(caller, account);
        return mapToBalanceDto(account);
    }

    private User loadActiveCaller(String callerEmail) {
        User caller = userRepository.findByEmail(callerEmail)
                .orElseThrow(() -> new ResourceNotFoundException("Authenticated user not found"));
        if (caller.getStatus() != UserStatus.ACTIVE) {
            throw new AccessDeniedException("Authenticated user is not active");
        }
        return caller;
    }

    private void requireAdmin(User caller, String message) {
        if (caller.getRole() != UserRole.ADMIN) {
            throw new AccessDeniedException(message);
        }
    }

    private void requireOwnerOrAdmin(User caller, Account account) {
        if (caller.getRole() != UserRole.ADMIN
                && (account.getUser() == null || !account.getUser().getId().equals(caller.getId()))) {
            throw new AccessDeniedException("You cannot access another user's account");
        }
    }

    //entity to balance dto
    public AccountBalanceResponseDTO mapToBalanceDto(Account account){
        AccountBalanceResponseDTO accountBalanceResponseDTO = new AccountBalanceResponseDTO();
        accountBalanceResponseDTO.setAccountId(account.getId());
        accountBalanceResponseDTO.setAccountNumber(account.getAccountNumber());
        accountBalanceResponseDTO.setBalance(account.getBalance());
        accountBalanceResponseDTO.setCurrency("INR");
       return accountBalanceResponseDTO;
    }




    //generating random number for account number
    private String generateAccountNumber(){
             String accountNumber;

            do {
              long number = 100000000000L + secureRandom.nextLong(900000000000L);
               accountNumber = String.valueOf(number);
          }
          while(accountRepository.existsByAccountNumber(accountNumber));
          return accountNumber;
       }
  //map entity to dto
  private AccountCreateResponseDTO mapToDTO(Account account){
        AccountCreateResponseDTO response=new AccountCreateResponseDTO();
        response.setId(account.getId());
        response.setAccountNumber(account.getAccountNumber());
        response.setBalance(account.getBalance());
        response.setStatus(account.getStatus());
        response.setCreatedAt(account.getCreatedAt());
        response.setUserId(account.getUser().getId());

        return response;
  }





}
