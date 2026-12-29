# OfflinePay — System Architecture

> **Disclaimer:** OfflinePay is an educational offline-first digital wallet prototype. It is **not** a real banking platform, regulated wallet, or UPI-integrated payment system.

For a project overview and quick start, see [README.md](../README.md). Standalone Mermaid sources live in [`documentation/diagrams/`](./diagrams/).

---

## 1. High-Level System Architecture

OfflinePay separates responsibilities across three tiers plus client-side offline storage:

1. **Client Tier (`Frontend/`):** React 19 + Vite 6 single-page application using Web Crypto API (`ECDSA P-256`), IndexedDB (`OfflinePayDB` v4), QR code generation/scanning (`qrcode` and `html5-qrcode`), and a production Service Worker (`public/sw.js`).
2. **Application Tier (`backend/OfflinePay/`):** Spring Boot 4.2.0 REST API secured by Spring Security OAuth2 Resource Server (RS256 JWT), single-node rate limiting, transactional services, pessimistic locking, scheduled authorization expiry, and SLF4J audit logging.
3. **Persistence Tier (MySQL 8.x):** Relational database (`offlinepay`, with separate `offlinepay_test` for test configuration) managed through Spring Data JPA / Hibernate (`ddl-auto=update`).

```mermaid
flowchart LR
    subgraph Sender["Sender Browser (React 19 + Vite 6)"]
        SUI["Payments / Wallet / Authz / Devices UI"]
        SAUTH["AuthContext & WalletContext"]
        SWC["Web Crypto API (ECDSA P-256)"]
        SIDB["IndexedDB (OfflinePayDB v4)"]
        SQR["QR Code Generator (qrcode)"]
        SUI --> SAUTH
        SUI --> SWC
        SWC --> SIDB
        SWC --> SQR
    end

    subgraph Receiver["Receiver Browser (React 19 + Vite 6)"]
        RQR["QR Scanner / Image Decode (html5-qrcode)"]
        RWC["Web Crypto Verifier"]
        RIDB["IndexedDB (Pending Packets & Cached Keys)"]
        RSYNC["Manual Sync Service (syncService.js)"]
        RQR --> RWC
        RWC --> RIDB
        RIDB --> RSYNC
    end

    subgraph Backend["Spring Boot 4.2.0 API (Port 8080)"]
        RL["InMemoryRateLimitFilter"]
        SEC["Spring Security + RS256 JWT"]
        CTRL["9 REST Controllers (/api/v1/**)"]
        SVC["12 Services + Scheduler (60s)"]
        REPO["8 JPA Repositories"]
        RL --> SEC --> CTRL --> SVC --> REPO
    end

    DB[("MySQL 8.x (offlinepay)")]
    SQR -. "Offline QR Packet (No Internet Required)" .-> RQR
    SAUTH -- "HTTP/HTTPS + Bearer JWT" --> RL
    RSYNC -- "POST /api/v1/offline-payments/sync" --> RL
    REPO --> DB
```

See standalone source: [system-architecture.mmd](./diagrams/system-architecture.mmd).

---

## 2. Frontend Architecture (`Frontend/`)

### Build & Tooling
- **React 19 + Vite 6:** Configured in `Frontend/vite.config.js` (dev port `5173`, optional `/api` proxy to `http://localhost:8080`, `sourcemap: false`, `chunkSizeWarningLimit: 900`).
- **Styling:** Tailwind CSS v4 via `@tailwindcss/vite` (`src/index.css`).
- **HTTP Client:** Single shared Axios instance (`src/api/axiosClient.js`) with request Bearer token injection, `withIdempotencyKey()` helper, `401` unauthorized listener, and normalized error objects (`normalizeApiError`).

### Context & Routing Architecture
`Frontend/src/App.jsx` wraps `BrowserRouter` in four React Context providers:

| Provider | File | Responsibility |
| :--- | :--- | :--- |
| `AuthProvider` | `src/context/AuthContext.jsx` | Login/logout, JWT storage (`localStorage` / `sessionStorage`), claim parsing (`authorities` → `roles` → `role`), expiry timer, `401` session clearing, Demo Mode flag. |
| `NetworkProvider` | `src/context/NetworkContext.jsx` | Online/offline connectivity awareness (`navigator.onLine` / events). |
| `NotificationProvider` | `src/context/NotificationContext.jsx` | Global toast notification state rendered by `ToastContainer`. |
| `WalletProvider` | `src/context/WalletContext.jsx` | Account and offline wallet hydration after authentication. |

Active routes use `ProtectedRoute` and `PublicOnlyRoute` wrappers:
- Public-only: `/login`, `/register`
- Protected (under `layouts/AppLayout.jsx`): `/dashboard`, `/wallet`, `/authorizations`, `/payments`, `/transactions`, `/devices`, `/admin`
- Alias redirects: `/send` → `/payments?tab=send`, `/receive` and `/scan` → `/payments?tab=receive`

### Domain API & Client Services
- **API modules (`src/api/`):** `axiosClient.js`, `authApi.js`, `accountApi.js`, `walletApi.js`, `authorizationApi.js`, `deviceApi.js`, `paymentApi.js`, `adminApi.js`.
- **Active services (`src/services/`):**
  - `crypto/deviceCrypto.js`: Web Crypto ECDSA P-256 generation, signing, verification, Base64 conversion, JWK export/import, SHA-256 hex digest, idempotency UUID helper.
  - `crypto/paymentPacket.js`: Deterministic v1 packet creation, validation, and canonical JSON signing payload serialization.
  - `indexeddb/offlineDb.js`: `OfflinePayDB` v4 persistence layer with 9 object stores.
  - `qr/qrService.js`: QR PNG data-URL rendering (`qrcode`) and uploaded image decoding (`html5-qrcode`).
  - `sync/syncService.js`: Single-flight manual receiver sync and read-only outgoing `SENT` packet reconciliation.
  - `offline/demoStore.js`: Simulated data strictly for Demo Mode.
  - `offline/swRegister.js`: Safe production-only registration for `/sw.js`.

> **Legacy Artifacts:** Older flat files under `src/pages/*.jsx`, `src/services/{api,authService,mockService,offlineDb,paymentService,transactionService}.js`, `src/styles/*`, and `src/utils/{crypto,qrPayload}.js` remain in the repo but are not wired into `src/App.jsx`.

---

## 3. Backend Layered Architecture (`backend/OfflinePay/`)

Base package: `com.OfflinPay` (note the missing `e` in `Offline`).

| Layer | Package | Components |
| :--- | :--- | :--- |
| **Entry Point** | `com.OfflinPay` | `OfflinePayApplication` (`@SpringBootApplication`, `@EnableScheduling`). |
| **Configuration** | `Config` | `SecurityConfig` (filter chain, CORS, BCrypt, JWT converter), `JwtKeyConfig` (loads external Base64 RSA keys). |
| **Security** | `Security` | `JwtService` (RS256 mint/decode), `CustomUserDetails`, `CustomUserDetailsService`, `InMemoryRateLimitFilter`. |
| **Controllers** | `Controller` | 9 `@RestController` classes exposing `/api/v1/**`. |
| **DTOs** | `DTO.request`, `DTO.response`, `DTO.exceptionResponse` | Strict separation of API contracts from JPA entities (with Jakarta Bean Validation). |
| **Services** | `Service` | 11 `@Service` classes + `OfflineAuthorizationScheduler` (`@Component`). |
| **Repositories** | `Repository` | 8 Spring Data JPA interfaces including pessimistic locking queries (`PESSIMISTIC_WRITE`) and aggregate queries. |
| **Entities & Enums** | `Entity` | 8 `@Entity` classes and 10 enum types. |
| **Utilities** | `Util` | `PaymentSigningPayload`, `DeviceSignatureVerifier`, `PaymentPacketFingerprint`, `PublicKeyValidator`. |
| **Exceptions** | `Exception` | `GlobalExceptionHandler` (`@RestControllerAdvice`), `ResourceNotFoundException`, `DuplicateResourceException`. |

---

## 4. Communication & Error Contract

- **REST over HTTP/JSON** under `/api/v1` (CORS allows `http://localhost:5173` and `http://localhost:4173`; credentials disabled; allowed headers: `Authorization`, `Content-Type`, `Idempotency-Key`).
- **Response consistency:** Domain errors return structured JSON DTOs for `400` (`ValidationExceptionResponseDTO`), `403` (`ErrorResponseDTO`), `404` (`ExceptionForResourceNotFound`), and `409` (`ExceptionforDuplicate` / `ErrorResponseDTO`). `IllegalArgumentException` returns `400` plain text, and unhandled exceptions return `500` plain text.
- **Capitalization quirk:** `AccountCreateResponseDTO.Id` serializes as `"Id"` and `ErrorResponseDTO.Status_code` / `ExceptionForResourceNotFound.Status_code` serialize as `"Status_code"`; the frontend normalizes these safely in `adminApi.js` and `accountApi.js`.

---

## 5. Authentication & Security Flow

See [SECURITY_DOCUMENTATION.md](./SECURITY_DOCUMENTATION.md) and [authentication-flow.mmd](./diagrams/authentication-flow.mmd).

- Stateless RS256 JWT authentication via Spring Security OAuth2 Resource Server.
- `InMemoryRateLimitFilter` runs **before** `BearerTokenAuthenticationFilter` (`POST /api/v1/auth/login`: 5/min/IP; `POST /api/v1/payments`: 10/min/IP).
- Option A registration (`UserService.createUser`) atomically creates an `ACTIVE` user and provisions one linked main account (`AccountService.createAccount`).
- Service-layer authorization checks live database role, `ACTIVE` status, and resource ownership.

---

## 6. Offline Payment, Cryptography & Storage Architecture

See [OFFLINE_PAYMENT_WORKFLOW.md](./OFFLINE_PAYMENT_WORKFLOW.md), [payment-sequence.mmd](./diagrams/payment-sequence.mmd), and [offline-sync-sequence.mmd](./diagrams/offline-sync-sequence.mmd).

- **Device Identity:** Each browser generates an **ECDSA P-256** key pair using Web Crypto API (`extractable: false` private key) stored under `device-key:<lowercase-email>` in IndexedDB (`deviceKeys`).
- **Canonical Signing Contract:** Both `paymentPacket.js` and `PaymentSigningPayload.java` serialize identical ordered JSON fields (`packetVersion`, `paymentId`, `senderDeviceIdentifier`, `authorizationId`, `receiverAccountNumber`, `amount`, `currency`, `createdAt`, `expiresAt`).
- **QR Exchange:** Sender renders the signed packet JSON (with 88-char Base64 raw P1363 signature) into a PNG QR code (`qrcode`). Receiver scans or uploads the image (`html5-qrcode`) and verifies locally against a cached active sender public key (`senderPublicKeys`).
- **Offline Storage (`OfflinePayDB` v4):**
  - `deviceKeys`, `pendingPayments`, `senderPublicKeys` (v3-compatible stores)
  - `walletState`, `walletLedger`, `authorizations`, `rejectedPayments`, `demoDevices`, `syncHistory` (v4 stores)
- **Service Worker (`Frontend/public/sw.js`):**
  - Caches app shell (`/`, `/index.html`, `/favicon.svg`, `/assets/*`) in production builds only (`swRegister.js` skips registration in Vite dev mode).
  - Network-first for navigations with cached fallback; cache-first for static assets; **never** caches `/api/*`.

---

## 7. Synchronization & Settlement Architecture

- **Explicit Manual Trigger:** `syncService.js` submits only incoming `RECEIVED` packets in `PENDING` state to `POST /api/v1/offline-payments/sync`, guarded by a single-flight mutex (`syncInFlight`).
- **Canonical Server Lock Order (`OfflinePaymentSyncService`):**
  1. Accounts ordered by ID (`findPaymentAccountsWithLock`).
  2. First locking idempotency check by `paymentId`.
  3. Sender `OfflineWallet`.
  4. Sender `Device`.
  5. `OfflineAuthorization`.
  6. Second locking idempotency check (guards against MySQL `REPEATABLE READ` snapshot misses).
- **Atomic Settlement:** Verifies packet and signature, debits sender wallet (`balance` and `reservedBalance`), decrements authorization (`remainingAmount`, setting `EXHAUSTED` at zero), credits receiver main account, creates `PaymentTransaction` (`OFF-<UUID>`), and posts paired `LedgerEntry` rows (`DEBIT` wallet + `CREDIT` account).
- **Outgoing Reconciliation:** Sender's `SENT` packets are never submitted to `/sync`; they are matched read-only against `GET /api/v1/payments/me`.

---

## 8. Admin Dashboard Architecture

- **Backend:** `AdminController` (`/api/v1/admin/**`, `hasRole("ADMIN")`) exposes 7 read endpoints and 8 mutation endpoints. `AdminService` applies `@Transactional(readOnly = true)` per read method and keeps mutation methods as non-transactional wrappers around `@Transactional` domain services so SLF4J `ADMIN_ACTION` audit logs fire **only after** database commit.
- **Pagination:** Defaults to `page=0`, `size=20`, maximum `100`.
- **Frontend (`src/pages/admin/AdminPage.jsx`):**
  - `LiveAdminDashboard`: 5 tabs (`Overview`, `Users & Accounts`, `Transactions`, `Devices`, `Authorizations`), `Manage User & Account` modal, `ConfirmDialog` flows, self-protection guards, and live API error states with no demo fallback.
  - `DemoAdminDashboard`: Isolated simulated dashboard with Recharts visualizations (`DEMO_ADMIN_DATA`), zero live API calls.
