# OfflinePay — Security Documentation

> **Important:** OfflinePay is a prototype demonstrating web and backend security controls. It has **not** undergone formal penetration testing, PCI-DSS assessment, or regulatory review.

For authentication sequence visualization, see [authentication-flow.mmd](./diagrams/authentication-flow.mmd).

---

## 1. Spring Security Configuration (`SecurityConfig.java`)

- **Stateless API:** `SessionCreationPolicy.STATELESS`. CSRF, form login, HTTP Basic, and server-side logout are disabled because authentication uses Bearer JWTs (not browser cookies).
- **Filter Order:** `InMemoryRateLimitFilter` executes **before** `BearerTokenAuthenticationFilter`.
- **Entry Point:** Unauthenticated requests receive HTTP `401 Unauthorized` (`HttpStatusEntryPoint`) with no redirect.
- **Route Rules:**
  - `POST /api/v1/users` → `permitAll()`
  - `POST /api/v1/auth/login` → `permitAll()`
  - `OPTIONS /**` → `permitAll()`
  - `/api/v1/admin/**` → `hasRole("ADMIN")`
  - Any other path → `hasAnyRole("USER", "ADMIN")`
- **CORS:** Explicitly allows `http://localhost:5173` and `http://localhost:4173`; methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`; headers `Authorization, Content-Type, Idempotency-Key`; `allowCredentials = false`.

---

## 2. Password Hashing & User Status Enforcement

- Passwords are hashed using **`BCryptPasswordEncoder`**.
- `DaoAuthenticationProvider` backed by `CustomUserDetailsService` authenticates credentials against MySQL.
- `UserService.createUser` assigns `UserStatus.ACTIVE` and `UserRole.USER` upon registration (no public endpoint accepts role selection).
- Deactivated users cannot log in or pass active-caller checks in service methods.

---

## 3. RS256 JWT Generation & Validation

- **Key Management (`JwtKeyConfig.java`):** Loads an external RSA key pair from Base64-encoded DER files (PKCS#8 private key, X.509 public key) outside the repository:
  - `app.jwt.private-key-path=${user.home}/.offlinepay/keys/private_key.b64`
  - `app.jwt.public-key-path=${user.home}/.offlinepay/keys/public_key.b64`
- **Token Issuance (`JwtService.java`):** Signs with **`SignatureAlgorithm.RS256`**, `keyID = "offlinepay-rsa-key"`. Claims:
  - `iss`: `"offlinepay"`
  - `sub`: user email
  - `userId`: database user ID
  - `authorities`: list of authorities (e.g., `["ROLE_USER"]` or `["ROLE_ADMIN"]`)
  - `iat` / `exp`: configurable via `app.jwt.expiration` (default `900000` ms = 15 minutes)
- **Token Validation:** `NimbusJwtDecoder.withPublicKey(publicKey)` verifies signature and expiration. `JwtAuthenticationConverter` reads claim `"authorities"` with prefix `""`, preserving exact `ROLE_*` authorities.
- **Frontend Role Parsing (`AuthContext.jsx`):** Reads `claims?.authorities ?? claims?.roles ?? claims?.role ?? response.roles ?? response.role ?? 'USER'` for UI display only. All actual authorization is enforced by Spring Security and service-layer DB checks.

---

## 4. Ownership Validation & Admin Self-Lockout Protection

To prevent stale JWT role claims and IDOR (Insecure Direct Object Reference) attacks, services load the caller from MySQL and verify `ACTIVE` status, current role, and ownership:

| Operation | Access Rule |
| :--- | :--- |
| `UserService.updateUser` | Owner or `ADMIN`. |
| `UserService.deactivateUser` | `ADMIN` only; cannot deactivate self. |
| `AccountService.createAccount(dto, email)` | Own `userId` or `ADMIN`. (Internal overload retained for registration.) |
| `AccountService` read / balance | Owner or `ADMIN`. |
| `AccountService.blockAccount` / `closeAccount` | `ADMIN` only; **self-block and self-close rejected** inside the service layer. |
| `AccountService.unblockAccount` / `fundAccount` | `ADMIN` only. |
| `PaymentService.initiatePayment` | Strictly **sender account owner** (even `ADMIN` rejected on another user's account), verified **before** idempotency lookup. |
| `PaymentService.getPaymentById` / `ByReference` | Sender, receiver, or `ADMIN`. |
| `PaymentService.getAccountTransactionHistory` | Account owner or `ADMIN`. |
| `DeviceService` read / revoke | Device owner (or `ADMIN` via `revokeDeviceAsAdmin`). |
| `OfflineAuthorizationService.revokeAuthorization` | Owner (or `ADMIN` via admin route). |
| `OfflinePaymentSyncService.synchronizePayment` | Strictly authenticated **receiver account owner**. |

Service authorization failures throw Spring Security's `AccessDeniedException`, mapped by `GlobalExceptionHandler` to HTTP `403 Forbidden` JSON (`ErrorResponseDTO`).

---

## 5. Rate Limiting & Security Auditing

### Rate Limiting (`InMemoryRateLimitFilter.java`)
- Uses a `ConcurrentHashMap` keyed by `<requestURI>:<remoteAddr>` with a 60-second fixed window:
  - `POST /api/v1/auth/login`: **5 requests/minute**.
  - `POST /api/v1/payments`: **10 requests/minute**.
- Exceeding the limit logs `RATE_LIMIT_EXCEEDED` and returns HTTP `429`.

### Audit Logging (`SecurityAuditService.java`)
Writes structured SLF4J log events without passwords, JWTs, or private keys:
- `LOGIN_SUCCESS | email=...`
- `ADMIN_LOGIN_SUCCESS | timestamp=<UTC> | admin=...`
- `LOGIN_FAILURE | email=...`
- `RATE_LIMIT_EXCEEDED | ip=... | endpoint=...`
- `ADMIN_ACTION | timestamp=<UTC> | admin=... | action=<ACTION> | targetType=<TYPE> | targetId=<ID>`

`AdminService` records `ADMIN_ACTION` events (`USER_UPDATE`, `USER_DEACTIVATE`, `ACCOUNT_BLOCK`, `ACCOUNT_UNBLOCK`, `ACCOUNT_CLOSE`, `ACCOUNT_FUND`, `AUTHORIZATION_REVOKE`, `DEVICE_REVOKE`) **only after** the delegated `@Transactional` service method returns successfully.

---

## 6. Device Cryptography & Packet Integrity

- **Key Pair Model:** ECDSA **P-256** (`secp256r1`) generated inside the browser via Web Crypto API. The private `CryptoKey` has `extractable: false` and resides in IndexedDB (`device-key:<lowercase-email>`). Only the public JWK (`kty`, `crv`, `x`, `y`) leaves the browser.
- **Public Key Validation (`PublicKeyValidator.java` & `deviceCrypto.js`):** Enforces `kty == "EC"`, `crv == "P-256"`, 32-byte `x` and `y` coordinates on `secp256r1`, and explicitly rejects any JWK containing private key parameter `d`.
- **Signature Verification (`DeviceSignatureVerifier.java`):** Enforces 88-char Base64 / 64-byte raw IEEE P1363 signature length and verifies using `SHA256withECDSAinP1363Format` over UTF-8 bytes of the exact deterministic payload (`PaymentSigningPayload.create`).
- **Cached Public Key Pinning (Receiver IndexedDB):** `saveSenderPublicKey` in `offlineDb.js` rejects caching inactive/revoked keys and raises `PUBLIC_KEY_CONFLICT` if a device identifier is already cached with a different public key.

---

## 7. Idempotency, Replay Protection, Expiry & Revocation

- **Online Transfers:** Unique `idempotency_key` on `payment_transactions`; ownership is verified before lookup.
- **Offline Wallet Loads/Withdrawals:** Composite unique constraint `uk_wallet_idempotency` on `(offline_wallet_id, idempotency_key)`.
- **Offline Payment Replay & Tamper Protection:**
  - `packet.paymentId` is stored as `idempotency_key` (unique).
  - `PaymentPacketFingerprint.calculate(packet)` computes a **SHA-256 hex digest** of `signingPayload + "\n" + signature`, stored in unique `packet_fingerprint` (length 64).
  - Re-submitting an identical packet returns the existing settled result safely (`SUCCESS`). Reusing the same `paymentId` with modified fields or signature throws `IllegalStateException` (`409 Conflict`).
  - A **second locking idempotency check** executes after wallet/device/authorization locks to eliminate MySQL `REPEATABLE READ` snapshot race conditions.
- **Authorization Expiry:** `OfflineAuthorization` timestamps use UTC (`ZoneOffset.UTC`). `OfflineAuthorizationScheduler` runs every 60 seconds (`@Scheduled(fixedDelay = 60000)`) to expire overdue authorizations and release unused reserved funds. Sync also checks expiry in real time.
- **Device Revocation:** Both user-initiated (`revokeDevice`) and admin-initiated (`revokeDeviceAsAdmin`) revocation lock owner resources in canonical order (`Owner Account → Owner OfflineWallet → Device → OfflineAuthorization`), transition active authorizations, and release unused reserved balance atomically. Previously revoked public keys cannot be re-registered.

---

## 8. Sensitive Data Protection

- `passwordHash` is never included in any user or admin response DTO.
- `publicKey` is excluded from `AdminDeviceSummaryDTO` and only exposed via the dedicated active-key lookup endpoint `GET /api/v1/devices/{deviceIdentifier}/public-key`.
- `offlineDb.js` strips accidental `password`, `accessToken`, `token`, and `privateKey` fields before persisting payment records.
- Demo Mode tokens (`demo-token-*`) are never sent as `Bearer` headers by `axiosClient.js`.

---

## 9. Known Security Limitations

1. **Compromised Client Device Double-Spending:** Browser-based keys cannot prevent a malicious user who controls their own browser/OS from signing conflicting offline packets exceeding their reserved balance while offline.
2. **JWT in Web Storage:** Storing `accessToken` in `localStorage` / `sessionStorage` exposes tokens to XSS scripts if any injection vulnerability existed (no `HttpOnly` cookie session flow yet).
3. **No Token Revocation List:** Issued JWTs remain valid until expiry (15 minutes), though deactivated users fail DB-backed active-caller checks in services that load the user record.
4. **In-Memory Rate Limiter:** Does not share state across multiple backend instances and reads `request.getRemoteAddr()` directly.
5. **Ephemeral SLF4J Audit Logs:** Audit entries are not stored in a tamper-evident database table or SIEM.
6. **Development Logging Defaults:** `application.properties` has `spring.jpa.show-sql=true` and `TRACE` logging on `RequestMappingHandlerMapping`, and `DeviceSignatureVerifier.java` prints signature diagnostic lines to `System.out`.
7. **Offline Revocation Delay:** Receivers operating strictly offline cannot know if a sender device or authorization was revoked until reconnecting.
