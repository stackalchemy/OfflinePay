package com.OfflinPay.Service;

import com.OfflinPay.DTO.response.OfflineAuthorizationResponseDTO;
import com.OfflinPay.Entity.*;
import com.OfflinPay.Repository.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OfflineAuthorizationServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private OfflineWalletRepository offlineWalletRepository;

    @Mock
    private OfflineAuthorizationRepository authorizationRepository;

    @Mock
    private DeviceRepository deviceRepository;

    @Mock
    private AccountRepository accountRepository;

    private OfflineAuthorizationService authorizationService;

    @BeforeEach
    void setUp() {
        authorizationService = new OfflineAuthorizationService(
                userRepository,
                offlineWalletRepository,
                authorizationRepository,
                deviceRepository,
                accountRepository
        );
    }

    @Test
    void getAuthorizationsShouldMapDeviceIdentifierFromAssociatedDevice() {
        String email = "user@example.com";

        User user = new User();
        user.setId(1L);
        user.setEmail(email);
        user.setStatus(UserStatus.ACTIVE);

        Account account = new Account();
        account.setId(10L);
        user.setAccount(account);

        OfflineWallet wallet = new OfflineWallet();
        wallet.setId(50L);
        wallet.setAccount(account);

        Device device = new Device();
        device.setId(77L);
        device.setDeviceIdentifier("dev-uuid-77");
        device.setPublicKey("SENSITIVE-SHOULD-NOT-APPEAR");

        OfflineAuthorization auth = new OfflineAuthorization();
        auth.setAuthorizationId("auth-uuid-1");
        auth.setOfflineWallet(wallet);
        auth.setDevice(device);
        auth.setAuthorizedAmount(new BigDecimal("500.00"));
        auth.setRemainingAmount(new BigDecimal("300.00"));
        auth.setStatus(OfflineAuthorizationStatus.ACTIVE);
        auth.setCreatedAt(LocalDateTime.now().minusHours(1));
        auth.setExpiresAt(LocalDateTime.now().plusHours(23));

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(offlineWalletRepository.findByAccount_Id(10L)).thenReturn(Optional.of(wallet));
        when(authorizationRepository.findByOfflineWalletId(50L)).thenReturn(List.of(auth));

        List<OfflineAuthorizationResponseDTO> results =
                authorizationService.getAuthorizations(email);

        assertEquals(1, results.size());
        OfflineAuthorizationResponseDTO dto = results.get(0);
        assertEquals("auth-uuid-1", dto.getAuthorizationId());
        assertEquals("dev-uuid-77", dto.getDeviceIdentifier());
        assertEquals(0, new BigDecimal("500.00").compareTo(dto.getAuthorizedAmount()));
        assertEquals(0, new BigDecimal("300.00").compareTo(dto.getRemainingAmount()));
        assertEquals(OfflineAuthorizationStatus.ACTIVE, dto.getStatus());
    }

    @Test
    void createAuthorizationShouldReserveFundsAndSetRemainingAmount() {
        String email = "payer@example.com";
        String deviceId = "active-dev-01";
        BigDecimal authAmount = new BigDecimal("200.00");

        User user = new User();
        user.setId(2L);
        user.setEmail(email);
        user.setStatus(UserStatus.ACTIVE);

        Account account = new Account();
        account.setId(20L);
        account.setStatus(AccountStatus.ACTIVE);
        user.setAccount(account);

        OfflineWallet wallet = new OfflineWallet();
        wallet.setId(60L);
        wallet.setAccount(account);
        wallet.setBalance(new BigDecimal("1000.00"));
        wallet.setReservedBalance(new BigDecimal("100.00"));
        wallet.setStatus(OfflineWalletStatus.ACTIVE);

        Device device = new Device();
        device.setId(88L);
        device.setDeviceIdentifier(deviceId);
        device.setUser(user);
        device.setStatus(DeviceStatus.ACTIVE);

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(accountRepository.findAccountsWithLock(List.of(20L))).thenReturn(List.of(account));
        when(offlineWalletRepository.findByAccountIdWithLock(20L)).thenReturn(Optional.of(wallet));
        when(deviceRepository.findByDeviceIdentifierWithLock(deviceId)).thenReturn(Optional.of(device));
        when(authorizationRepository.save(any(OfflineAuthorization.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        OfflineAuthorization created = authorizationService.createAuthorization(
                email,
                authAmount,
                LocalDateTime.now().plusDays(1),
                deviceId
        );

        assertEquals(0, new BigDecimal("300.00").compareTo(wallet.getReservedBalance()));
        assertEquals(0, new BigDecimal("700.00").compareTo(wallet.getAvailableBalance()));
        assertEquals(0, authAmount.compareTo(created.getAuthorizedAmount()));
        assertEquals(0, authAmount.compareTo(created.getRemainingAmount()));
        assertEquals(OfflineAuthorizationStatus.ACTIVE, created.getStatus());
        assertEquals(deviceId, created.getDevice().getDeviceIdentifier());
    }

    @Test
    void revokeAuthorizationShouldReleaseOnlyUnusedRemainingAmount() {
        String email = "owner@example.com";
        String authId = "auth-partial-used";

        User user = new User();
        user.setId(3L);
        user.setEmail(email);
        user.setRole(UserRole.USER);
        user.setStatus(UserStatus.ACTIVE);

        Account account = new Account();
        account.setId(30L);
        account.setUser(user);
        user.setAccount(account);

        OfflineWallet wallet = new OfflineWallet();
        wallet.setId(70L);
        wallet.setAccount(account);
        wallet.setBalance(new BigDecimal("1000.00"));
        wallet.setReservedBalance(new BigDecimal("350.00"));
        wallet.setStatus(OfflineWalletStatus.ACTIVE);

        Device device = new Device();
        device.setDeviceIdentifier("dev-30");

        OfflineAuthorization auth = new OfflineAuthorization();
        auth.setAuthorizationId(authId);
        auth.setOfflineWallet(wallet);
        auth.setDevice(device);
        auth.setAuthorizedAmount(new BigDecimal("500.00"));
        auth.setRemainingAmount(new BigDecimal("150.00"));
        auth.setExpiresAt(LocalDateTime.now().plusHours(6));
        auth.setStatus(OfflineAuthorizationStatus.ACTIVE);

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(authorizationRepository.findByAuthorizationId(authId)).thenReturn(Optional.of(auth));
        when(offlineWalletRepository.findById(70L)).thenReturn(Optional.of(wallet));
        when(accountRepository.findAccountsWithLock(List.of(30L))).thenReturn(List.of(account));
        when(offlineWalletRepository.findByAccountIdWithLock(30L)).thenReturn(Optional.of(wallet));
        when(authorizationRepository.findByAuthorizationIdWithLock(authId)).thenReturn(Optional.of(auth));
        when(authorizationRepository.save(auth)).thenReturn(auth);

        OfflineAuthorization revoked = authorizationService.revokeAuthorization(email, authId);

        assertEquals(OfflineAuthorizationStatus.REVOKED, revoked.getStatus());
        assertEquals(0, new BigDecimal("200.00").compareTo(wallet.getReservedBalance()));
        assertEquals(0, new BigDecimal("800.00").compareTo(wallet.getAvailableBalance()));
        assertEquals("dev-30", OfflineAuthorizationResponseDTO.fromEntity(revoked).getDeviceIdentifier());
    }

    @Test
    void dtoFromEntityShouldHandleNullDeviceSafely() {
        OfflineAuthorization auth = new OfflineAuthorization();
        auth.setAuthorizationId("auth-null-dev");
        auth.setAuthorizedAmount(new BigDecimal("100.00"));
        auth.setRemainingAmount(new BigDecimal("100.00"));
        auth.setStatus(OfflineAuthorizationStatus.ACTIVE);

        OfflineAuthorizationResponseDTO dto = OfflineAuthorizationResponseDTO.fromEntity(auth);

        assertEquals("auth-null-dev", dto.getAuthorizationId());
        assertNull(dto.getDeviceIdentifier());
    }

    @Test
    void createAuthorizationShouldUseUtcEvenWhenClockZoneIsIst() {
        // Fixed instant: 2026-12-29T06:00:00Z (which is 2026-12-29T11:30:00 in IST)
        Clock istClock = Clock.fixed(
                Instant.parse("2026-12-29T06:00:00Z"),
                ZoneId.of("Asia/Kolkata")
        );
        authorizationService.setClock(istClock);

        // An expiry of 2026-12-29T06:00:00 (exact UTC now) must be rejected (boundary: not strictly after)
        IllegalArgumentException atBoundary = assertThrows(
                IllegalArgumentException.class,
                () -> authorizationService.createAuthorization(
                        "user@example.com",
                        new BigDecimal("100.00"),
                        LocalDateTime.of(2026, 12, 29, 6, 0, 0),
                        "dev-ist"
                )
        );
        assertEquals("Authorization expiry must be in the future", atBoundary.getMessage());

        // An expiry of 2026-12-29T05:59:59 (1 second before UTC now) must also be rejected
        assertThrows(
                IllegalArgumentException.class,
                () -> authorizationService.createAuthorization(
                        "user@example.com",
                        new BigDecimal("100.00"),
                        LocalDateTime.of(2026, 12, 29, 5, 59, 59),
                        "dev-ist"
                )
        );
    }

    @Test
    void expireAuthorizationShouldExpireExactlyAtUtcBoundaryIgnoringIstOffset() {
        // Fixed instant: 2026-12-29T06:00:00Z (11:30:00 IST)
        Clock istClock = Clock.fixed(
                Instant.parse("2026-12-29T06:00:00Z"),
                ZoneId.of("Asia/Kolkata")
        );
        authorizationService.setClock(istClock);

        Account account = new Account();
        account.setId(99L);

        OfflineWallet wallet = new OfflineWallet();
        wallet.setId(199L);
        wallet.setAccount(account);
        wallet.setBalance(new BigDecimal("500.00"));
        wallet.setReservedBalance(new BigDecimal("200.00"));
        wallet.setStatus(OfflineWalletStatus.ACTIVE);

        OfflineAuthorization auth = new OfflineAuthorization();
        auth.setAuthorizationId("auth-utc-boundary");
        auth.setOfflineWallet(wallet);
        auth.setAuthorizedAmount(new BigDecimal("200.00"));
        auth.setRemainingAmount(new BigDecimal("200.00"));
        auth.setStatus(OfflineAuthorizationStatus.ACTIVE);
        // Exact UTC boundary: 2026-12-29T06:00:00
        auth.setExpiresAt(LocalDateTime.of(2026, 12, 29, 6, 0, 0));

        when(authorizationRepository.findByAuthorizationId("auth-utc-boundary"))
                .thenReturn(Optional.of(auth));
        when(offlineWalletRepository.findById(199L)).thenReturn(Optional.of(wallet));
        when(accountRepository.findAccountsWithLock(List.of(99L))).thenReturn(List.of(account));
        when(offlineWalletRepository.findByAccountIdWithLock(99L)).thenReturn(Optional.of(wallet));
        when(authorizationRepository.findByAuthorizationIdWithLock("auth-utc-boundary"))
                .thenReturn(Optional.of(auth));

        authorizationService.expireAuthorization("auth-utc-boundary");

        assertEquals(OfflineAuthorizationStatus.EXPIRED, auth.getStatus());
        assertEquals(0, BigDecimal.ZERO.compareTo(wallet.getReservedBalance()));
        verify(offlineWalletRepository, times(1)).save(wallet);
        verify(authorizationRepository, times(1)).save(auth);
    }

    @Test
    void expireAuthorizationShouldNotExpireBeforeUtcBoundary() {
        // Fixed instant: 2026-12-29T06:00:00Z
        Clock utcClock = Clock.fixed(
                Instant.parse("2026-12-29T06:00:00Z"),
                ZoneOffset.UTC
        );
        authorizationService.setClock(utcClock);

        Account account = new Account();
        account.setId(98L);

        OfflineWallet wallet = new OfflineWallet();
        wallet.setId(198L);
        wallet.setAccount(account);
        wallet.setBalance(new BigDecimal("500.00"));
        wallet.setReservedBalance(new BigDecimal("200.00"));

        OfflineAuthorization auth = new OfflineAuthorization();
        auth.setAuthorizationId("auth-not-expired");
        auth.setOfflineWallet(wallet);
        auth.setRemainingAmount(new BigDecimal("200.00"));
        auth.setStatus(OfflineAuthorizationStatus.ACTIVE);
        // 1 second AFTER UTC now
        auth.setExpiresAt(LocalDateTime.of(2026, 12, 29, 6, 0, 1));

        when(authorizationRepository.findByAuthorizationId("auth-not-expired"))
                .thenReturn(Optional.of(auth));
        when(offlineWalletRepository.findById(198L)).thenReturn(Optional.of(wallet));
        when(accountRepository.findAccountsWithLock(List.of(98L))).thenReturn(List.of(account));
        when(offlineWalletRepository.findByAccountIdWithLock(98L)).thenReturn(Optional.of(wallet));
        when(authorizationRepository.findByAuthorizationIdWithLock("auth-not-expired"))
                .thenReturn(Optional.of(auth));

        authorizationService.expireAuthorization("auth-not-expired");

        assertEquals(OfflineAuthorizationStatus.ACTIVE, auth.getStatus());
        assertEquals(0, new BigDecimal("200.00").compareTo(wallet.getReservedBalance()));
        verify(offlineWalletRepository, never()).save(any());
        verify(authorizationRepository, never()).save(any());
    }
}
