
package com.OfflinPay.DTO.response;

public class LoginResponseDTO {

    private String accessToken;
    private String tokenType = "Bearer";
    private Long expiresIn;

    public LoginResponseDTO(
            String accessToken,
            Long expiresIn) {
        this.accessToken = accessToken;
        this.expiresIn = expiresIn;
    }

    public String getAccessToken() {
        return accessToken;
    }

    public String getTokenType() {
        return tokenType;
    }

    public Long getExpiresIn() {
        return expiresIn;
    }
}
