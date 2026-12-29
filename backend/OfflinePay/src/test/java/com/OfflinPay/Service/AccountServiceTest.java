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
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccountServiceTest {

    @Mock private AccountRepository accountRepository;
    @Mock private UserRepository userRepository;

    private AccountService accountService;

    @BeforeEach
    void setUp() {
        accountService = new AccountService(accountRepository, userRepository);
    }

    private static User user(Long id, String email, UserRole role) {
        User u = new User();
        u.setId(id);
        u.setEmail(email);
        u.setRole(role);
        u.setStatus(UserStatus.ACTIVE);
        return u;
    }

    private static Account account(Long id, String num, User owner, AccountStatus status, BigDecimal balance) {
        Account a = new Account();
        a.setId(id);
        a.setAccountNumber(num);
        a.setUser(owner);
        a.setStatus(status);
        a.setBalance(balance);
        return a;
    }

    @Test
    void readAccountAndBalance_allowsOwnerAndAdmin_blocksOtherUser() {
        User alice = user(1L, "alice@example.com", UserRole.USER);
        User bob = user(2L, "bob@example.com", UserRole.USER);
        User admin = user(9L, "admin@example.com", UserRole.ADMIN);
        Account acc = account(10L, "123456789012", alice, AccountStatus.ACTIVE, new BigDecimal("500.00"));

        when(accountRepository.findById(10L)).thenReturn(Optional.of(acc));
        when(accountRepository.findByAccountNumber("123456789012")).thenReturn(Optional.of(acc));
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(userRepository.findByEmail("bob@example.com")).thenReturn(Optional.of(bob));
        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));

        assertEquals(10L, accountService.getAccountByID(10L, "alice@example.com").getId());
        assertEquals(10L, accountService.getAccountByID(10L, "admin@example.com").getId());
        assertThrows(AccessDeniedException.class, () -> accountService.getAccountByID(10L, "bob@example.com"));

        assertEquals(10L, accountService.getAccountByAccountNumber("123456789012", "alice@example.com").getId());
        assertEquals(10L, accountService.getAccountByAccountNumber("123456789012", "admin@example.com").getId());
        assertThrows(AccessDeniedException.class, () -> accountService.getAccountByAccountNumber("123456789012", "bob@example.com"));

        AccountBalanceResponseDTO bal = accountService.getAccountBalance(10L, "alice@example.com");
        assertEquals(0, new BigDecimal("500.00").compareTo(bal.getBalance()));
        assertEquals(10L, accountService.getAccountBalance(10L, "admin@example.com").getAccountId());
        assertThrows(AccessDeniedException.class, () -> accountService.getAccountBalance(10L, "bob@example.com"));
    }

    @Test
    void adminMutations_userDenied_adminAllowed() {
        User regular = user(1L, "alice@example.com", UserRole.USER);
        User admin = user(9L, "admin@example.com", UserRole.ADMIN);
        Account acc = account(10L, "123456789012", regular, AccountStatus.ACTIVE, new BigDecimal("100.00"));
        FundingRequestDTO fund = new FundingRequestDTO();
        fund.setAccountId(10L);
        fund.setAmount(new BigDecimal("50.00"));

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(regular));
        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));
        when(accountRepository.findById(10L)).thenReturn(Optional.of(acc));
        when(accountRepository.save(any(Account.class))).thenAnswer(inv -> inv.getArgument(0));

        assertThrows(AccessDeniedException.class, () -> accountService.blockAccount(10L, "alice@example.com"));
        assertThrows(AccessDeniedException.class, () -> accountService.unblockAccount(10L, "alice@example.com"));
        assertThrows(AccessDeniedException.class, () -> accountService.closeAccount(10L, "alice@example.com"));
        assertThrows(AccessDeniedException.class, () -> accountService.fundAccount(fund, "alice@example.com"));

        assertEquals(0, new BigDecimal("150.00").compareTo(accountService.fundAccount(fund, "admin@example.com").getBalance()));
        assertEquals(AccountStatus.BLOCKED, accountService.blockAccount(10L, "admin@example.com").getStatus());
        assertEquals(AccountStatus.ACTIVE, accountService.unblockAccount(10L, "admin@example.com").getStatus());
        assertEquals(AccountStatus.CLOSED, accountService.closeAccount(10L, "admin@example.com").getStatus());
    }

    @Test
    void adminCannotBlockOrCloseOwnAccount() {
        User admin = user(9L, "admin@example.com", UserRole.ADMIN);
        Account ownAccount = account(90L, "999988887777", admin, AccountStatus.ACTIVE, new BigDecimal("500.00"));

        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));
        when(accountRepository.findById(90L)).thenReturn(Optional.of(ownAccount));

        assertThrows(AccessDeniedException.class, () -> accountService.blockAccount(90L, "admin@example.com"));
        assertThrows(AccessDeniedException.class, () -> accountService.closeAccount(90L, "admin@example.com"));
        assertEquals(AccountStatus.ACTIVE, ownAccount.getStatus());
        verify(accountRepository, never()).save(any(Account.class));
    }

    @Test
    void createAccount_userCannotCreateForAnotherUser_adminCan_internalOverloadPreserved() {
        User alice = user(1L, "alice@example.com", UserRole.USER);
        User bob = user(2L, "bob@example.com", UserRole.USER);
        User admin = user(9L, "admin@example.com", UserRole.ADMIN);

        AccountCreateRequestDTO bobReq = new AccountCreateRequestDTO();
        bobReq.setUserId(2L);

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(bob));
        when(accountRepository.existsByUser_Id(2L)).thenReturn(false);
        when(accountRepository.existsByAccountNumber(anyString())).thenReturn(false);
        when(accountRepository.save(any(Account.class))).thenAnswer(inv -> {
            Account a = inv.getArgument(0);
            a.setId(50L);
            return a;
        });

        assertThrows(AccessDeniedException.class, () -> accountService.createAccount(bobReq, "alice@example.com"));

        AccountCreateResponseDTO adminCreated = accountService.createAccount(bobReq, "admin@example.com");
        assertEquals(2L, adminCreated.getUserId());
        assertEquals(AccountStatus.ACTIVE, adminCreated.getStatus());

        // Existing internal overload used by UserService.createUser still works directly
        AccountCreateResponseDTO internal = accountService.createAccount(bobReq);
        assertEquals(2L, internal.getUserId());
    }
}
