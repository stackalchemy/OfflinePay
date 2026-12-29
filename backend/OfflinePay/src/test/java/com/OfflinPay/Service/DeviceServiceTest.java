package com.OfflinPay.Service;

import com.OfflinPay.Entity.*;
import com.OfflinPay.Repository.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DeviceServiceTest {

    @Mock
    private DeviceRepository deviceRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private OfflineWalletRepository offlineWalletRepository;

    @Mock
    private OfflineAuthorizationRepository authorizationRepository;

    @Mock
    private AccountRepository accountRepository;

    private DeviceService deviceService;

    @BeforeEach
    void setUp() {
        deviceService = new DeviceService(
                deviceRepository,
                userRepository,
                offlineWalletRepository,
                authorizationRepository,
                accountRepository
        );
    }

    private static byte[] toFixed32Bytes(BigInteger value) {
        byte[] raw = value.toByteArray();
        if (raw.length == 32) {
            return raw;
        }
        byte[] fixed = new byte[32];
        if (raw.length > 32) {
            System.arraycopy(raw, raw.length - 32, fixed, 0, 32);
        } else {
            System.arraycopy(raw, 0, fixed, 32 - raw.length, raw.length);
        }
        return fixed;
    }

    private static String generateValidP256Jwk() throws Exception {
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("EC");
        kpg.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair kp = kpg.generateKeyPair();
        ECPublicKey pub = (ECPublicKey) kp.getPublic();
        String x = Base64.getUrlEncoder().withoutPadding().encodeToString(toFixed32Bytes(pub.getW().getAffineX()));
        String y = Base64.getUrlEncoder().withoutPadding().encodeToString(toFixed32Bytes(pub.getW().getAffineY()));
        return String.format("{\"kty\":\"EC\",\"crv\":\"P-256\",\"x\":\"%s\",\"y\":\"%s\"}", x, y);
    }

    @Test
    void revokeDeviceShouldSucceedWhenNoWalletExists() {
        String email = "alice@example.com";
        String deviceId = "dev-no-wallet-001";

        User user = new User();
        user.setId(1L);
        user.setEmail(email);
        user.setStatus(UserStatus.ACTIVE);

        Account account = new Account();
        account.setId(10L);
        user.setAccount(account);

        Device device = new Device();
        device.setId(100L);
        device.setDeviceIdentifier(deviceId);
        device.setUser(user);
        device.setStatus(DeviceStatus.ACTIVE);

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(accountRepository.findAccountsWithLock(List.of(10L))).thenReturn(List.of(account));
        when(offlineWalletRepository.findByAccountIdWithLock(10L)).thenReturn(Optional.empty());
        when(deviceRepository.findByDeviceIdentifierWithLock(deviceId)).thenReturn(Optional.of(device));
        when(deviceRepository.save(device)).thenReturn(device);

        Device revoked = deviceService.revokeDevice(email, deviceId);

        assertEquals(DeviceStatus.REVOKED, revoked.getStatus());
        verify(authorizationRepository, never()).findByDeviceIdAndStatus(anyLong(), any());
        verify(offlineWalletRepository, never()).save(any());
        verify(deviceRepository, times(1)).save(device);
    }

    @Test
    void revokeDeviceShouldRevokeActiveAuthorizationsAndReleaseReservedFundsWhenWalletExists() {
        String email = "bob@example.com";
        String deviceId = "dev-with-wallet-001";

        User user = new User();
        user.setId(2L);
        user.setEmail(email);
        user.setStatus(UserStatus.ACTIVE);

        Account account = new Account();
        account.setId(20L);
        user.setAccount(account);

        OfflineWallet wallet = new OfflineWallet();
        wallet.setId(200L);
        wallet.setAccount(account);
        wallet.setBalance(new BigDecimal("1000.00"));
        wallet.setReservedBalance(new BigDecimal("350.00"));
        wallet.setStatus(OfflineWalletStatus.ACTIVE);

        Device device = new Device();
        device.setId(2000L);
        device.setDeviceIdentifier(deviceId);
        device.setUser(user);
        device.setStatus(DeviceStatus.ACTIVE);

        OfflineAuthorization auth = new OfflineAuthorization();
        auth.setAuthorizationId("auth-001");
        auth.setOfflineWallet(wallet);
        auth.setDevice(device);
        auth.setAuthorizedAmount(new BigDecimal("500.00"));
        auth.setRemainingAmount(new BigDecimal("350.00"));
        auth.setExpiresAt(LocalDateTime.now().plusHours(12));
        auth.setStatus(OfflineAuthorizationStatus.ACTIVE);

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(accountRepository.findAccountsWithLock(List.of(20L))).thenReturn(List.of(account));
        when(offlineWalletRepository.findByAccountIdWithLock(20L)).thenReturn(Optional.of(wallet));
        when(deviceRepository.findByDeviceIdentifierWithLock(deviceId)).thenReturn(Optional.of(device));
        when(authorizationRepository.findByDeviceIdAndStatus(2000L, OfflineAuthorizationStatus.ACTIVE))
                .thenReturn(List.of(auth));
        when(authorizationRepository.findByAuthorizationIdWithLock("auth-001"))
                .thenReturn(Optional.of(auth));
        when(deviceRepository.save(device)).thenReturn(device);

        Device revoked = deviceService.revokeDevice(email, deviceId);

        assertEquals(DeviceStatus.REVOKED, revoked.getStatus());
        assertEquals(OfflineAuthorizationStatus.REVOKED, auth.getStatus());
        assertEquals(0, BigDecimal.ZERO.compareTo(wallet.getReservedBalance()));
        assertEquals(0, new BigDecimal("1000.00").compareTo(wallet.getAvailableBalance()));
        verify(authorizationRepository, times(1)).save(auth);
        verify(offlineWalletRepository, times(1)).save(wallet);
        verify(deviceRepository, times(1)).save(device);
    }

    @Test
    void registerDeviceShouldReturnExistingActiveDeviceForDuplicatePublicKey() throws Exception {
        String email = "carol@example.com";
        String jwk = generateValidP256Jwk();

        User user = new User();
        user.setId(3L);
        user.setEmail(email);
        user.setStatus(UserStatus.ACTIVE);

        Device existingActive = new Device();
        existingActive.setId(300L);
        existingActive.setDeviceIdentifier("existing-active-uuid");
        existingActive.setDeviceName("Original Browser");
        existingActive.setPublicKey(jwk);
        existingActive.setUser(user);
        existingActive.setStatus(DeviceStatus.ACTIVE);

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(deviceRepository.findByUserIdAndPublicKey(3L, jwk))
                .thenReturn(List.of(existingActive));

        Device result = deviceService.registerDevice(email, "Duplicate Attempt", jwk);

        assertSame(existingActive, result);
        assertEquals("existing-active-uuid", result.getDeviceIdentifier());
        verify(deviceRepository, never()).save(any());
    }

    @Test
    void registerDeviceShouldRejectPreviouslyRevokedPublicKey() throws Exception {
        String email = "dan@example.com";
        String jwk = generateValidP256Jwk();

        User user = new User();
        user.setId(4L);
        user.setEmail(email);
        user.setStatus(UserStatus.ACTIVE);

        Device revoked = new Device();
        revoked.setId(400L);
        revoked.setDeviceIdentifier("revoked-uuid");
        revoked.setPublicKey(jwk);
        revoked.setUser(user);
        revoked.setStatus(DeviceStatus.REVOKED);

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(deviceRepository.findByUserIdAndPublicKey(4L, jwk))
                .thenReturn(List.of(revoked));

        IllegalStateException ex = assertThrows(
                IllegalStateException.class,
                () -> deviceService.registerDevice(email, "Retry Browser", jwk)
        );

        assertTrue(ex.getMessage().contains("revoked"));
        verify(deviceRepository, never()).save(any());
    }

    @Test
    void revokeDeviceAsAdmin_locksOwnerResourcesInOrder_releasesReserve_supportsInactiveOwner() {
        User admin = new User();
        admin.setId(99L);
        admin.setEmail("admin@example.com");
        admin.setRole(UserRole.ADMIN);
        admin.setStatus(UserStatus.ACTIVE);
        Account adminAccount = new Account();
        adminAccount.setId(999L);
        admin.setAccount(adminAccount);

        User owner = new User();
        owner.setId(5L);
        owner.setEmail("deactivated@example.com");
        owner.setRole(UserRole.USER);
        owner.setStatus(UserStatus.DEACTIVATED);
        Account ownerAccount = new Account();
        ownerAccount.setId(50L);
        owner.setAccount(ownerAccount);

        OfflineWallet ownerWallet = new OfflineWallet();
        ownerWallet.setId(500L);
        ownerWallet.setAccount(ownerAccount);
        ownerWallet.setBalance(new BigDecimal("1000.00"));
        ownerWallet.setReservedBalance(new BigDecimal("300.00"));

        Device device = new Device();
        device.setId(77L);
        device.setDeviceIdentifier("dev-owner-1");
        device.setDeviceName("Old Phone");
        device.setUser(owner);
        device.setStatus(DeviceStatus.ACTIVE);

        OfflineAuthorization activeAuth = new OfflineAuthorization();
        activeAuth.setAuthorizationId("auth-owner-1");
        activeAuth.setDevice(device);
        activeAuth.setOfflineWallet(ownerWallet);
        activeAuth.setAuthorizedAmount(new BigDecimal("300.00"));
        activeAuth.setRemainingAmount(new BigDecimal("200.00"));
        activeAuth.setStatus(OfflineAuthorizationStatus.ACTIVE);
        activeAuth.setExpiresAt(LocalDateTime.now(java.time.ZoneOffset.UTC).plusHours(5));

        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));
        when(deviceRepository.findByDeviceIdentifier("dev-owner-1")).thenReturn(Optional.of(device));
        when(accountRepository.findAccountsWithLock(List.of(50L))).thenReturn(List.of(ownerAccount));
        when(offlineWalletRepository.findByAccountIdWithLock(50L)).thenReturn(Optional.of(ownerWallet));
        when(deviceRepository.findByDeviceIdentifierWithLock("dev-owner-1")).thenReturn(Optional.of(device));
        when(authorizationRepository.findByDeviceIdAndStatus(77L, OfflineAuthorizationStatus.ACTIVE))
                .thenReturn(List.of(activeAuth));
        when(authorizationRepository.findByAuthorizationIdWithLock("auth-owner-1"))
                .thenReturn(Optional.of(activeAuth));
        when(deviceRepository.save(any(Device.class))).thenAnswer(inv -> inv.getArgument(0));

        Device revoked = deviceService.revokeDeviceAsAdmin("admin@example.com", "dev-owner-1");

        assertEquals(DeviceStatus.REVOKED, revoked.getStatus());
        assertEquals(OfflineAuthorizationStatus.REVOKED, activeAuth.getStatus());
        assertEquals(0, new BigDecimal("100.00").compareTo(ownerWallet.getReservedBalance()));

        InOrder inOrder = inOrder(accountRepository, offlineWalletRepository, deviceRepository, authorizationRepository);
        inOrder.verify(accountRepository).findAccountsWithLock(List.of(50L));
        inOrder.verify(offlineWalletRepository).findByAccountIdWithLock(50L);
        inOrder.verify(deviceRepository).findByDeviceIdentifierWithLock("dev-owner-1");
        inOrder.verify(authorizationRepository).findByAuthorizationIdWithLock("auth-owner-1");
        verify(accountRepository, never()).findAccountsWithLock(List.of(999L));
    }

    @Test
    void revokeDeviceAsAdmin_nonAdminRejected() {
        User regular = new User();
        regular.setId(1L);
        regular.setEmail("user@example.com");
        regular.setRole(UserRole.USER);
        regular.setStatus(UserStatus.ACTIVE);
        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(regular));

        assertThrows(AccessDeniedException.class,
                () -> deviceService.revokeDeviceAsAdmin("user@example.com", "dev-1"));
        verify(deviceRepository, never()).save(any());
    }

    @Test
    void revokeDeviceAsAdmin_invalidReservedBalance_throwsForRollback() {
        User admin = new User();
        admin.setId(99L);
        admin.setEmail("admin@example.com");
        admin.setRole(UserRole.ADMIN);
        admin.setStatus(UserStatus.ACTIVE);

        User owner = new User();
        owner.setId(5L);
        Account ownerAccount = new Account();
        ownerAccount.setId(50L);
        owner.setAccount(ownerAccount);

        OfflineWallet ownerWallet = new OfflineWallet();
        ownerWallet.setAccount(ownerAccount);
        ownerWallet.setReservedBalance(new BigDecimal("50.00")); // less than remainingAmount

        Device device = new Device();
        device.setId(77L);
        device.setDeviceIdentifier("dev-bad");
        device.setUser(owner);
        device.setStatus(DeviceStatus.ACTIVE);

        OfflineAuthorization activeAuth = new OfflineAuthorization();
        activeAuth.setAuthorizationId("auth-bad");
        activeAuth.setDevice(device);
        activeAuth.setRemainingAmount(new BigDecimal("200.00"));
        activeAuth.setStatus(OfflineAuthorizationStatus.ACTIVE);
        activeAuth.setExpiresAt(LocalDateTime.now(java.time.ZoneOffset.UTC).plusHours(5));

        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));
        when(deviceRepository.findByDeviceIdentifier("dev-bad")).thenReturn(Optional.of(device));
        when(accountRepository.findAccountsWithLock(List.of(50L))).thenReturn(List.of(ownerAccount));
        when(offlineWalletRepository.findByAccountIdWithLock(50L)).thenReturn(Optional.of(ownerWallet));
        when(deviceRepository.findByDeviceIdentifierWithLock("dev-bad")).thenReturn(Optional.of(device));
        when(authorizationRepository.findByDeviceIdAndStatus(77L, OfflineAuthorizationStatus.ACTIVE))
                .thenReturn(List.of(activeAuth));
        when(authorizationRepository.findByAuthorizationIdWithLock("auth-bad"))
                .thenReturn(Optional.of(activeAuth));

        assertThrows(IllegalStateException.class,
                () -> deviceService.revokeDeviceAsAdmin("admin@example.com", "dev-bad"));
        verify(deviceRepository, never()).save(any());
        verify(offlineWalletRepository, never()).save(any());
    }
}
