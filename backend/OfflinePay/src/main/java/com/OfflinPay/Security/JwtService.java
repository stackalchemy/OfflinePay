
package com.OfflinPay.Security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;

@Service
public class JwtService {

    private final JwtEncoder jwtEncoder;
    private final JwtDecoder jwtDecoder;

    @Value("${app.jwt.expiration}")
    private long jwtExpiration;

    public JwtService(
            JwtEncoder jwtEncoder,
            JwtDecoder jwtDecoder) {

        this.jwtEncoder = jwtEncoder;
        this.jwtDecoder = jwtDecoder;
    }

    // Generate JWT
    public String generateToken(CustomUserDetails userDetails) {

        Instant now = Instant.now();

        List<String> authorities = userDetails.getAuthorities()
                .stream()
                .map(authority -> authority.getAuthority())
                .toList();

        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("offlinepay")
                .issuedAt(now)
                .expiresAt(now.plusMillis(jwtExpiration))
                .subject(userDetails.getUsername())
                .claim("userId", userDetails.getUserId())
                .claim("authorities", authorities)
                .build();

        JwsHeader header = JwsHeader.with(
                SignatureAlgorithm.RS256
        ).build();

        return jwtEncoder.encode(
                JwtEncoderParameters.from(header, claims)
        ).getTokenValue();
    }

    // Validate JWT and decode claims
    public Jwt validateToken(String token) {
        return jwtDecoder.decode(token);
    }
}
