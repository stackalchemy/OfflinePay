
package com.OfflinPay.Security;

import com.OfflinPay.Service.SecurityAuditService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

public class InMemoryRateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MILLIS = 60_000;
    private final SecurityAuditService securityAuditService;

    public InMemoryRateLimitFilter(SecurityAuditService securityAuditService) {
        this.securityAuditService = securityAuditService;
    }

    private final ConcurrentMap<String, RateLimitWindow> requestCounts =
            new ConcurrentHashMap<>();

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String path = request.getRequestURI();
        String method = request.getMethod();

        int limit;

        if (path.equals("/api/v1/auth/login") && method.equals("POST")) {
            limit = 5;
        } else if (path.equals("/api/v1/payments") && method.equals("POST")) {
            limit = 10;
        } else {
            filterChain.doFilter(request, response);
            return;
        }

        String clientIp = request.getRemoteAddr();
        String key = path + ":" + clientIp;

        RateLimitWindow window =
                requestCounts.computeIfAbsent(key, k -> new RateLimitWindow());


        if (!window.allowRequest(limit)) {
            securityAuditService.rateLimitExceeded(clientIp, path);
            response.setStatus(429);
            response.setContentType("application/json");
            response.getWriter().write(
                    "{\"message\":\"Too many requests. Please try again later.\"}"
            );
            return;
        }

        filterChain.doFilter(request, response);
    }

    private static class RateLimitWindow {

        private long windowStart = System.currentTimeMillis();
        private int requestCount = 0;

        public synchronized boolean allowRequest(int limit) {

            long currentTime = System.currentTimeMillis();

            if (currentTime - windowStart >= WINDOW_MILLIS) {
                windowStart = currentTime;
                requestCount = 0;
            }

            if (requestCount >= limit) {
                return false;
            }

            requestCount++;
            return true;
        }
    }
}
