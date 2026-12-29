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
import com.OfflinPay.Entity.UserStatus;
import com.OfflinPay.Repository.AccountRepository;
import com.OfflinPay.Repository.DeviceRepository;
import com.OfflinPay.Repository.OfflineAuthorizationRepository;
import com.OfflinPay.Repository.OfflineWalletRepository;
import com.OfflinPay.Repository.PaymentRepository;
import com.OfflinPay.Repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AdminService {

    public static final int DEFAULT_PAGE = 0;
    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_PAGE_SIZE = 100;

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final OfflineWalletRepository offlineWalletRepository;
    private final DeviceRepository deviceRepository;
    private final OfflineAuthorizationRepository offlineAuthorizationRepository;
    private final PaymentRepository paymentRepository;
    private final UserService userService;
    private final AccountService accountService;
    private final DeviceService deviceService;
    private final OfflineAuthorizationService offlineAuthorizationService;
    private final SecurityAuditService securityAuditService;

    public AdminService(
            UserRepository userRepository,
            AccountRepository accountRepository,
            OfflineWalletRepository offlineWalletRepository,
            DeviceRepository deviceRepository,
            OfflineAuthorizationRepository offlineAuthorizationRepository,
            PaymentRepository paymentRepository,
            UserService userService,
            AccountService accountService,
            DeviceService deviceService,
            OfflineAuthorizationService offlineAuthorizationService,
            SecurityAuditService securityAuditService) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.offlineWalletRepository = offlineWalletRepository;
        this.deviceRepository = deviceRepository;
        this.offlineAuthorizationRepository = offlineAuthorizationRepository;
        this.paymentRepository = paymentRepository;
        this.userService = userService;
        this.accountService = accountService;
        this.deviceService = deviceService;
        this.offlineAuthorizationService = offlineAuthorizationService;
        this.securityAuditService = securityAuditService;
    }

    // ==========================================
    // READ-ONLY QUERIES
    // ==========================================

    @Transactional(readOnly = true)
    public AdminOverviewResponseDTO getOverview() {
        BigDecimal totalWalletFloat = offlineWalletRepository.sumTotalBalance();
        BigDecimal totalReservedFloat = offlineWalletRepository.sumTotalReservedBalance();

        return new AdminOverviewResponseDTO(
                userRepository.count(),
                userRepository.countByStatus(UserStatus.ACTIVE),
                accountRepository.countByStatus(AccountStatus.ACTIVE),
                accountRepository.countByStatus(AccountStatus.BLOCKED),
                totalWalletFloat != null ? totalWalletFloat : BigDecimal.ZERO,
                totalReservedFloat != null ? totalReservedFloat : BigDecimal.ZERO,
                deviceRepository.countByStatus(DeviceStatus.ACTIVE),
                deviceRepository.countByStatus(DeviceStatus.REVOKED),
                offlineAuthorizationRepository.countByStatus(OfflineAuthorizationStatus.ACTIVE),
                paymentRepository.countByStatus(TransactionStatus.PENDING),
                paymentRepository.countByStatus(TransactionStatus.SUCCESS),
                paymentRepository.countByStatus(TransactionStatus.FAILED)
        );
    }

    @Transactional(readOnly = true)
    public Page<AdminUserSummaryDTO> getUsers(int page, int size) {
        Pageable pageable = buildPageable(page, size);
        Page<User> userPage = userRepository.findAllWithAccount(pageable);

        List<Long> accountIds = userPage.getContent().stream()
                .map(User::getAccount)
                .filter(Objects::nonNull)
                .map(Account::getId)
                .filter(Objects::nonNull)
                .toList();

        Map<Long, OfflineWallet> walletsByAccountId = accountIds.isEmpty()
                ? Collections.emptyMap()
                : offlineWalletRepository.findByAccount_IdIn(accountIds).stream()
                        .filter(w -> w.getAccount() != null && w.getAccount().getId() != null)
                        .collect(Collectors.toMap(
                                w -> w.getAccount().getId(),
                                Function.identity(),
                                (first, second) -> first
                        ));

        return userPage.map(user -> mapToUserSummary(user, walletsByAccountId));
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getUserDetails(Long userId) {
        return userService.getUserByID(userId);
    }

    @Transactional(readOnly = true)
    public AccountCreateResponseDTO getAccountDetails(Long accountId, String adminEmail) {
        return accountService.getAccountByID(accountId, adminEmail);
    }

    @Transactional(readOnly = true)
    public Page<AdminTransactionSummaryDTO> getTransactions(int page, int size) {
        Pageable pageable = buildPageable(page, size);
        return paymentRepository.findAllByOrderByCreatedAtDesc(pageable)
                .map(this::mapToTransactionSummary);
    }

    @Transactional(readOnly = true)
    public Page<AdminDeviceSummaryDTO> getDevices(int page, int size) {
        Pageable pageable = buildPageable(page, size);
        return deviceRepository.findAllWithOwner(pageable)
                .map(this::mapToDeviceSummary);
    }

    @Transactional(readOnly = true)
    public Page<AdminAuthorizationSummaryDTO> getAuthorizations(int page, int size) {
        Pageable pageable = buildPageable(page, size);
        return offlineAuthorizationRepository.findAllWithDetails(pageable)
                .map(this::mapToAuthorizationSummary);
    }

    // ==========================================
    // ADMIN MUTATIONS (non-transactional wrapper so audit logs fire ONLY after commit)
    // ==========================================

    public UserProfileResponse updateUser(Long userId, UserUpdateRequest request, String adminEmail) {
        UserProfileResponse updated = userService.updateUser(userId, request, adminEmail);
        securityAuditService.adminAction(adminEmail, "USER_UPDATE", "USER", String.valueOf(userId));
        return updated;
    }

    public String deactivateUser(Long userId, String adminEmail) {
        String message = userService.deactivateUser(userId, adminEmail);
        securityAuditService.adminAction(adminEmail, "USER_DEACTIVATE", "USER", String.valueOf(userId));
        return message;
    }

    public AccountCreateResponseDTO blockAccount(Long accountId, String adminEmail) {
        AccountCreateResponseDTO result = accountService.blockAccount(accountId, adminEmail);
        securityAuditService.adminAction(adminEmail, "ACCOUNT_BLOCK", "ACCOUNT", String.valueOf(accountId));
        return result;
    }

    public AccountCreateResponseDTO unblockAccount(Long accountId, String adminEmail) {
        AccountCreateResponseDTO result = accountService.unblockAccount(accountId, adminEmail);
        securityAuditService.adminAction(adminEmail, "ACCOUNT_UNBLOCK", "ACCOUNT", String.valueOf(accountId));
        return result;
    }

    public AccountCreateResponseDTO closeAccount(Long accountId, String adminEmail) {
        AccountCreateResponseDTO result = accountService.closeAccount(accountId, adminEmail);
        securityAuditService.adminAction(adminEmail, "ACCOUNT_CLOSE", "ACCOUNT", String.valueOf(accountId));
        return result;
    }

    public AccountCreateResponseDTO fundAccount(FundingRequestDTO request, String adminEmail) {
        AccountCreateResponseDTO result = accountService.fundAccount(request, adminEmail);
        securityAuditService.adminAction(
                adminEmail,
                "ACCOUNT_FUND",
                "ACCOUNT",
                String.valueOf(request.getAccountId())
        );
        return result;
    }

    public OfflineAuthorizationResponseDTO revokeAuthorization(String authorizationId, String adminEmail) {
        OfflineAuthorization authorization =
                offlineAuthorizationService.revokeAuthorization(adminEmail, authorizationId);
        OfflineAuthorizationResponseDTO dto = OfflineAuthorizationResponseDTO.fromEntity(authorization);
        securityAuditService.adminAction(adminEmail, "AUTHORIZATION_REVOKE", "AUTHORIZATION", authorizationId);
        return dto;
    }

    public DeviceRegistrationResponseDTO revokeDevice(String deviceIdentifier, String adminEmail) {
        Device device = deviceService.revokeDeviceAsAdmin(adminEmail, deviceIdentifier);
        DeviceRegistrationResponseDTO dto = DeviceRegistrationResponseDTO.fromEntity(device);
        securityAuditService.adminAction(adminEmail, "DEVICE_REVOKE", "DEVICE", deviceIdentifier);
        return dto;
    }

    // ==========================================
    // MAPPERS & VALIDATION
    // ==========================================

    private Pageable buildPageable(int page, int size) {
        if (page < 0) {
            throw new IllegalArgumentException("Page index must be zero or greater");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new IllegalArgumentException(
                    "Page size must be between 1 and " + MAX_PAGE_SIZE
            );
        }
        return PageRequest.of(page, size);
    }

    private AdminUserSummaryDTO mapToUserSummary(
            User user,
            Map<Long, OfflineWallet> walletsByAccountId) {
        Account account = user.getAccount();
        OfflineWallet wallet = (account != null && account.getId() != null)
                ? walletsByAccountId.get(account.getId())
                : null;

        return new AdminUserSummaryDTO(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getPhoneNumber(),
                user.getRole(),
                user.getStatus(),
                user.getCreatedAt(),
                account != null ? account.getId() : null,
                account != null ? account.getAccountNumber() : null,
                account != null ? account.getStatus() : null,
                account != null ? account.getBalance() : null,
                wallet != null ? wallet.getBalance() : null,
                wallet != null ? wallet.getReservedBalance() : null
        );
    }

    private AdminTransactionSummaryDTO mapToTransactionSummary(PaymentTransaction tx) {
        Account sender = tx.getSenderAccount();
        Account receiver = tx.getReceiverAccount();

        return new AdminTransactionSummaryDTO(
                tx.getId(),
                tx.getTransactionReference(),
                sender != null ? sender.getId() : null,
                sender != null ? sender.getAccountNumber() : null,
                receiver != null ? receiver.getId() : null,
                receiver != null ? receiver.getAccountNumber() : null,
                tx.getAmount(),
                tx.getStatus(),
                tx.getCreatedAt(),
                tx.getCompletedAt()
        );
    }

    private AdminDeviceSummaryDTO mapToDeviceSummary(Device device) {
        User owner = device.getUser();
        return new AdminDeviceSummaryDTO(
                device.getDeviceIdentifier(),
                device.getDeviceName(),
                owner != null ? owner.getId() : null,
                owner != null ? owner.getEmail() : null,
                device.getStatus(),
                device.getRegisteredAt()
        );
    }

    private AdminAuthorizationSummaryDTO mapToAuthorizationSummary(OfflineAuthorization auth) {
        User owner = (auth.getOfflineWallet() != null && auth.getOfflineWallet().getAccount() != null)
                ? auth.getOfflineWallet().getAccount().getUser()
                : null;
        Device device = auth.getDevice();

        return new AdminAuthorizationSummaryDTO(
                auth.getAuthorizationId(),
                device != null ? device.getDeviceIdentifier() : null,
                owner != null ? owner.getId() : null,
                owner != null ? owner.getEmail() : null,
                auth.getAuthorizedAmount(),
                auth.getRemainingAmount(),
                auth.getStatus(),
                auth.getCreatedAt(),
                auth.getExpiresAt()
        );
    }
}
