# OfflinePay — Limitations and Future Scope

This document transparently captures the technical, security, and operational limitations of the OfflinePay prototype alongside realistic future improvements.

---

## 1. Current Limitations

### 1.1 Browser-Based Double-Spending Risk
Offline double-spending **cannot be completely prevented** on a compromised browser or device without hardware-level tamper resistance (such as a Secure Element, Trusted Execution Environment, or smart card). A sender controlling their local device can sign multiple conflicting offline payment packets exceeding their reserved balance while offline.
- Offline recipients cannot query the central server to detect the conflict in real time.
- The backend **does** catch and reject conflicting or over-spent packets during synchronization (via pessimistic locking, `remainingAmount`, `reservedBalance`, and SHA-256 `packet_fingerprint`), protecting the ledger overall — but leaving later receivers unpaid until reconciliation.

### 1.2 Compromised-Device Risks
- If an attacker gains full OS/browser access or injects malicious JS (XSS), they can misuse the non-extractable Web Crypto `CryptoKey` to sign unauthorized packets while online/offline, or steal JWTs stored in `localStorage` / `sessionStorage`.
- Receivers rely on a pre-cached public key in IndexedDB; tampering with browser storage could affect local verification (though backend settlement always re-verifies against MySQL).

### 1.3 Offline Device & Authorization Revocation Delay
- When a sender's device or authorization is revoked on the backend, an offline receiver cannot learn about the revocation until attempting synchronization.
- Local verification only knows the cached key status from when it was last fetched online.

### 1.4 Browser Storage Volatility & Single-Device Scope
- Non-extractable private keys and unsynced `pendingPayments` reside in browser IndexedDB (`OfflinePayDB` v4). Clearing site data, switching browsers/profiles, or losing the device permanently loses keys and unsynced local packets.
- OfflinePay requires the receiver's browser to have pre-cached the sender's active public key before going offline.

### 1.5 Delayed Synchronization & Conflict Handling
- Synchronization is strictly **manual** and receiver-initiated (`syncService.js`). There is no background push sync queue or automatic dispute-resolution workflow for packets rejected due to expiry, revocation, or exhausted authorizations.
- Outgoing `SENT` packets are reconciled only when the sender refreshes online transactions (`GET /api/v1/payments/me`).

### 1.6 Clock Skew & Single Currency
- Expiry checks rely on client epoch timestamps (`createdAt`/`expiresAt`) and server UTC time. Significant client clock drift can cause false rejections.
- `OfflinePaymentVerificationService` accepts `"INR"` only.

### 1.7 Prototype vs. Production Banking / UPI Systems
OfflinePay is an **educational simulation**, not a production payment platform. It intentionally lacks:
- Real banking rails, NPCI/UPI integration, or actual money movement.
- KYC/AML compliance, chargebacks, dispute resolution, fraud scoring, and regulatory certification.
- High-availability multi-node deployment, TLS termination, secret managers, and disaster recovery.
- Persistent tamper-evident audit database (currently SLF4J logs only).
- Distributed rate limiting (currently single-node `InMemoryRateLimitFilter`).
- Production hardening of config defaults (`spring.jpa.show-sql=true`, `TRACE` request mapping logs, and `System.out.println` diagnostics in `DeviceSignatureVerifier.java`).
- Database migration tooling (currently Hibernate `ddl-auto=update`).

### 1.8 Repository & Codebase Debt (Documented, Not Modified in Docs Phase)
- Package name typo (`com.OfflinPay`) and mixed DTO field capitalization (`Id`, `Status_code`, `FieldErrors`).
- Duplicate `spring-boot-starter-validation` entry in `pom.xml`.
- Legacy unused flat frontend files (`src/pages/*.jsx`, `src/services/*.js`, etc.), unused `qrcode.react` dependency, and `com/OfflinPay.zip` archive.
- Single large Vite JS bundle (>900 kB minified warning).
- Mixed timezone defaults (`OfflineAuthorization` uses UTC; other entities use JVM default `LocalDateTime.now()`).

---

## 2. Future Scope & Improvements

| Priority | Improvement | Benefit |
| :--- | :--- | :--- |
| **High** | Hardware-backed key storage (WebAuthn / Android Keystore / Secure Enclave / TEE) | Protects private keys and enables monotonic offline counters to mitigate double-spending. |
| **High** | Persistent, tamper-evident database audit log table | Survives restarts and supports admin compliance review. |
| **High** | `HttpOnly` Secure cookie sessions + refresh tokens / token revocation | Reduces XSS exposure compared to Web Storage JWTs. |
| **High** | Production config hardening & structured logging | Disable `TRACE` mapping logs, `show-sql`, and stdout signature dumps; enforce HTTPS. |
| **Medium** | Distributed rate limiting (e.g., Redis) + proxy-aware IP extraction | Supports horizontally scaled backend deployments. |
| **Medium** | Flyway or Liquibase database migrations & standardized UTC timestamps | Reproducible schema evolution and consistent cross-timezone behavior. |
| **Medium** | Automated MySQL Testcontainers integration suite + frontend Vitest/Playwright tests | Validates real DB locking/rollback and browser workflows automatically. |
| **Medium** | Offline public-key certificate chain / signed authorization tokens | Lets offline receivers verify authorization limits and expiry without pre-fetching every device key individually. |
| **Low** | Dispute / reconciliation UI for expired or conflicted offline packets | Gives receivers structured visibility when settlements fail after offline acceptance. |
| **Low** | Code-splitting in Vite & legacy file cleanup | Smaller bundle size and cleaner repository maintainability. |
