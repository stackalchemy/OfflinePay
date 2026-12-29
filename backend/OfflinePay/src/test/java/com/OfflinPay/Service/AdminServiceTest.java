package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.FundingRequestDTO;
import com.OfflinPay.DTO.request.UserUpdateRequest;
import com.OfflinPay.DTO.response.AccountCreateResponseDTO;
import com.OfflinPay.DTO.response.AdminAuthorizationSummaryDTO;
import com.OfflinPay.DTO.response.AdminDeviceSummaryDTO;
import com.OfflinPay.DTO.response.AdminOverviewResponseDTO;
import com.OfflinPay.DTO.response.AdminTransactionSummaryDTO;
import com.OfflinPay.DTO.response.AdminUserSummaryDTO;
import com.OfflinPay.DTO.response.DeviceRegistrationResponseDTO;
import com.OfflinPay.DTO.response.OfflineAuthorizationResponseDTO;
import com.OfflinPay.DTO.response.UserProfileResponse;
import com.OfflinPay.Entity.Account;
import com.OfflinPay.Entity.AccountStatus;
import com.OfflinPay.Entity.Device;
import com.OfflinPay.Entity.DeviceStatus;
import com.OfflinPay.Entity.OfflineAuthorization;
import com.OfflinPay.Entity.OfflineAuthorizationStatus;
import com.OfflinPay.Entity.OfflineWallet;
import com.OfflinPay.Entity.PaymentTransaction;
import com.OfflinPay.Entity.TransactionStatus;
import com.OfflinPay.Entity.User;
import com.OfflinPay.Entity.UserRole;
import com.OfflinPay.Entity.UserStatus;
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.DeviceRepository;
import com.OfflinPay.Repository.OfflineAuthorizationRepository;
import com.OfflinPay.Repository.OfflineWalletRepository;
import com.OfflinPay.Repository.PaymentRepository;
import com.OfflinPay.Repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.lang.reflect.RecordComponent;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private AccountRepository accountRepository;
    @Mock private OfflineWalletRepository offlineWalletRepository;
    @Mock private DeviceRepository deviceRepository;
    @Mock private OfflineAuthorizationRepository offlineAuthorizationRepository;
    @Mock private PaymentRepository paymentRepository;
    @Mock private UserService userService;
    @Mock private AccountService accountService;
    @Mock private DeviceService deviceService;
    @Mock private OfflineAuthorizationService offlineAuthorizationService;
    @Mock private SecurityAuditService securityAuditService;

    private AdminService adminService;

    @BeforeEach
    void setUp() {
        adminService = new AdminService(
                userRepository,
                accountRepository,
                offlineWalletRepository,
                deviceRepository,
                offlineAuthorizationRepository,
                paymentRepository,
                userService,
                accountService,
                deviceService,
                offlineAuthorizationService,
                securityAuditService
        );
    }

    @Test
    void getOverview_returnsAggregatedCountsAndBalances() {
        when(userRepository.count()).thenReturn(12L);
        when(userRepository.countByStatus(UserStatus.ACTIVE)).thenReturn(10L);
        when(accountRepository.countByStatus(AccountStatus.ACTIVE)).thenReturn(9L);
        when(accountRepository.countByStatus(AccountStatus.BLOCKED)).thenReturn(1L);
        when(offlineWalletRepository.sumTotalBalance()).thenReturn(new BigDecimal("12500.50"));
        when(offlineWalletRepository.sumTotalReservedBalance()).thenReturn(new BigDecimal("2000.00"));
        when(deviceRepository.countByStatus(DeviceStatus.ACTIVE)).thenReturn(7L);
        when(deviceRepository.countByStatus(DeviceStatus.REVOKED)).thenReturn(2L);
        when(offlineAuthorizationRepository.countByStatus(OfflineAuthorizationStatus.ACTIVE)).thenReturn(4L);
        when(paymentRepository.countByStatus(TransactionStatus.PENDING)).thenReturn(3L);
        when(paymentRepository.countByStatus(TransactionStatus.SUCCESS)).thenReturn(25L);
        when(paymentRepository.countByStatus(TransactionStatus.FAILED)).thenReturn(1L);

        AdminOverviewResponseDTO overview = adminService.getOverview();

        assertEquals(12L, overview.totalUsers());
        assertEquals(10L, overview.activeUsers());
        assertEquals(9L, overview.activeAccounts());
        assertEquals(1L, overview.blockedAccounts());
        assertEquals(new BigDecimal("12500.50"), overview.totalWalletFloat());
        assertEquals(new BigDecimal("2000.00"), overview.totalReservedFloat());
        assertEquals(7L, overview.activeDevices());
        assertEquals(2L, overview.revokedDevices());
        assertEquals(4L, overview.activeAuthorizations());
        assertEquals(3L, overview.pendingPayments());
        assertEquals(25L, overview.successPayments());
        assertEquals(1L, overview.failedPayments());
    }

    @Test
    void getOverview_emptyDatabase_returnsZeroAggregates() {
        when(userRepository.count()).thenReturn(0L);
        when(userRepository.countByStatus(UserStatus.ACTIVE)).thenReturn(0L);
        when(accountRepository.countByStatus(AccountStatus.ACTIVE)).thenReturn(0L);
        when(accountRepository.countByStatus(AccountStatus.BLOCKED)).thenReturn(0L);
        when(offlineWalletRepository.sumTotalBalance()).thenReturn(null);
        when(offlineWalletRepository.sumTotalReservedBalance()).thenReturn(null);
        when(deviceRepository.countByStatus(DeviceStatus.ACTIVE)).thenReturn(0L);
        when(deviceRepository.countByStatus(DeviceStatus.REVOKED)).thenReturn(0L);
        when(offlineAuthorizationRepository.countByStatus(OfflineAuthorizationStatus.ACTIVE)).thenReturn(0L);
        when(paymentRepository.countByStatus(TransactionStatus.PENDING)).thenReturn(0L);
        when(paymentRepository.countByStatus(TransactionStatus.SUCCESS)).thenReturn(0L);
        when(paymentRepository.countByStatus(TransactionStatus.FAILED)).thenReturn(0L);

        AdminOverviewResponseDTO overview = adminService.getOverview();

        assertEquals(BigDecimal.ZERO, overview.totalWalletFloat());
        assertEquals(BigDecimal.ZERO, overview.totalReservedFloat());
        assertEquals(0L, overview.totalUsers());
    }

    @Test
    void getUsers_paginatesAndHandlesMissingAccountAndWalletWithoutNPlusOne() {
        LocalDateTime now = LocalDateTime.now();

        User userWithWallet = new User();
        userWithWallet.setId(1L);
        userWithWallet.setFullName("Alice");
        userWithWallet.setEmail("alice@example.com");
        userWithWallet.setPhoneNumber("9876543210");
        userWithWallet.setPasswordHash("SECRET_HASH");
        userWithWallet.setRole(UserRole.USER);
        userWithWallet.setStatus(UserStatus.ACTIVE);
        userWithWallet.setCreatedAt(now);

        Account account = new Account();
        account.setId(10L);
        account.setAccountNumber("111122223333");
        account.setStatus(AccountStatus.ACTIVE);
        account.setBalance(new BigDecimal("500.00"));
        userWithWallet.setAccount(account);

        OfflineWallet wallet = new OfflineWallet();
        wallet.setAccount(account);
        wallet.setBalance(new BigDecimal("200.00"));
        wallet.setReservedBalance(new BigDecimal("50.00"));

        User userNoAccount = new User();
        userNoAccount.setId(2L);
        userNoAccount.setFullName("Bob");
        userNoAccount.setEmail("bob@example.com");
        userNoAccount.setPhoneNumber("9876543211");
        userNoAccount.setPasswordHash("SECRET_HASH_2");
        userNoAccount.setRole(UserRole.ADMIN);
        userNoAccount.setStatus(UserStatus.ACTIVE);
        userNoAccount.setCreatedAt(now);

        Page<User> page = new PageImpl<>(List.of(userWithWallet, userNoAccount), PageRequest.of(0, 20), 2);
        when(userRepository.findAllWithAccount(any(Pageable.class))).thenReturn(page);
        when(offlineWalletRepository.findByAccount_IdIn(List.of(10L))).thenReturn(List.of(wallet));

        Page<AdminUserSummaryDTO> result = adminService.getUsers(0, 20);

        assertEquals(2, result.getContent().size());
        verify(offlineWalletRepository, times(1)).findByAccount_IdIn(List.of(10L));
        assertEquals("111122223333", result.getContent().get(0).accountNumber());
        assertNull(result.getContent().get(1).accountId());
    }

    @Test
    void getTransactions_paginatesAndMapsSafeFields() {
        Account sender = new Account();
        sender.setId(10L);
        sender.setAccountNumber("100000000001");
        Account receiver = new Account();
        receiver.setId(20L);
        receiver.setAccountNumber("100000000002");

        PaymentTransaction tx = new PaymentTransaction();
        tx.setId(100L);
        tx.setTransactionReference("OFF-REF-1");
        tx.setSenderAccount(sender);
        tx.setReceiverAccount(receiver);
        tx.setAmount(new BigDecimal("200.00"));
        tx.setStatus(TransactionStatus.SUCCESS);
        tx.setIdempotencyKey("SECRET-IDEMP-KEY");
        tx.setPacketFingerprint("SECRET-FINGERPRINT");
        tx.setCreatedAt(LocalDateTime.now());
        tx.setCompletedAt(LocalDateTime.now());

        when(paymentRepository.findAllByOrderByCreatedAtDesc(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(tx), PageRequest.of(0, 20), 1));

        Page<AdminTransactionSummaryDTO> result = adminService.getTransactions(0, 20);
        assertEquals(1, result.getContent().size());
        assertEquals("OFF-REF-1", result.getContent().get(0).transactionReference());
    }

    @Test
    void getDevices_paginatesAndMapsOwnerWithoutPublicKey() {
        User owner = new User();
        owner.setId(7L);
        owner.setEmail("owner@example.com");

        Device device = new Device();
        device.setDeviceIdentifier("dev-uuid-1");
        device.setDeviceName("Chrome Laptop");
        device.setUser(owner);
        device.setPublicKey("{\"kty\":\"EC\",\"crv\":\"P-256\"}");
        device.setStatus(DeviceStatus.ACTIVE);
        device.setRegisteredAt(LocalDateTime.now());

        when(deviceRepository.findAllWithOwner(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(device), PageRequest.of(0, 20), 1));

        Page<AdminDeviceSummaryDTO> result = adminService.getDevices(0, 20);
        assertEquals(1, result.getContent().size());
        assertEquals("owner@example.com", result.getContent().get(0).ownerEmail());
    }

    @Test
    void getAuthorizations_paginatesAndMapsSafeFields() {
        User owner = new User();
        owner.setId(7L);
        owner.setEmail("owner@example.com");
        Account acc = new Account();
        acc.setUser(owner);
        OfflineWallet wallet = new OfflineWallet();
        wallet.setAccount(acc);
        Device device = new Device();
        device.setDeviceIdentifier("dev-1");

        OfflineAuthorization auth = new OfflineAuthorization();
        auth.setAuthorizationId("auth-1");
        auth.setOfflineWallet(wallet);
        auth.setDevice(device);
        auth.setAuthorizedAmount(new BigDecimal("500.00"));
        auth.setRemainingAmount(new BigDecimal("300.00"));
        auth.setStatus(OfflineAuthorizationStatus.ACTIVE);
        auth.setCreatedAt(LocalDateTime.now());
        auth.setExpiresAt(LocalDateTime.now().plusHours(12));

        when(offlineAuthorizationRepository.findAllWithDetails(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(auth), PageRequest.of(0, 20), 1));

        Page<AdminAuthorizationSummaryDTO> result = adminService.getAuthorizations(0, 20);
        assertEquals(1, result.getContent().size());
        AdminAuthorizationSummaryDTO dto = result.getContent().get(0);
        assertEquals("auth-1", dto.authorizationId());
        assertEquals("dev-1", dto.deviceIdentifier());
        assertEquals(7L, dto.ownerId());
        assertEquals("owner@example.com", dto.ownerEmail());
        assertEquals(new BigDecimal("300.00"), dto.remainingAmount());
    }

    @Test
    void adminMutations_delegateAndAuditLogOnlyAfterSuccess() {
        String adminEmail = "admin@example.com";

        UserUpdateRequest updateReq = new UserUpdateRequest();
        updateReq.setFullName("New Name");
        UserProfileResponse profile = new UserProfileResponse();
        when(userService.updateUser(2L, updateReq, adminEmail)).thenReturn(profile);
        adminService.updateUser(2L, updateReq, adminEmail);
        verify(securityAuditService).adminAction(adminEmail, "USER_UPDATE", "USER", "2");

        when(userService.deactivateUser(2L, adminEmail)).thenReturn("account deactivated");
        adminService.deactivateUser(2L, adminEmail);
        verify(securityAuditService).adminAction(adminEmail, "USER_DEACTIVATE", "USER", "2");

        AccountCreateResponseDTO accDto = new AccountCreateResponseDTO();
        when(accountService.blockAccount(10L, adminEmail)).thenReturn(accDto);
        adminService.blockAccount(10L, adminEmail);
        verify(securityAuditService).adminAction(adminEmail, "ACCOUNT_BLOCK", "ACCOUNT", "10");

        when(accountService.unblockAccount(10L, adminEmail)).thenReturn(accDto);
        adminService.unblockAccount(10L, adminEmail);
        verify(securityAuditService).adminAction(adminEmail, "ACCOUNT_UNBLOCK", "ACCOUNT", "10");

        when(accountService.closeAccount(10L, adminEmail)).thenReturn(accDto);
        adminService.closeAccount(10L, adminEmail);
        verify(securityAuditService).adminAction(adminEmail, "ACCOUNT_CLOSE", "ACCOUNT", "10");

        FundingRequestDTO fundReq = new FundingRequestDTO();
        fundReq.setAccountId(10L);
        fundReq.setAmount(new BigDecimal("100.00"));
        when(accountService.fundAccount(fundReq, adminEmail)).thenReturn(accDto);
        adminService.fundAccount(fundReq, adminEmail);
        verify(securityAuditService).adminAction(adminEmail, "ACCOUNT_FUND", "ACCOUNT", "10");

        OfflineAuthorization auth = new OfflineAuthorization();
        auth.setAuthorizationId("auth-99");
        auth.setStatus(OfflineAuthorizationStatus.REVOKED);
        when(offlineAuthorizationService.revokeAuthorization(adminEmail, "auth-99")).thenReturn(auth);
        OfflineAuthorizationResponseDTO authDto = adminService.revokeAuthorization("auth-99", adminEmail);
        assertEquals(OfflineAuthorizationStatus.REVOKED, authDto.getStatus());
        verify(securityAuditService).adminAction(adminEmail, "AUTHORIZATION_REVOKE", "AUTHORIZATION", "auth-99");

        Device dev = new Device();
        dev.setDeviceIdentifier("dev-99");
        dev.setDeviceName("Phone");
        dev.setStatus(DeviceStatus.REVOKED);
        when(deviceService.revokeDeviceAsAdmin(adminEmail, "dev-99")).thenReturn(dev);
        DeviceRegistrationResponseDTO devDto = adminService.revokeDevice("dev-99", adminEmail);
        assertEquals(DeviceStatus.REVOKED, devDto.getStatus());
        verify(securityAuditService).adminAction(adminEmail, "DEVICE_REVOKE", "DEVICE", "dev-99");
    }

    @Test
    void adminMutation_whenServiceThrows_doesNotEmitAuditLog() {
        when(accountService.blockAccount(99L, "admin@example.com"))
                .thenThrow(new AccessDeniedException("Administrators cannot block their own account"));

        assertThrows(AccessDeniedException.class,
                () -> adminService.blockAccount(99L, "admin@example.com"));

        verifyNoInteractions(securityAuditService);
    }

    @Test
    void adminService_classIsNotReadOnlyTransactional() throws NoSuchMethodException {
        assertNull(AdminService.class.getAnnotation(Transactional.class));
        Method getOverview = AdminService.class.getMethod("getOverview");
        assertTrue(getOverview.getAnnotation(Transactional.class).readOnly());
        Method block = AdminService.class.getMethod("blockAccount", Long.class, String.class);
        assertNull(block.getAnnotation(Transactional.class));
    }

    @Test
    void invalidPagination_throwsIllegalArgumentException() {
        assertThrows(IllegalArgumentException.class, () -> adminService.getUsers(-1, 20));
        assertThrows(IllegalArgumentException.class, () -> adminService.getUsers(0, 0));
        assertThrows(IllegalArgumentException.class, () -> adminService.getAuthorizations(0, 101));
    }

    @Test
    void adminDtos_excludeSensitiveFields() {
        Set<String> userFields = Arrays.stream(AdminUserSummaryDTO.class.getRecordComponents())
                .map(RecordComponent::getName)
                .collect(Collectors.toSet());
        assertFalse(userFields.contains("passwordHash"));
        assertFalse(userFields.contains("password"));

        Set<String> deviceFields = Arrays.stream(AdminDeviceSummaryDTO.class.getRecordComponents())
                .map(RecordComponent::getName)
                .collect(Collectors.toSet());
        assertFalse(deviceFields.contains("publicKey"));
        assertFalse(deviceFields.contains("privateKey"));

        Set<String> txFields = Arrays.stream(AdminTransactionSummaryDTO.class.getRecordComponents())
                .map(RecordComponent::getName)
                .collect(Collectors.toSet());
        assertFalse(txFields.contains("idempotencyKey"));
        assertFalse(txFields.contains("packetFingerprint"));
    }
}
