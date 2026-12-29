
package com.OfflinPay.Service;

import com.OfflinPay.DTO.request.LoginRequestDTO;
import com.OfflinPay.DTO.response.LoginResponseDTO;
import com.OfflinPay.Entity.UserRole;
import com.OfflinPay.Security.CustomUserDetails;
import com.OfflinPay.Security.JwtService;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final SecurityAuditService securityAuditService;

    @Value("${app.jwt.expiration}")
    private Long jwtExpiration;

    public AuthService(
            AuthenticationManager authenticationManager,
            JwtService jwtService, SecurityAuditService securityAuditService) {

        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.securityAuditService = securityAuditService;
    }

    public LoginResponseDTO login(LoginRequestDTO request) {

        try {
            Authentication authentication =
                    authenticationManager.authenticate(
                            new UsernamePasswordAuthenticationToken(
                                    request.getEmail(),
                                    request.getPassword()
                            )
                    );

            CustomUserDetails userDetails =
                    (CustomUserDetails) authentication.getPrincipal();

            securityAuditService.loginSuccess(request.getEmail());
            if (userDetails.getUser() != null && userDetails.getUser().getRole() == UserRole.ADMIN) {
                securityAuditService.adminLoginSuccess(request.getEmail());
            }

            String token = jwtService.generateToken(userDetails);

            return new LoginResponseDTO(token, jwtExpiration);

        } catch (AuthenticationException exception) {

            securityAuditService.loginFailure(request.getEmail());

            throw exception;
        }
    }
}
