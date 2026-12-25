package com.OfflinPay.Service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class SecurityAuditService {

    private static final Logger logger =
            LoggerFactory.getLogger(SecurityAuditService.class);

    public void loginSuccess(String email) {
        logger.info("LOGIN_SUCCESS | email={}", email);
    }

    public void loginFailure(String email) {
        logger.warn("LOGIN_FAILURE | email={}", email);
    }

    public void rateLimitExceeded(String ip, String endpoint) {
        logger.warn(
                "RATE_LIMIT_EXCEEDED | ip={} | endpoint={}",
                ip,
                endpoint
        );
    }
}