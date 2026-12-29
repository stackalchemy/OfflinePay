# OfflinePay — Backend API Integration Matrix

Base URL configured via environment variable:

```env
VITE_API_BASE_URL=http://localhost:8080/api/v1
```

All authenticated endpoints send `Authorization: Bearer <accessToken>`. HTTP `401` responses trigger automatic session expiry handling in `src/api/axiosClient.js`.

> **Important:** Endpoints marked **Pending Backend Confirmation** are intentionally stubbed to reject with HTTP `501` rather than calling guessed URLs. Confirm the exact paths and DTOs in your Spring Boot controllers before enabling live requests.

## 1. Authentication & Users

| Operation | Method & Path | Request Body | Expected Response | Auth Required | Integration Status |
| --- | --- | --- | --- | --- | --- |
| User Registration | `POST /users` | `{ fullName (2-50), email, phoneNumber (^[6-9]\d{9}$), password (8-15) }` | `{ id, fullName, email, phoneNumber, status, createdAt }` | No (`permitAll`) | **Confirmed** (`src/api/authApi.js`) |
| User Login | `POST /auth/login` | `{ email, password }` | `{ accessToken, ... }` (JWT) | No (`permitAll`) | **Confirmed** (`src/api/authApi.js`) |
| Get Current User Profile / Role | TBD (e.g. `GET /auth/me`) | — | `{ id, fullName, email, accountNumber, role, status }` | Yes (JWT) | **Pending Backend Confirmation** |
| Refresh Access Token | TBD | `{ refreshToken }` | `{ accessToken }` | Optional | **Pending Backend Confirmation** |
| Logout / Token Revocation | TBD | — | `204 No Content` | Yes (JWT) | **Pending Backend Confirmation** |

## 2. Device Management

| Operation | Method & Path | Request Body | Expected Response | Auth Required | Integration Status |
| --- | --- | --- | --- | --- | --- |
| Register Browser Device | `POST /devices/register` | `{ deviceName, publicKey }` (`publicKey` = JSON stringified EC P-256 JWK, **never** includes `d`) | `{ deviceIdentifier, deviceName, status, ... }` | Yes (JWT) | **Confirmed** (`src/api/deviceApi.js`) |
| List My Registered Devices | `GET /devices` | — | `Array<{ deviceIdentifier, deviceName, status, ... }>` | Yes (JWT) | **Confirmed** (`src/api/deviceApi.js`) |
| Revoke Device | `DELETE /devices/{deviceIdentifier}` | — | `200`/`204` | Yes (JWT) | **Confirmed** (`src/api/deviceApi.js`) |
| Fetch Sender Public Key | `GET /devices/{deviceIdentifier}/public-key` | — | `{ deviceIdentifier, publicKey, status }` | Yes (JWT) | **Confirmed** (`src/api/deviceApi.js`) |

## 3. Account & Offline Wallet

| Operation | Method & Path | Request Body | Expected Response | Auth Required | Integration Status |
| --- | --- | --- | --- | --- | --- |
| Account Summary | TBD | — | `{ accountNumber, mainAccountBalance, status }` | Yes (JWT) | **Pending Backend Confirmation** (`src/api/accountApi.js`) |
| Offline Wallet Summary | TBD | — | `{ walletBalance, reservedBalance, availableBalance, maxWalletBalance, maxTransactionLimit, status }` | Yes (JWT) | **Pending Backend Confirmation** (`src/api/walletApi.js`) |
| Load Offline Wallet | TBD (`Idempotency-Key` header recommended) | `{ amount }` | Updated wallet + ledger entry | Yes (JWT) | **Pending Backend Confirmation** (`src/api/walletApi.js`) |
| Withdraw from Offline Wallet | TBD (`Idempotency-Key` header recommended) | `{ amount }` | Updated wallet + ledger entry | Yes (JWT) | **Pending Backend Confirmation** (`src/api/walletApi.js`) |
| Wallet Transaction Ledger | TBD | — | Array of load/withdraw/settlement entries | Yes (JWT) | **Pending Backend Confirmation** (`src/api/walletApi.js`) |

## 4. Offline Authorization

| Operation | Method & Path | Request Body | Expected Response | Auth Required | Integration Status |
| --- | --- | --- | --- | --- | --- |
| List Authorizations | TBD | — | `Array<{ authorizationId, deviceIdentifier, authorizedAmount, remainingAmount, expiresAt, status }>` | Yes (JWT) | **Pending Backend Confirmation** (`src/api/authorizationApi.js`) |
| Create Authorization | TBD (`Idempotency-Key` header recommended) | `{ deviceIdentifier, authorizedAmount, expiresAt }` | Created authorization object | Yes (JWT) | **Pending Backend Confirmation** (`src/api/authorizationApi.js`) |
| Revoke Authorization | TBD | — | Updated authorization (`REVOKED`) | Yes (JWT) | **Pending Backend Confirmation** (`src/api/authorizationApi.js`) |

## 5. Offline Payment Settlement & History

| Operation | Method & Path | Request Body | Expected Response | Auth Required | Integration Status |
| --- | --- | --- | --- | --- | --- |
| Submit / Sync Signed Packet | TBD (`Idempotency-Key` header recommended) | Full signed packet (see section 7) | Settlement confirmation (`SETTLED` / `REJECTED`) | Yes (JWT) | **Pending Backend Confirmation** (`src/api/paymentApi.js`) |
| Payment History | TBD | Query filters (`status`, paging) | Array of payment records | Yes (JWT) | **Pending Backend Confirmation** (`src/api/paymentApi.js`) |
| Payment Status Lookup | TBD | — | `{ paymentId, status, settledAt }` | Yes (JWT) | **Pending Backend Confirmation** (`src/api/paymentApi.js`) |

## 6. Admin Overview

| Operation | Method & Path | Auth Required | Integration Status |
| --- | --- | --- | --- |
| Admin System Summary | TBD | Yes (JWT + `ROLE_ADMIN`) | **Pending Backend Confirmation** (`src/api/adminApi.js`) |
| Admin Users / Accounts / Wallets / Devices / Authorizations / Payments | TBD | Yes (JWT + `ROLE_ADMIN`) | **Pending Backend Confirmation** (`src/api/adminApi.js`) |

> Note: Frontend role checks (`user.role === 'ADMIN'`) control UI visibility only. Spring Security remains authoritative.

## 7. Cryptographic Payment Packet Contract (Confirmed)

Implemented in `src/services/crypto/paymentPacket.js` and `src/services/crypto/deviceCrypto.js`.

- **Algorithm**: `ECDSA`, named curve `P-256`, hash `SHA-256`
- **Private Key**: Generated with `extractable: false`, stored only inside IndexedDB (`OfflinePayDB` → `deviceKeys` → `"primary-device-key"`)
- **Public Key**: Exported as JSON-stringified JWK (`kty: "EC"`, `crv: "P-256"`, `x`, `y`; never `d`)
- **Signature**: Base64-encoded signature bytes

### Exact Packet Fields

```json
{
  "packetVersion": 1,
  "paymentId": "uuid-v4",
  "senderDeviceIdentifier": "device-id",
  "authorizationId": "auth-uuid",
  "receiverAccountNumber": "ACC123456789",
  "amount": "200.00",
  "currency": "INR",
  "createdAt": 1766940000000,
  "expiresAt": 1766940900000,
  "signature": "base64-signature"
}
```

### Exact Deterministic Signing Payload

Serialized with `JSON.stringify` using the exact field order below (signature excluded):

```js
JSON.stringify({
  packetVersion,
  paymentId,
  senderDeviceIdentifier,
  authorizationId,
  receiverAccountNumber,
  amount,
  currency,
  createdAt,
  expiresAt,
})
```
