# OfflinePay — Offline Payment Workflow

This document walks through the complete 17-step lifecycle of an OfflinePay offline QR payment, from device key generation through deferred settlement.

Standalone diagrams:
- [payment-sequence.mmd](./diagrams/payment-sequence.mmd)
- [offline-sync-sequence.mmd](./diagrams/offline-sync-sequence.mmd)

> **Verified Example:** A **₹200.00** offline QR payment flow has been executed end-to-end successfully against the local project stack. That demonstrates the core happy path; it does not prove every edge case or adversarial scenario.

---

## 1. End-to-End Lifecycle (17 Steps)

### Phase A — Online Preparation

1. **Browser Key Generation (`deviceCrypto.js`):** Sender generates an **ECDSA P-256** key pair via Web Crypto API (`extractable: false` private key, `['sign', 'verify']`). The private `CryptoKey` is persisted in IndexedDB (`deviceKeys`) under the account-scoped key `device-key:<lowercase-email>`.
2. **Public Key Registration (`POST /api/v1/devices/register`):** Only the public JWK (`kty`, `crv`, `x`, `y`) is exported and sent to the backend. `PublicKeyValidator` rejects any private parameter `d` and validates coordinates on `secp256r1`.
3. **Device Activation:** Backend persists the device with `status = ACTIVE` and a unique `device_identifier`. (Re-registering an existing active public key returns the existing device; previously revoked keys are rejected.)
4. **Offline Wallet Creation & Loading (`POST /api/v1/offline-wallet`, `/load`):** Sender creates their 1:1 offline wallet and transfers funds from their main account using an `Idempotency-Key` header. Wallet limits default to `maxBalance = 5000.00` and `maxTransactionAmount = 1000.00` (`20000.00` / `5000.00` for admins).
5. **Offline Authorization Creation (`POST /api/v1/offline-authorizations`):** Sender binds a spending limit (`authorizedAmount`) to their active device with a future UTC `expiresAt` timestamp. The backend increases `wallet.reservedBalance` by `authorizedAmount` so those funds cannot be withdrawn or double-allocated online.
   *(Receiver preparation: receiver pre-fetches and caches the sender's active public key via `GET /api/v1/devices/{deviceIdentifier}/public-key` into IndexedDB `senderPublicKeys`.)*

### Phase B — Offline QR Exchange (No Internet Required)

6. **Payment Packet Generation (`paymentPacket.js`):** Sender creates an unsigned v1 packet with a fresh UUID `paymentId`, `senderDeviceIdentifier`, `authorizationId`, `receiverAccountNumber`, decimal string `amount` (e.g., `"200.00"`), `currency: "INR"`, `createdAt` (epoch ms), and future `expiresAt` (epoch ms).
7. **Digital Signature Creation (`deviceCrypto.js`):** `createSigningPayload()` serializes the 9 ordered fields with `JSON.stringify(...)`. Web Crypto signs the UTF-8 bytes using ECDSA SHA-256, producing a **64-byte raw IEEE P1363** signature encoded as **88 Base64 characters**. The outgoing packet is persisted locally with `direction: 'SENT'`, `status: 'PENDING'`.
8. **QR Generation (`qrService.js`):** `generatePaymentQRCode()` renders `JSON.stringify(signedPacket)` into a 360px PNG data URL (`qrcode`, error correction level `M`).
9. **QR Scanning by Receiver (`qrService.js` / `QRScanner.jsx`):** Receiver scans the QR code using the camera or uploads a PNG/JPG/WebP image decoded with `html5-qrcode`.
10. **Local Verification (`paymentPacket.js` & `deviceCrypto.js`):** Receiver validates JSON structure, `packetVersion === 1`, positive decimal `amount` (max 2 decimals), future `expiresAt`, and verifies the ECDSA P-256 signature against the cached active sender public key.
11. **Pending Payment Storage (`offlineDb.js`):** Valid incoming packets are stored in IndexedDB `pendingPayments` with `status: 'PENDING'`, `verificationStatus: 'LOCALLY_VERIFIED'`, `syncStatus: 'PENDING_SYNC'`, `direction: 'RECEIVED'`. Duplicate identical packets raise `DUPLICATE_PAYMENT`; reusing a `paymentId` with modified contents raises `PAYMENT_CONFLICT`; invalid packets are recorded in `rejectedPayments`.

### Phase C — Deferred Synchronization & Settlement (Connectivity Restored)

12. **Backend Synchronization (`syncService.js` → `POST /api/v1/offline-payments/sync`):** Receiver **manually** clicks Sync (no automatic settlement on reconnect). A single-flight mutex prevents concurrent sync races, and outgoing `SENT` packets are skipped. Only the authenticated receiver owning `receiverAccountNumber` may settle.
13. **Signature & Authorization Verification (`OfflinePaymentSyncService` + `OfflinePaymentVerificationService`):** Under canonical pessimistic locks (`Accounts ordered by ID → Wallet → Device → Authorization`), the backend validates:
    - Receiver and sender accounts are `ACTIVE` and distinct; receiver owns `receiverAccount`.
    - Wallet is `ACTIVE` and satisfies `0 <= reservedBalance <= balance`.
    - Sender device is `ACTIVE` and belongs to the sender account owner.
    - Authorization belongs to the sender wallet and device, is `ACTIVE`, is not expired in UTC, and has sufficient `remainingAmount`.
    - `amount` does not exceed `wallet.maxTransactionAmount`, `wallet.balance`, or `wallet.reservedBalance`.
    - ECDSA signature verifies cleanly using `SHA256withECDSAinP1363Format`.
14. **Duplicate Detection & Replay Protection:** `PaymentPacketFingerprint.calculate(packet)` computes a SHA-256 hex digest over `signingPayload + "\n" + signature`.
    - First locking idempotency check by `paymentId` happens right after locking accounts (so retries of already-settled packets succeed even if the authorization later expired/exhausted or the device was revoked).
    - Second locking idempotency check executes after locking wallet, device, and authorization (prevents MySQL `REPEATABLE READ` snapshot misses under concurrent first-time syncs).
    - Mismatched fields or fingerprint for an existing `paymentId` throw `IllegalStateException` (`409 Conflict`).
15. **Settlement:** Inside `@Transactional(rollbackFor = Exception.class)`:
    - Debit `wallet.balance` and `wallet.reservedBalance` by `amount`.
    - Subtract `amount` from `authorization.remainingAmount`; set status to `EXHAUSTED` when `0`.
    - Credit `receiverAccount.balance` by `amount`.
16. **Ledger Entry Creation:** Insert `PaymentTransaction` with `transactionReference = "OFF-" + UUID`, `status = SUCCESS`, `idempotencyKey = packet.paymentId`, and `packetFingerprint`. Post two `LedgerEntry` rows:
    - `DEBIT` linked to `offline_wallet_id` (sender's offline wallet).
    - `CREDIT` linked to `account_id` (receiver's main account).
17. **Final Transaction Status:** Server commits and returns `OfflinePaymentSyncResponseDTO` with `status: "SUCCESS"`. `syncService.js` transitions the receiver's local record to `status: 'SETTLED'` **only** when `response.status === 'SUCCESS'` and appends an entry to `syncHistory`. The sender later reconciles outgoing `SENT` packets read-only via `GET /api/v1/payments/me`.

---

## 2. Deterministic Packet Signing Contract (Version `1`)

Field order and serialization **must stay identical** between `Frontend/src/services/crypto/paymentPacket.js` and `backend/OfflinePay/src/main/java/com/OfflinPay/Util/PaymentSigningPayload.java`:

| Order | Field | Type | Validation / Example |
| :---: | :--- | :--- | :--- |
| 1 | `packetVersion` | `integer` | Must be `1` |
| 2 | `paymentId` | `string` | UUID, max 100 chars (used as `idempotency_key`) |
| 3 | `senderDeviceIdentifier` | `string` | Registered active device identifier |
| 4 | `authorizationId` | `string` | Active authorization UUID |
| 5 | `receiverAccountNumber` | `string` | Active receiver main account number |
| 6 | `amount` | `string` | Positive decimal string, max 2 places (e.g., `"200.00"`) |
| 7 | `currency` | `string` | Must be `"INR"` |
| 8 | `createdAt` | `integer` | Epoch milliseconds (`> 0`, not in the future at verification) |
| 9 | `expiresAt` | `integer` | Epoch milliseconds (`> createdAt`, must be in the future) |

**Signature field (outside the signing payload, inside the QR JSON object):**
- `signature`: Base64-encoded **64-byte** raw IEEE P1363 ECDSA P-256 SHA-256 signature (`88` Base64 characters).

---

## 3. Sequence Diagram — Offline QR Exchange

```mermaid
sequenceDiagram
    actor S as Sender
    participant SB as Sender Browser
    participant RB as Receiver Browser
    actor R as Receiver

    S->>SB: Enter receiver account, amount, expiry
    SB->>SB: Create v1 packet & sign with non-extractable ECDSA P-256 key
    SB->>SB: Persist SENT packet (PENDING) in IndexedDB
    SB-->>R: Display PNG QR code (qrcode)
    R->>RB: Scan QR or upload image (html5-qrcode)
    RB->>RB: Validate structure, INR, expiry & cached sender public key signature
    RB->>RB: Persist RECEIVED packet (PENDING_SYNC) in IndexedDB
```

---

## 4. Background Authorization Expiry

`OfflineAuthorizationScheduler` runs every 60 seconds (`@Scheduled(fixedDelay = 60000)`) and queries active authorizations whose `expiresAt <= LocalDateTime.now(ZoneOffset.UTC)`, calling `OfflineAuthorizationService.expireAuthorization(authorizationId)` to mark them `EXPIRED` and release unused reserved funds back to `availableBalance`.

---

## 5. Why Offline Double-Spend Risk Remains

In a browser-only prototype without hardware tamper resistance (Secure Element / TEE), a malicious sender can sign two conflicting ₹200 packets against a ₹200 authorization while disconnected. Both packets appear valid locally to offline receivers. At sync time, the first packet to acquire locks settles (`SUCCESS`), and the second fails because `remainingAmount` and `reservedBalance` are insufficient. See [LIMITATIONS_AND_FUTURE_SCOPE.md](./LIMITATIONS_AND_FUTURE_SCOPE.md).
