package com.OfflinPay.Controller;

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
import com.OfflinPay.Service.AdminService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    // ==========================================
    // READ ENDPOINTS
    // ==========================================

    @GetMapping("/overview")
    public ResponseEntity<AdminOverviewResponseDTO> getOverview() {
        return ResponseEntity.ok(adminService.getOverview());
    }

    @GetMapping("/users")
    public ResponseEntity<Page<AdminUserSummaryDTO>> getUsers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminService.getUsers(page, size));
    }

    @GetMapping("/users/{userId}")
    public ResponseEntity<UserProfileResponse> getUserDetails(@PathVariable Long userId) {
        return ResponseEntity.ok(adminService.getUserDetails(userId));
    }

    @GetMapping("/accounts/{accountId}")
    public ResponseEntity<AccountCreateResponseDTO> getAccountDetails(
            @PathVariable Long accountId,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.getAccountDetails(accountId, authentication.getName()));
    }

    @GetMapping("/transactions")
    public ResponseEntity<Page<AdminTransactionSummaryDTO>> getTransactions(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminService.getTransactions(page, size));
    }

    @GetMapping("/devices")
    public ResponseEntity<Page<AdminDeviceSummaryDTO>> getDevices(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminService.getDevices(page, size));
    }

    @GetMapping("/authorizations")
    public ResponseEntity<Page<AdminAuthorizationSummaryDTO>> getAuthorizations(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminService.getAuthorizations(page, size));
    }

    // ==========================================
    // ADMIN MANAGEMENT MUTATIONS
    // ==========================================

    @PatchMapping("/users/{userId}")
    public ResponseEntity<UserProfileResponse> updateUser(
            @PathVariable Long userId,
            @Valid @RequestBody UserUpdateRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.updateUser(userId, request, authentication.getName()));
    }

    @PatchMapping("/users/{userId}/deactivate")
    public ResponseEntity<String> deactivateUser(
            @PathVariable Long userId,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.deactivateUser(userId, authentication.getName()));
    }

    @PatchMapping("/accounts/{accountId}/block")
    public ResponseEntity<AccountCreateResponseDTO> blockAccount(
            @PathVariable Long accountId,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.blockAccount(accountId, authentication.getName()));
    }

    @PatchMapping("/accounts/{accountId}/unblock")
    public ResponseEntity<AccountCreateResponseDTO> unblockAccount(
            @PathVariable Long accountId,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.unblockAccount(accountId, authentication.getName()));
    }

    @PatchMapping("/accounts/{accountId}/close")
    public ResponseEntity<AccountCreateResponseDTO> closeAccount(
            @PathVariable Long accountId,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.closeAccount(accountId, authentication.getName()));
    }

    @PostMapping("/accounts/fund")
    public ResponseEntity<AccountCreateResponseDTO> fundAccount(
            @Valid @RequestBody FundingRequestDTO request,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.fundAccount(request, authentication.getName()));
    }

    @DeleteMapping("/authorizations/{authorizationId}")
    public ResponseEntity<OfflineAuthorizationResponseDTO> revokeAuthorization(
            @PathVariable String authorizationId,
            Authentication authentication) {
        return ResponseEntity.ok(
                adminService.revokeAuthorization(authorizationId, authentication.getName())
        );
    }

    @DeleteMapping("/devices/{deviceIdentifier}")
    public ResponseEntity<DeviceRegistrationResponseDTO> revokeDevice(
            @PathVariable String deviceIdentifier,
            Authentication authentication) {
        return ResponseEntity.ok(
                adminService.revokeDevice(deviceIdentifier, authentication.getName())
        );
    }
}
