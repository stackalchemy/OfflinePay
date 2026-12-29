package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.AccountCreateRequestDTO;
import com.OfflinPay.DTO.request.UserCreateRequest;
import com.OfflinPay.DTO.request.UserUpdateRequest;
import com.OfflinPay.DTO.response.AccountCreateResponseDTO;
import com.OfflinPay.DTO.response.UserCreateResponse;
import com.OfflinPay.DTO.response.UserProfileResponse;
import com.OfflinPay.Entity.User;
import com.OfflinPay.Entity.UserRole;
import com.OfflinPay.Entity.UserStatus;
import com.OfflinPay.Exception.DuplicateResourceException;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private AccountService accountService;

    private UserService userService;

    @BeforeEach
    void setUp() {
        userService = new UserService(userRepository, passwordEncoder, accountService);
    }

    private static UserCreateRequest validRequest() {
        UserCreateRequest req = new UserCreateRequest();
        req.setFullName("Risha Verma");
        req.setEmail("risha@example.com");
        req.setPhoneNumber("9876543210");
        req.setPassword("Secret123");
        return req;
    }

    @Test
    void createUser_setsActiveStatus_hashesPassword_andCreatesMainAccountOnceAfterSave() {
        UserCreateRequest request = validRequest();

        when(userRepository.existsByEmail(request.getEmail())).thenReturn(false);
        when(userRepository.existsByPhoneNumber(request.getPhoneNumber())).thenReturn(false);
        when(passwordEncoder.encode("Secret123")).thenReturn("$2a$10$hashedPassword");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            u.setId(42L);
            return u;
        });
        when(accountService.createAccount(any(AccountCreateRequestDTO.class)))
                .thenReturn(new AccountCreateResponseDTO());

        UserCreateResponse response = userService.createUser(request);

        assertNotNull(response);
        assertEquals(42L, response.getId());
        assertEquals("Risha Verma", response.getFullName());
        assertEquals("risha@example.com", response.getEmail());
        assertEquals("9876543210", response.getPhoneNumber());
        assertEquals(UserStatus.ACTIVE, response.getStatus());
        assertNotNull(response.getCreatedAt());

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        ArgumentCaptor<AccountCreateRequestDTO> accountReqCaptor =
                ArgumentCaptor.forClass(AccountCreateRequestDTO.class);

        InOrder inOrder = inOrder(userRepository, accountService);
        inOrder.verify(userRepository).save(userCaptor.capture());
        inOrder.verify(accountService, times(1)).createAccount(accountReqCaptor.capture());

        User savedEntity = userCaptor.getValue();
        assertEquals(UserStatus.ACTIVE, savedEntity.getStatus());
        assertEquals("$2a$10$hashedPassword", savedEntity.getPasswordHash());
        verify(passwordEncoder, times(1)).encode("Secret123");

        assertEquals(42L, accountReqCaptor.getValue().getUserId());
        verifyNoMoreInteractions(accountService);
    }

    @Test
    void createUser_duplicateEmail_throwsAndDoesNotSaveOrCreateAccount() {
        UserCreateRequest request = validRequest();
        when(userRepository.existsByEmail(request.getEmail())).thenReturn(true);

        assertThrows(DuplicateResourceException.class, () -> userService.createUser(request));

        verify(userRepository, never()).save(any(User.class));
        verify(passwordEncoder, never()).encode(anyString());
        verifyNoInteractions(accountService);
    }

    @Test
    void createUser_duplicatePhone_throwsAndDoesNotSaveOrCreateAccount() {
        UserCreateRequest request = validRequest();
        when(userRepository.existsByEmail(request.getEmail())).thenReturn(false);
        when(userRepository.existsByPhoneNumber(request.getPhoneNumber())).thenReturn(true);

        assertThrows(DuplicateResourceException.class, () -> userService.createUser(request));

        verify(userRepository, never()).save(any(User.class));
        verify(passwordEncoder, never()).encode(anyString());
        verifyNoInteractions(accountService);
    }

    @Test
    void createUser_accountCreationFailure_propagatesException() {
        UserCreateRequest request = validRequest();

        when(userRepository.existsByEmail(request.getEmail())).thenReturn(false);
        when(userRepository.existsByPhoneNumber(request.getPhoneNumber())).thenReturn(false);
        when(passwordEncoder.encode("Secret123")).thenReturn("$2a$10$hashedPassword");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            u.setId(99L);
            return u;
        });
        when(accountService.createAccount(any(AccountCreateRequestDTO.class)))
                .thenThrow(new IllegalStateException("Account creation failed"));

        IllegalStateException thrown = assertThrows(
                IllegalStateException.class,
                () -> userService.createUser(request)
        );

        assertEquals("Account creation failed", thrown.getMessage());
        verify(userRepository, times(1)).save(any(User.class));
        verify(accountService, times(1)).createAccount(any(AccountCreateRequestDTO.class));
    }

    @Test
    void createUser_isAnnotatedWithTransactional() throws NoSuchMethodException {
        Method method = UserService.class.getMethod("createUser", UserCreateRequest.class);
        assertTrue(
                method.isAnnotationPresent(Transactional.class),
                "UserService.createUser must be annotated with Spring @Transactional"
        );
    }

    private static User user(Long id, String email, UserRole role, UserStatus status) {
        User u = new User();
        u.setId(id);
        u.setFullName("User " + id);
        u.setEmail(email);
        u.setPhoneNumber("987654321" + (id % 10));
        u.setRole(role);
        u.setStatus(status);
        return u;
    }

    @Test
    void updateUser_userUpdatesOwnProfile_succeeds() {
        User self = user(1L, "alice@example.com", UserRole.USER, UserStatus.ACTIVE);
        UserUpdateRequest req = new UserUpdateRequest();
        req.setFullName("Alice Updated");

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(self));
        when(userRepository.findById(1L)).thenReturn(Optional.of(self));
        when(userRepository.save(self)).thenReturn(self);

        UserProfileResponse res = userService.updateUser(1L, req, "alice@example.com");
        assertEquals("Alice Updated", res.getFullName());
    }

    @Test
    void updateUser_userCannotUpdateAnotherUser() {
        User self = user(1L, "alice@example.com", UserRole.USER, UserStatus.ACTIVE);
        UserUpdateRequest req = new UserUpdateRequest();
        req.setFullName("Hacked");

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(self));

        assertThrows(AccessDeniedException.class,
                () -> userService.updateUser(2L, req, "alice@example.com"));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void updateUser_adminCanUpdateAnotherUser() {
        User admin = user(10L, "admin@example.com", UserRole.ADMIN, UserStatus.ACTIVE);
        User target = user(2L, "bob@example.com", UserRole.USER, UserStatus.ACTIVE);
        UserUpdateRequest req = new UserUpdateRequest();
        req.setFullName("Bob Admin Updated");

        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(target));
        when(userRepository.save(target)).thenReturn(target);

        UserProfileResponse res = userService.updateUser(2L, req, "admin@example.com");
        assertEquals("Bob Admin Updated", res.getFullName());
    }

    @Test
    void deactivateUser_userReceivesAccessDenied() {
        User regular = user(1L, "alice@example.com", UserRole.USER, UserStatus.ACTIVE);
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(regular));

        assertThrows(AccessDeniedException.class,
                () -> userService.deactivateUser(2L, "alice@example.com"));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void deactivateUser_adminCanDeactivateAnotherUser() {
        User admin = user(10L, "admin@example.com", UserRole.ADMIN, UserStatus.ACTIVE);
        User target = user(2L, "bob@example.com", UserRole.USER, UserStatus.ACTIVE);

        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(target));

        String result = userService.deactivateUser(2L, "admin@example.com");
        assertEquals("account deactivated", result);
        assertEquals(UserStatus.DEACTIVATED, target.getStatus());
        verify(userRepository).save(target);
    }

    @Test
    void deactivateUser_adminCannotDeactivateSelf() {
        User admin = user(10L, "admin@example.com", UserRole.ADMIN, UserStatus.ACTIVE);
        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));

        assertThrows(AccessDeniedException.class,
                () -> userService.deactivateUser(10L, "admin@example.com"));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void deactivateUser_missingTarget_throwsNotFound() {
        User admin = user(10L, "admin@example.com", UserRole.ADMIN, UserStatus.ACTIVE);
        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));
        when(userRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class,
                () -> userService.deactivateUser(999L, "admin@example.com"));
    }
}
