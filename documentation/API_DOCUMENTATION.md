# OfflinePay — API Documentation

All endpoints are served under **`/api/v1`** (default local base URL: `http://localhost:8080/api/v1`).

Unless explicitly marked **Public**, every request requires:
```http
Authorization: Bearer <RS256_JWT>
Content-Type: application/json
```

> **Note on Jackson field casing:** `AccountCreateResponseDTO` serializes its primary key as `"Id"` (capital `I`). `ErrorResponseDTO`, `ExceptionForResourceNotFound`, and `ExceptionforDuplicate` serialize status code as `"Status_code"` (capital `S`). `ValidationExceptionResponseDTO` uses `"statusCode"` and `"FieldErrors"` (capital `F`). Examples below reflect actual Java field declarations.

---

## Error Responses

| Exception / Condition | HTTP Status | Body Format |
| :--- | :--- | :--- |
| Unauthenticated / invalid JWT | `401 Unauthorized` | Empty body (`HttpStatusEntryPoint`) |
| `AccessDeniedException` | `403 Forbidden` | `ErrorResponseDTO` (`timestamp`, `Status_code`, `error`, `message`, `path`) |
| `ResourceNotFoundException` | `404 Not Found` | `ExceptionForResourceNotFound` |
| `DuplicateResourceException` | `409 Conflict` | `ExceptionforDuplicate` |
| `IllegalStateException` | `409 Conflict` | `ErrorResponseDTO` |
| `MethodArgumentNotValidException` | `400 Bad Request` | `ValidationExceptionResponseDTO` (`fieldErrors` map) |
| `IllegalArgumentException` | `400 Bad Request` | Plain text message |
| Rate limit exceeded | `429 Too Many Requests` | `{"message":"Too many requests. Please try again later."}` |
| Unhandled `Exception` | `500 Internal Server Error` | Plain text `<ExceptionClass>: <message>` |

---

## 1. Authentication (`/api/v1/auth`)

### `POST /api/v1/auth/login`
- **Purpose:** Authenticate user and issue an RS256 JWT.
- **Auth:** Public (`permitAll`), rate-limited **5 requests/min per IP**.
- **Request (`LoginRequestDTO`):**
  ```json
  {
    "email": "user@example.com",
    "password": "<password>"
  }
  ```
  Validation: `email` (`@NotBlank`, `@Email`), `password` (`@NotBlank`).
- **Response `200 OK` (`LoginResponseDTO`):**
  ```json
  {
    "accessToken": "<jwt-token>",
    "tokenType": "Bearer",
    "expiresIn": 900000
  }
  ```
- **Errors:** `400` validation failure, `401` invalid credentials / inactive user, `429` rate limit exceeded.

---

## 2. User Management (`/api/v1/users`)

### `POST /api/v1/users`
- **Purpose:** Register a new user with status `ACTIVE` and automatically create one linked main account (`balance: 0.00`, `status: ACTIVE`) inside one `@Transactional` operation.
- **Auth:** Public (`permitAll`).
- **Request (`UserCreateRequest`):**
  ```json
  {
    "fullName": "Aarav Sharma",
    "email": "aarav@example.com",
    "phoneNumber": "9876543210",
    "password": "<8-to-15-chars>"
  }
  ```
  Validation: `fullName` (2–50 chars, `@NotBlank`), `email` (`@NotBlank`, `@Email`), `phoneNumber` (`^[6-9]\d{9}$`), `password` (8–15 chars).
- **Response `201 Created` (`UserCreateResponse`):**
  ```json
  {
    "id": 8,
    "fullName": "Aarav Sharma",
    "email": "aarav@example.com",
    "status": "ACTIVE",
    "phoneNumber": "9876543210",
    "createdAt": "2026-12-29T12:00:00"
  }
  ```
- **Errors:** `400` validation error, `409` duplicate email or phone number.

### `PATCH /api/v1/users/{id}`
- **Purpose:** Update user profile fields (at least one field required).
- **Auth:** Authenticated; `USER` may update **self only**; `ADMIN` may update **any user**.
- **Request (`UserUpdateRequest`):**
  ```json
  {
    "fullName": "Aarav S.",
    "email": "aarav.new@example.com",
    "phoneNumber": "9876543211"
  }
  ```
- **Response `200 OK` (`UserProfileResponse`):** Same fields as `UserCreateResponse`.
- **Errors:** `400` empty payload/validation, `401`, `403` non-owner `USER`, `404` missing user, `409` duplicate email/phone.

### `PATCH /api/v1/users/{Id}/deactivate`
- **Purpose:** Deactivate a user account (`DEACTIVATED`).
- **Auth:** `ADMIN` only; cannot deactivate self.
- **Response `200 OK`:** Plain text string (e.g., `"account deactivated"`).
- **Errors:** `401`, `403` (`USER` or self-deactivation), `404` missing user, `409` already deactivated.

---

## 3. Account Management (`/api/v1/accounts`)

### `POST /api/v1/accounts`
- **Purpose:** Create a main account for a user (1:1 constraint).
- **Auth:** `USER` for own `userId` only; `ADMIN` for any `userId`.
- **Request (`AccountCreateRequestDTO`):**
  ```json
  {
    "userId": 8
  }
  ```
- **Response `201 Created` (`AccountCreateResponseDTO`):**
  ```json
  {
    "Id": 6,
    "accountNumber": "559843041040",
    "balance": 0.00,
    "status": "ACTIVE",
    "createdAt": "2026-12-29T12:00:00",
    "userId": 8
  }
  ```

### `GET /api/v1/accounts/me`
- **Purpose:** Retrieve the authenticated caller's main account.
- **Auth:** Authenticated (`USER` or `ADMIN`).
- **Response `200 OK`:** `AccountCreateResponseDTO`.

### `GET /api/v1/accounts/{id}`
- **Purpose:** Retrieve an account by ID.
- **Auth:** Account owner or `ADMIN`.
- **Response `200 OK`:** `AccountCreateResponseDTO`.
- **Errors:** `401`, `403`, `404`.

### `GET /api/v1/accounts/number/{accountNumber}`
- **Purpose:** Retrieve an account by unique account number.
- **Auth:** Account owner or `ADMIN`.
- **Response `200 OK`:** `AccountCreateResponseDTO`.

### `GET /api/v1/accounts/{accountId}/balance`
- **Purpose:** Retrieve current account balance.
- **Auth:** Account owner or `ADMIN`.
- **Response `200 OK` (`AccountBalanceResponseDTO`):**
  ```json
  {
    "accountId": 6,
    "accountNumber": "559843041040",
    "balance": 1500.00,
    "currency": "INR"
  }
  ```

### `PATCH /api/v1/accounts/{accountId}/block`
- **Purpose:** Transition account status to `BLOCKED`.
- **Auth:** `ADMIN` only; cannot block own account (enforced in `AccountService`).
- **Response `200 OK`:** `AccountCreateResponseDTO`.

### `PATCH /api/v1/accounts/{accountId}/unblock`
- **Purpose:** Restore `BLOCKED` account to `ACTIVE`.
- **Auth:** `ADMIN` only.
- **Response `200 OK`:** `AccountCreateResponseDTO`.

### `PATCH /api/v1/accounts/{accountId}/close`
- **Purpose:** Permanently transition account status to `CLOSED`.
- **Auth:** `ADMIN` only; cannot close own account (enforced in `AccountService`).
- **Response `200 OK`:** `AccountCreateResponseDTO`.

### `POST /api/v1/accounts/fund`
- **Purpose:** Credit funds directly to a main account.
- **Auth:** `ADMIN` only.
- **Request (`FundingRequestDTO`):**
  ```json
  {
    "accountId": 6,
    "amount": 1000.00
  }
  ```
  Validation: `accountId` `@NotNull`, `amount` `@NotNull` `@DecimalMin("0.01")`.
- **Response `200 OK`:** `AccountCreateResponseDTO`.

---

## 4. Online Payments (`/api/v1/payments`)

### `POST /api/v1/payments`
- **Purpose:** Execute an atomic account-to-account online transfer.
- **Auth:** Strictly **sender account owner** (even `ADMIN` cannot send from another user's account; checked before idempotency lookup).
- **Rate Limit:** **10 requests/min per IP**.
- **Required Header:** `Idempotency-Key: <unique-key>`
- **Request (`PaymentRequestDTO`):**
  ```json
  {
    "senderAccountId": 6,
    "receiverAccountNumber": "123456789012",
    "amount": 250.00
  }
  ```
- **Response `201 Created` (`PaymentResponseDTO`):**
  ```json
  {
    "transactionReference": "<ref>",
    "senderAccountId": 6,
    "receiverAccountNumber": "123456789012",
    "amount": 250.00,
    "status": "SUCCESS",
    "createdAt": "2026-12-29T12:05:00"
  }
  ```
- **Errors:** `400`, `401`, `403`, `404`, `409` (insufficient balance / state conflict), `429`.

### `GET /api/v1/payments/{transactionId}`
- **Purpose:** Retrieve a single transaction by database ID.
- **Auth:** Sender, receiver, or `ADMIN`.
- **Response `200 OK`:** `PaymentResponseDTO`.

### `GET /api/v1/payments/reference/{reference}`
- **Purpose:** Retrieve a single transaction by `transactionReference`.
- **Auth:** Sender, receiver, or `ADMIN`.
- **Response `200 OK`:** `PaymentResponseDTO`.

### `GET /api/v1/payments/me`
- **Purpose:** Paginated transaction history for the authenticated user (`size=20`, `sort=createdAt DESC`).
- **Auth:** Authenticated.
- **Response `200 OK`:** `Page<TransactionHistoryResponseDTO>`:
  ```json
  {
    "content": [
      {
        "transactionId": 10,
        "transactionReference": "OFF-<uuid>",
        "paymentId": "<packet-payment-id>",
        "idempotencyKey": "<packet-payment-id>",
        "senderAccountId": 6,
        "senderAccountNumber": "559843041040",
        "receiverAccountId": 3,
        "receiverAccountNumber": "123456789012",
        "amount": 200.00,
        "status": "SUCCESS",
        "createdAt": "2026-12-29T12:10:00",
        "completedAt": "2026-12-29T12:10:00"
      }
    ],
    "totalElements": 1,
    "totalPages": 1,
    "number": 0,
    "size": 20
  }
  ```

### `GET /api/v1/payments/account/{accountId}`
- **Purpose:** Paginated transaction history for a specific account (`size=10`, `sort=createdAt DESC`).
- **Auth:** Account owner or `ADMIN`.
- **Response `200 OK`:** `Page<TransactionHistoryResponseDTO>`.

---

## 5. Offline Wallet (`/api/v1/offline-wallet`)

### `POST /api/v1/offline-wallet`
- **Purpose:** Create the caller's offline wallet (1:1 with main account).
- **Auth:** Authenticated.
- **Response `201 Created` (`OfflineWalletResponseDTO`):**
  ```json
  {
    "walletId": 3,
    "balance": 0.00,
    "reservedBalance": 0.00,
    "availableBalance": 0.00,
    "status": "ACTIVE",
    "createdAt": "2026-12-29T12:00:00"
  }
  ```

### `GET /api/v1/offline-wallet`
- **Purpose:** Fetch the caller's offline wallet state.
- **Auth:** Authenticated.
- **Response `200 OK`:** `OfflineWalletResponseDTO`.

### `POST /api/v1/offline-wallet/load`
- **Purpose:** Move funds from main account to offline wallet.
- **Auth:** Authenticated.
- **Required Header:** `Idempotency-Key: <unique-key>`
- **Request (`LoadOfflineWalletRequestDTO`):**
  ```json
  {
    "amount": 1000.00
  }
  ```
  Validation: `@NotNull`, `@DecimalMin("0.01")`, `@Digits(integer=17, fraction=2)`.
- **Response `201 Created` (`OfflineWalletTransactionResponseDTO`):** `id`, `reference`, `transactionType` (`LOAD`), `amount`, `status`, `createdAt`.

### `POST /api/v1/offline-wallet/withdraw`
- **Purpose:** Move unreserved (`availableBalance`) funds from offline wallet back to main account.
- **Auth:** Authenticated.
- **Required Header:** `Idempotency-Key: <unique-key>`
- **Request:** `LoadOfflineWalletRequestDTO`.
- **Response `201 Created`:** `OfflineWalletTransactionResponseDTO` (`WITHDRAW`).

### `GET /api/v1/offline-wallet/transactions`
- **Purpose:** List offline wallet load/withdraw transactions for the caller.
- **Auth:** Authenticated.
- **Response `200 OK`:** `List<OfflineWalletTransactionResponseDTO>`.

### `GET /api/v1/offline-wallet/limits`
- **Purpose:** Read current wallet balance and configured limits.
- **Auth:** Authenticated.
- **Response `200 OK` (`OfflineWalletLimitResponseDTO`):**
  ```json
  {
    "currentBalance": 1000.00,
    "maxBalance": 5000.00,
    "maxTransactionAmount": 1000.00
  }
  ```

### `PUT /api/v1/offline-wallet/limits`
- **Purpose:** Update wallet `maxBalance` and `maxTransactionAmount` (bounded by server role caps).
- **Auth:** Authenticated.
- **Request (`OfflineWalletLimitRequestDTO`):**
  ```json
  {
    "maxBalance": 3000.00,
    "maxTransactionAmount": 500.00
  }
  ```
- **Response `200 OK`:** `OfflineWalletLimitResponseDTO`.

---

## 6. Device Management (`/api/v1/devices`)

### `POST /api/v1/devices/register`
- **Purpose:** Register an ECDSA P-256 public JWK for the caller.
- **Auth:** Authenticated.
- **Request (`DeviceRegistrationRequestDTO`):**
  ```json
  {
    "deviceName": "Chrome Browser",
    "publicKey": "{\"kty\":\"EC\",\"crv\":\"P-256\",\"x\":\"...\",\"y\":\"...\"}"
  }
  ```
  Validation: `deviceName` (`@NotBlank`, max 100), `publicKey` (`@NotBlank`, max 2048; private parameter `d` rejected by `PublicKeyValidator`).
- **Response `201 Created` (`DeviceRegistrationResponseDTO`):**
  ```json
  {
    "deviceIdentifier": "<device-id>",
    "deviceName": "Chrome Browser",
    "status": "ACTIVE",
    "registeredAt": "2026-12-29T12:00:00"
  }
  ```

### `GET /api/v1/devices`
- **Purpose:** List all devices owned by the caller.
- **Auth:** Authenticated.
- **Response `200 OK`:** `List<DeviceRegistrationResponseDTO>`.

### `GET /api/v1/devices/{deviceIdentifier}`
- **Purpose:** Fetch a single device owned by the caller.
- **Auth:** Device owner.
- **Response `200 OK`:** `DeviceRegistrationResponseDTO`.

### `DELETE /api/v1/devices/{deviceIdentifier}`
- **Purpose:** Revoke caller's device, revoke/expire its active authorizations, and release unused reserved funds.
- **Auth:** Device owner.
- **Response `200 OK`:** `DeviceRegistrationResponseDTO` (`status: REVOKED`).

### `GET /api/v1/devices/{deviceIdentifier}/public-key`
- **Purpose:** Retrieve an **ACTIVE** device's public JWK so receivers can cache it for offline signature verification.
- **Auth:** Any authenticated `USER` or `ADMIN`.
- **Response `200 OK` (`DevicePublicKeyResponseDTO`):**
  ```json
  {
    "deviceIdentifier": "<device-id>",
    "publicKey": "{\"kty\":\"EC\",\"crv\":\"P-256\",\"x\":\"...\",\"y\":\"...\"}",
    "status": "ACTIVE"
  }
  ```

---

## 7. Offline Authorizations (`/api/v1/offline-authorizations`)

### `POST /api/v1/offline-authorizations`
- **Purpose:** Reserve wallet funds for a specific active device until a future UTC expiry timestamp.
- **Auth:** Authenticated (wallet & device owner).
- **Request (`OfflineAuthorizationRequestDTO`):**
  ```json
  {
    "amount": 500.00,
    "expiresAt": "2026-12-30T12:00:00",
    "deviceIdentifier": "<device-id>"
  }
  ```
- **Response `201 Created` (`OfflineAuthorizationResponseDTO`):**
  ```json
  {
    "authorizationId": "<uuid>",
    "deviceIdentifier": "<device-id>",
    "authorizedAmount": 500.00,
    "remainingAmount": 500.00,
    "status": "ACTIVE",
    "createdAt": "2026-12-29T12:00:00",
    "expiresAt": "2026-12-30T12:00:00"
  }
  ```

### `GET /api/v1/offline-authorizations`
- **Purpose:** List offline authorizations belonging to the caller.
- **Auth:** Authenticated.
- **Response `200 OK`:** `List<OfflineAuthorizationResponseDTO>`.

### `DELETE /api/v1/offline-authorizations/{authorizationId}`
- **Purpose:** Revoke an active authorization and release its remaining unused reserved balance.
- **Auth:** Owner (or `ADMIN` via `/api/v1/admin/authorizations/{id}`).
- **Response `200 OK`:** `OfflineAuthorizationResponseDTO`.

---

## 8. Offline Payment Verification & Synchronization (`/api/v1/offline-payments/*`)

### `POST /api/v1/offline-payments/verify-signature`
- **Purpose:** Stateless ECDSA P-256 P1363 signature verification utility endpoint.
- **Auth:** Authenticated.
- **Request (`SignatureVerificationRequestDTO`):**
  ```json
  {
    "publicKey": "{\"kty\":\"EC\",\"crv\":\"P-256\",\"x\":\"...\",\"y\":\"...\"}",
    "signingPayload": "{\"packetVersion\":1,...}",
    "signature": "<88-char-base64-p1363-signature>"
  }
  ```
- **Response `200 OK` (`SignatureVerificationResponseDTO`):** `{"valid": true, "message": "Signature verified successfully."}`.

### `POST /api/v1/offline-payments/verify`
- **Purpose:** Read-only full packet verification (structure, receiver account, authorization, device, expiry, remaining amount, ECDSA signature).
- **Auth:** Authenticated.
- **Request (`OfflinePaymentPacketDTO`):**
  ```json
  {
    "packetVersion": 1,
    "paymentId": "<uuid>",
    "senderDeviceIdentifier": "<device-id>",
    "authorizationId": "<auth-uuid>",
    "receiverAccountNumber": "123456789012",
    "amount": "200.00",
    "currency": "INR",
    "createdAt": 1735470000000,
    "expiresAt": 1735473600000,
    "signature": "<88-char-base64-p1363-signature>"
  }
  ```
- **Response `200 OK` (`OfflinePaymentVerificationResponseDTO`):**
  ```json
  {
    "verified": true,
    "paymentId": "<uuid>",
    "message": "Offline payment packet verified successfully."
  }
  ```

### `POST /api/v1/offline-payments/sync`
- **Purpose:** Settle a signed offline payment packet atomically and idempotently.
- **Auth:** Strictly **authenticated receiver account owner**.
- **Request (`OfflinePaymentSyncRequestDTO`):**
  ```json
  {
    "packet": {
      "packetVersion": 1,
      "paymentId": "<uuid>",
      "senderDeviceIdentifier": "<device-id>",
      "authorizationId": "<auth-uuid>",
      "receiverAccountNumber": "123456789012",
      "amount": "200.00",
      "currency": "INR",
      "createdAt": 1735470000000,
      "expiresAt": 1735473600000,
      "signature": "<88-char-base64-p1363-signature>"
    }
  }
  ```
- **Response `200 OK` (`OfflinePaymentSyncResponseDTO`):**
  ```json
  {
    "paymentId": "<uuid>",
    "transactionReference": "OFF-<uuid>",
    "status": "SUCCESS",
    "message": "Offline payment settled successfully."
  }
  ```
  (Idempotent retry returns `"Payment was already synchronized."` with `status: SUCCESS`.)
- **Errors:** `400` invalid packet/signature/amount, `401`, `404` missing entity, `409` ownership/status/expiry/fingerprint conflict or insufficient funds.

---

## 9. Admin Management (`/api/v1/admin`)

**All 15 endpoints require `ROLE_ADMIN`.** `USER` receives `403`; unauthenticated receives `401`. Pagination parameters: `page` (default `0`, min `0`) and `size` (default `20`, range `1–100`).

| Method | Endpoint | Audit Action | Response DTO |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/overview` | — | `AdminOverviewResponseDTO` (12 KPIs) |
| `GET` | `/admin/users?page=0&size=20` | — | `Page<AdminUserSummaryDTO>` (no `passwordHash`) |
| `GET` | `/admin/users/{userId}` | — | `UserProfileResponse` |
| `PATCH` | `/admin/users/{userId}` | `USER_UPDATE` | `UserProfileResponse` (`UserUpdateRequest` body) |
| `PATCH` | `/admin/users/{userId}/deactivate` | `USER_DEACTIVATE` | Plain-text `String` (no self-deactivate) |
| `GET` | `/admin/accounts/{accountId}` | — | `AccountCreateResponseDTO` |
| `PATCH` | `/admin/accounts/{accountId}/block` | `ACCOUNT_BLOCK` | `AccountCreateResponseDTO` (no self-block) |
| `PATCH` | `/admin/accounts/{accountId}/unblock` | `ACCOUNT_UNBLOCK` | `AccountCreateResponseDTO` |
| `PATCH` | `/admin/accounts/{accountId}/close` | `ACCOUNT_CLOSE` | `AccountCreateResponseDTO` (no self-close) |
| `POST` | `/admin/accounts/fund` | `ACCOUNT_FUND` | `AccountCreateResponseDTO` (`FundingRequestDTO` body) |
| `GET` | `/admin/transactions?page=0&size=20` | — | `Page<AdminTransactionSummaryDTO>` |
| `GET` | `/admin/devices?page=0&size=20` | — | `Page<AdminDeviceSummaryDTO>` (no `publicKey`) |
| `DELETE` | `/admin/devices/{deviceIdentifier}` | `DEVICE_REVOKE` | `DeviceRegistrationResponseDTO` (owner-locked) |
| `GET` | `/admin/authorizations?page=0&size=20` | — | `Page<AdminAuthorizationSummaryDTO>` |
| `DELETE` | `/admin/authorizations/{authorizationId}` | `AUTHORIZATION_REVOKE` | `OfflineAuthorizationResponseDTO` |

### Key Admin Response Schemas

- **`AdminOverviewResponseDTO`:** `totalUsers`, `activeUsers`, `activeAccounts`, `blockedAccounts`, `totalWalletFloat`, `totalReservedFloat`, `activeDevices`, `revokedDevices`, `activeAuthorizations`, `pendingPayments`, `successPayments`, `failedPayments`.
- **`AdminUserSummaryDTO`:** `id`, `fullName`, `email`, `phoneNumber`, `role`, `status`, `createdAt`, `accountId`, `accountNumber`, `accountStatus`, `accountBalance`, `walletBalance`, `reservedBalance`.
- **`AdminTransactionSummaryDTO`:** `transactionId`, `transactionReference`, `senderAccountId`, `senderAccountNumber`, `receiverAccountId`, `receiverAccountNumber`, `amount`, `status`, `createdAt`, `completedAt`.
- **`AdminDeviceSummaryDTO`:** `deviceIdentifier`, `deviceName`, `ownerId`, `ownerEmail`, `status`, `registeredAt`.
- **`AdminAuthorizationSummaryDTO`:** `authorizationId`, `deviceIdentifier`, `ownerId`, `ownerEmail`, `authorizedAmount`, `remainingAmount`, `status`, `createdAt`, `expiresAt`.
