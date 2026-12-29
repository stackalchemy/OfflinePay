package com.OfflinPay.Controller;

import com.OfflinPay.Config.SecurityConfig;
import com.OfflinPay.DTO.response.AccountCreateResponseDTO;
import com.OfflinPay.DTO.response.AdminOverviewResponseDTO;
import com.OfflinPay.DTO.response.DeviceRegistrationResponseDTO;
import com.OfflinPay.DTO.response.OfflineAuthorizationResponseDTO;
import com.OfflinPay.DTO.response.UserProfileResponse;
import com.OfflinPay.Entity.DeviceStatus;
import com.OfflinPay.Entity.OfflineAuthorizationStatus;
import com.OfflinPay.Security.CustomUserDetailsService;
import com.OfflinPay.Service.AdminService;
import com.OfflinPay.Service.SecurityAuditService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminController.class)
@Import(SecurityConfig.class)
class AdminControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AdminService adminService;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private CustomUserDetailsService customUserDetailsService;

    @MockitoBean
    private SecurityAuditService securityAuditService;

    @Test
    void unauthenticated_gets401OnAllAdminEndpoints() throws Exception {
        mockMvc.perform(get("/api/v1/admin/overview")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/users")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/users/2")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/accounts/10")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/transactions")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/devices")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/authorizations")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/admin/users/2/deactivate")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/admin/accounts/10/block")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/admin/accounts/10/unblock")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/admin/accounts/10/close")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/admin/accounts/fund")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountId\":10,\"amount\":100.00}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/admin/authorizations/auth-1")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/admin/devices/dev-1")).andExpect(status().isUnauthorized());
    }

    @Test
    void userRole_gets403OnAllAdminEndpoints() throws Exception {
        var userJwt = jwt().authorities(new SimpleGrantedAuthority("ROLE_USER"));

        mockMvc.perform(get("/api/v1/admin/overview").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/users").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/users/2").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/accounts/10").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/transactions").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/devices").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/authorizations").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/admin/users/2")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Hack\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/admin/users/2/deactivate").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/admin/accounts/10/block").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/admin/accounts/10/unblock").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/admin/accounts/10/close").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/admin/accounts/fund")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountId\":10,\"amount\":100.00}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/v1/admin/authorizations/auth-1").with(userJwt)).andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/v1/admin/devices/dev-1").with(userJwt)).andExpect(status().isForbidden());
    }

    @Test
    void adminRole_gets200OnAllAdminEndpoints() throws Exception {
        when(adminService.getOverview()).thenReturn(new AdminOverviewResponseDTO(
                1L, 1L, 1L, 0L,
                BigDecimal.ZERO, BigDecimal.ZERO,
                0L, 0L, 0L, 0L, 0L, 0L
        ));
        when(adminService.getUsers(anyInt(), anyInt())).thenReturn(Page.empty());
        when(adminService.getUserDetails(anyLong())).thenReturn(new UserProfileResponse());
        when(adminService.getAccountDetails(anyLong(), anyString())).thenReturn(new AccountCreateResponseDTO());
        when(adminService.getTransactions(anyInt(), anyInt())).thenReturn(Page.empty());
        when(adminService.getDevices(anyInt(), anyInt())).thenReturn(Page.empty());
        when(adminService.getAuthorizations(anyInt(), anyInt())).thenReturn(Page.empty());
        when(adminService.updateUser(anyLong(), any(), anyString())).thenReturn(new UserProfileResponse());
        when(adminService.deactivateUser(anyLong(), anyString())).thenReturn("account deactivated");
        when(adminService.blockAccount(anyLong(), anyString())).thenReturn(new AccountCreateResponseDTO());
        when(adminService.unblockAccount(anyLong(), anyString())).thenReturn(new AccountCreateResponseDTO());
        when(adminService.closeAccount(anyLong(), anyString())).thenReturn(new AccountCreateResponseDTO());
        when(adminService.fundAccount(any(), anyString())).thenReturn(new AccountCreateResponseDTO());
        when(adminService.revokeAuthorization(anyString(), anyString())).thenReturn(
                new OfflineAuthorizationResponseDTO("auth-1", "dev-1", BigDecimal.TEN, BigDecimal.TEN,
                        OfflineAuthorizationStatus.REVOKED, LocalDateTime.now(), LocalDateTime.now().plusHours(1)));
        when(adminService.revokeDevice(anyString(), anyString())).thenReturn(
                new DeviceRegistrationResponseDTO("dev-1", "Phone", DeviceStatus.REVOKED, LocalDateTime.now()));

        var adminJwt = jwt().jwt(j -> j.subject("admin@example.com"))
                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"));

        mockMvc.perform(get("/api/v1/admin/overview").with(adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(1));
        mockMvc.perform(get("/api/v1/admin/users").with(adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());
        mockMvc.perform(get("/api/v1/admin/users/2").with(adminJwt)).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/admin/accounts/10").with(adminJwt)).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/admin/transactions").with(adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());
        mockMvc.perform(get("/api/v1/admin/devices").with(adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());
        mockMvc.perform(get("/api/v1/admin/authorizations").with(adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());
        mockMvc.perform(patch("/api/v1/admin/users/2")
                        .with(adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Updated Name\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/v1/admin/users/2/deactivate").with(adminJwt)).andExpect(status().isOk());
        mockMvc.perform(patch("/api/v1/admin/accounts/10/block").with(adminJwt)).andExpect(status().isOk());
        mockMvc.perform(patch("/api/v1/admin/accounts/10/unblock").with(adminJwt)).andExpect(status().isOk());
        mockMvc.perform(patch("/api/v1/admin/accounts/10/close").with(adminJwt)).andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/admin/accounts/fund")
                        .with(adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountId\":10,\"amount\":100.00}"))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/api/v1/admin/authorizations/auth-1").with(adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REVOKED"));
        mockMvc.perform(delete("/api/v1/admin/devices/dev-1").with(adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REVOKED"));
    }
}
