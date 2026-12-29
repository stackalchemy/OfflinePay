package com.OfflinPay.Controller;

import com.OfflinPay.Config.SecurityConfig;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Security.CustomUserDetailsService;
import com.OfflinPay.Service.AccountService;
import com.OfflinPay.Service.SecurityAuditService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AccountController.class)
@Import(SecurityConfig.class)
class GlobalExceptionHandlerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AccountService accountService;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private CustomUserDetailsService customUserDetailsService;

    @MockitoBean
    private SecurityAuditService securityAuditService;

    @Test
    void accessDeniedException_returns403JsonErrorResponse() throws Exception {
        when(accountService.getAccountByID(anyLong(), anyString()))
                .thenThrow(new AccessDeniedException("You cannot access another user's account"));

        mockMvc.perform(get("/api/v1/accounts/99")
                        .with(jwt().jwt(j -> j.subject("alice@example.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_USER"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.Status_code").value(403))
                .andExpect(jsonPath("$.error").value("Forbidden"))
                .andExpect(jsonPath("$.message").value("You cannot access another user's account"))
                .andExpect(jsonPath("$.path").value("/api/v1/accounts/99"))
                .andExpect(jsonPath("$.timestamp").exists());
    }

    @Test
    void resourceNotFound_stillReturns404() throws Exception {
        when(accountService.getAccountByID(anyLong(), anyString()))
                .thenThrow(new ResourceNotFoundException("Account not found"));

        mockMvc.perform(get("/api/v1/accounts/999")
                        .with(jwt().jwt(j -> j.subject("alice@example.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_USER"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.Status_code").value(404));
    }

    @Test
    void unauthenticated_stillReturns401() throws Exception {
        mockMvc.perform(get("/api/v1/accounts/1"))
                .andExpect(status().isUnauthorized());
    }
}
