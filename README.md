# OfflinePay — Offline-First Digital Wallet & QR Payment System

> **Disclaimer:** OfflinePay is an **educational and prototype software project**. It is **not** a real banking platform, regulated wallet, or UPI-integrated payment system, and it must not be used for real monetary transactions.

---

## Table of Contents

1. [Project Title and Introduction](#1-project-title-and-introduction)
2. [Problem Statement](#2-problem-statement)
3. [Project Objectives](#3-project-objectives)
4. [Key Features](#4-key-features)
5. [Technology Stack](#5-technology-stack)
6. [System Architecture](#6-system-architecture)
7. [Project Directory Structure](#7-project-directory-structure)
8. [Backend Architecture](#8-backend-architecture)
9. [Frontend Architecture](#9-frontend-architecture)
10. [Database Overview](#10-database-overview)
11. [Authentication and Authorization](#11-authentication-and-authorization)
12. [Offline Wallet Functionality](#12-offline-wallet-functionality)
13. [Device Registration and Cryptography](#13-device-registration-and-cryptography)
14. [QR Payment Workflow](#14-qr-payment-workflow)
15. [Offline Synchronization and Settlement](#15-offline-synchronization-and-settlement)
16. [Admin Dashboard](#16-admin-dashboard)
17. [API Overview](#17-api-overview)
18. [Installation Prerequisites](#18-installation-prerequisites)
19. [MySQL Database Setup](#19-mysql-database-setup)
20. [Backend Setup and Execution](#20-backend-setup-and-execution)
21. [Frontend Setup and Execution](#21-frontend-setup-and-execution)
22. [Environment Configuration](#22-environment-configuration)
23. [Testing Instructions](#23-testing-instructions)
24. [Security Considerations](#24-security-considerations)
25. [Offline Payment Limitations](#25-offline-payment-limitations)
26. [Future Improvements](#26-future-improvements)
27. [Project Status](#27-project-status)
28. [License](#28-license)

---

## Documentation Package

- [README.md](./README.md) — Project overview and quick start
- [ARCHITECTURE.md](./documentation/ARCHITECTURE.md) — Full-stack layered architecture and components
- [DATABASE_DESIGN.md](./documentation/DATABASE_DESIGN.md) — JPA entities, tables, constraints, enums, and ER diagram
- [API_DOCUMENTATION.md](./documentation/API_DOCUMENTATION.md) — Complete REST endpoint and DTO reference
- [SECURITY_DOCUMENTATION.md](./documentation/SECURITY_DOCUMENTATION.md) — Auth, RS256 JWT, ownership rules, cryptography, auditing
- [OFFLINE_PAYMENT_WORKFLOW.md](./documentation/OFFLINE_PAYMENT_WORKFLOW.md) — 17-step offline QR & deferred settlement lifecycle
- [SETUP_AND_INSTALLATION.md](./documentation/SETUP_AND_INSTALLATION.md) — Local environment setup and troubleshooting
- [TESTING_AND_VALIDATION.md](./documentation/TESTING_AND_VALIDATION.md) — Test inventory, verified results, and pending checks
- [LIMITATIONS_AND_FUTURE_SCOPE.md](./documentation/LIMITATIONS_AND_FUTURE_SCOPE.md) — Security trade-offs, debt, and roadmap
- [PROJECT_REPORT.md](./documentation/PROJECT_REPORT.md) — Final-year engineering project report draft
- Mermaid sources: [`documentation/diagrams/`](./documentation/diagrams/)

---

## 1. Project Title and Introduction

**OfflinePay** is a full-stack, offline-first digital wallet and QR-based payment prototype built with **Spring Boot**, **MySQL**, **React**, **IndexedDB**, and the **Web Crypto API**.

It demonstrates how two devices can exchange digitally signed **INR** payment instructions over QR codes without requiring an active internet connection during the exchange, and how the receiver can subsequently submit those signed packets to a central backend for cryptographic verification, idempotent settlement, and ledger recording once connectivity is restored.

---

## 2. Problem Statement

Conventional digital payment systems require live network connectivity between payer, payee, and server to authorize and settle every transaction. In remote areas, during travel, or during temporary network outages, instant online payments fail.

OfflinePay explores a practical software architecture for deferred-settlement payments using:

- Pre-funded, balance-capped offline wallets.
- Time-limited, device-bound offline spending authorizations that reserve funds in advance.
- Browser-generated **ECDSA P-256** key pairs for signing payment packets offline.
- QR code exchange for peer-to-peer packet transfer.
- Server-side pessimistic locking, idempotency keys, SHA-256 packet fingerprinting, and double-entry ledger recording upon synchronization.

---

## 3. Project Objectives

1. Support complete account, online payment, offline wallet, device registration, authorization, and settlement lifecycles in a Spring Boot + MySQL backend.
2. Provide a React 19 single-page application that caches its app shell via a Service Worker (in production builds) and persists keys, pending packets, cached public keys, and sync history in IndexedDB.
3. Enforce asymmetric authentication (**RS256 JWT**), role-based access control (**`USER`** / **`ADMIN`**), and database-backed resource ownership checks on backend endpoints.
4. Keep cryptographic signing payloads byte-for-byte deterministic between JavaScript (`paymentPacket.js`) and Java (`PaymentSigningPayload.java`).
5. Provide both a live backend-backed Admin Management Console and an isolated simulated Demo Mode for UI exploration.
6. Document security boundaries and offline payment limitations honestly—especially regarding compromised client devices.

---

## 4. Key Features

### Implemented Features

| Area | Implemented Capabilities |
| :--- | :--- |
| **User Registration & Profile** | Public registration (`POST /api/v1/users`) creates a user immediately with status `ACTIVE` and automatically provisions one linked main account inside a single `@Transactional` method. Duplicate email/phone checks and BCrypt password hashing are enforced. Users can update their own profile; admins can update any profile and deactivate other users. |
| **Main Accounts** | Unique account number generation, balance retrieval, account status transitions (`ACTIVE`, `BLOCKED`, `CLOSED`), and admin-only account funding (`POST /api/v1/accounts/fund`). Self-block and self-close protection for admins is enforced inside `AccountService`. |
| **Online Transfers** | Transactional account-to-account transfers (`POST /api/v1/payments`) with mandatory `Idempotency-Key`, ordered pessimistic locking, sender-account ownership verification prior to idempotency lookup, debit/credit ledger entries, and paginated history. |
| **Offline Wallet** | Dedicated per-account offline wallet (`GET/POST /api/v1/offline-wallet`), idempotent load/withdraw between main account and offline wallet, wallet transaction history, reserved vs. available balance tracking, and configurable balance/transaction limits (`GET/PUT /api/v1/offline-wallet/limits`). |
| **Device Identity & Cryptography** | Web Crypto **ECDSA P-256** key pair generation with **non-extractable** private `CryptoKey` stored per account namespace in IndexedDB; JWK public key validation (rejecting private parameter `d`) and registration (`POST /api/v1/devices/register`); device listing and revocation (with cascading authorization release). |
| **Offline Authorizations** | Device-specific spending authorizations (`POST /api/v1/offline-authorizations`) that reserve balance from the offline wallet until a UTC expiry timestamp. Automatic background expiry runs every 60 seconds (`@Scheduled(fixedDelay = 60000)` in `OfflineAuthorizationScheduler`). |
| **QR Payment Exchange** | Deterministic v1 JSON payment packet creation, ECDSA P-256 SHA-256 signing, PNG QR rendering (`qrcode`), camera or image-file scanning (`html5-qrcode`), local signature verification using cached active sender public keys, and duplicate/conflict protection in IndexedDB (`OfflinePayDB` v4). |
| **Deferred Sync & Settlement** | Explicit manual synchronization (`POST /api/v1/offline-payments/sync`) triggered by the **receiver** only. Re-verifies packet structure, ownership, device/authorization state, expiry, limits, and ECDSA signature under canonical pessimistic locks; prevents replay via `idempotency_key` (`paymentId`) and SHA-256 `packet_fingerprint`; writes `PaymentTransaction` (`OFF-<UUID>`) and paired `LedgerEntry` rows. |
| **Admin Console & Audit Logging** | 15 `/api/v1/admin/**` endpoints (`ROLE_ADMIN`) covering system overview KPIs, paginated users, transactions, devices, and authorizations, plus user edit/deactivate, account block/unblock/close/fund, device revocation, and authorization revocation. React console includes 5 live tabs (`Overview`, `Users & Accounts`, `Transactions`, `Devices`, `Authorizations`), `ConfirmDialog` flows, and an isolated `DemoAdminDashboard`. SLF4J audit logs record `LOGIN_SUCCESS`, `LOGIN_FAILURE`, `ADMIN_LOGIN_SUCCESS`, `RATE_LIMIT_EXCEEDED`, and `ADMIN_ACTION` events. |

### Demo Mode (Simulated, Client-Only)
- When signed in via Demo Mode (`isDemoMode === true`), the frontend renders simulated data (`demoStore.js`), skips live backend calls, and supports exploring the UI without a running backend. Live Mode never silently falls back to demo data on API errors.

---

## 5. Technology Stack

### Backend (`backend/OfflinePay/`)
- **Language Target:** Java 25 (`<java.version>25</java.version>` in `pom.xml`)
- **Framework:** Spring Boot `4.2.0` (`spring-boot-starter-webmvc`, `spring-boot-starter-data-jpa`, `spring-boot-starter-security`, `spring-boot-starter-security-oauth2-resource-server`, `spring-boot-starter-validation`, `spring-boot-starter-actuator`)
- **Database:** MySQL (`mysql-connector-j`)
- **Auth Tokens:** RSA **RS256** JWT via Nimbus (`JwtEncoder` / `JwtDecoder`)
- **Build Tool:** Maven (wrapper `mvnw` / `mvnw.cmd`)
- **Testing:** Spring Boot test starters (`webmvc-test`, `security-test`, `data-jpa-test`, `validation-test`, `actuator-test`, `security-oauth2-resource-server-test`) with JUnit 5 & Mockito

### Frontend (`Frontend/`)
- **Framework:** React `19.0.0`, React Router DOM `7.1.5`
- **Build Tool:** Vite `6.1.0` (`@vitejs/plugin-react` `4.3.4`)
- **Styling:** Tailwind CSS `4.3.5` (`@tailwindcss/vite`)
- **HTTP Client:** Axios `1.7.9`
- **QR Code:** `qrcode` `1.5.4` (generation) and `html5-qrcode` `2.3.8` (camera/file decoding); `qrcode.react` `4.2.0` is also present in `package.json` (unused by `qrService.js`)
- **Charts & Icons:** `recharts` `3.11.3` (used in Demo Admin Dashboard), `lucide-react` `0.475.0`
- **Browser APIs:** Web Crypto API (`ECDSA` / `P-256` / `SHA-256`), IndexedDB (`OfflinePayDB` v4), Service Worker (`public/sw.js`)

---

## 6. System Architecture

```mermaid
flowchart LR
    subgraph Sender["Sender Browser (React + Vite)"]
        SUI["Payments / Wallet / Devices UI"]
        SWC["Web Crypto API (ECDSA P-256)"]
        SIDB["IndexedDB (OfflinePayDB v4)"]
        SQR["QR Code Generator (qrcode)"]
        SUI --> SWC
        SWC --> SIDB
        SWC --> SQR
    end

    subgraph Receiver["Receiver Browser (React + Vite)"]
        RQR["QR Scanner / File Upload (html5-qrcode)"]
        RWC["Web Crypto Verifier"]
        RIDB["IndexedDB (Pending Packets & Cached Keys)"]
        RSYNC["Manual Sync Service"]
        RQR --> RWC
        RWC --> RIDB
        RIDB --> RSYNC
    end

    subgraph Backend["Spring Boot 4.2.0 API (Port 8080)"]
        SEC["SecurityFilterChain + InMemoryRateLimitFilter + RS256 JWT"]
        CTRL["9 REST Controllers (/api/v1/**)"]
        SVC["Services (Payment, Wallet, Device, Authz, Sync, Admin)"]
        SCHED["OfflineAuthorizationScheduler (60s)"]
        SEC --> CTRL --> SVC
        SCHED --> SVC
    end

    DB[("MySQL 8.x (offlinepay)")]

    SQR -. "Offline QR Packet (No Internet Required)" .-> RQR
    Sender -- "HTTPS/HTTP + Bearer RS256 JWT" --> SEC
    RSYNC -- "POST /api/v1/offline-payments/sync" --> SEC
    SVC --> DB
```

---

## 7. Project Directory Structure

```text
OfflinePay/
├── README.md
├── documentation/                     # Project documentation folder (currently empty)
├── postman/                           # Postman collections/artifacts
├── backend/
│   └── OfflinePay/
│       ├── pom.xml
│       ├── mvnw / mvnw.cmd
│       └── src/
│           ├── main/
│           │   ├── java/com/OfflinPay/          # Note: base package omits 'e' in Offline
│           │   │   ├── OfflinePayApplication.java
│           │   │   ├── Config/                  # SecurityConfig, JwtKeyConfig
│           │   │   ├── Controller/              # 9 REST controllers
│           │   │   ├── DTO/                     # request/, response/, exceptionResponse/
│           │   │   ├── Entity/                  # 8 JPA entities + 10 enums
│           │   │   ├── Exception/               # GlobalExceptionHandler + custom exceptions
│           │   │   ├── Repository/              # 8 Spring Data JPA repositories
│           │   │   ├── Security/                # JwtService, CustomUserDetails*, InMemoryRateLimitFilter
│           │   │   ├── Service/                 # Business logic, scheduler, SecurityAuditService
│           │   │   └── Util/                    # PaymentSigningPayload, DeviceSignatureVerifier,
│           │   │                                # PaymentPacketFingerprint, PublicKeyValidator
│           │   └── resources/
│           │       └── application.properties
│           └── test/
│               ├── java/
│               │   ├── Backend/OfflineWalletServiceTest.java
│               │   └── com/OfflinPay/           # Unit, WebMvc security, and context tests
│               └── resources/
│                   └── application-test.properties
└── Frontend/
    ├── package.json
    ├── vite.config.js
    ├── .env.example
    ├── index.html
    ├── public/
    │   ├── favicon.svg
    │   └── sw.js                                # App-shell Service Worker (never caches /api/)
    └── src/
        ├── App.jsx                              # Active route tree (React Router v7)
        ├── main.jsx
        ├── index.css
        ├── api/                                 # Active Axios client & 7 domain API modules
        ├── components/                          # common/, payment/, (plus legacy layout/transactions files)
        ├── context/                             # AuthContext, NetworkContext, NotificationContext, WalletContext
        ├── layouts/AppLayout.jsx                # Active application layout shell
        ├── pages/                               # Active modular pages: auth/, dashboard/, wallet/,
        │   │                                    # authorization/, payments/, transactions/, devices/, admin/
        │   └── *.jsx                            # Legacy flat pages retained on disk (not routed in App.jsx)
        ├── services/
        │   ├── crypto/                          # Active Web Crypto & packet serialization
        │   ├── indexeddb/offlineDb.js           # Active OfflinePayDB v4 persistence layer
        │   ├── offline/                         # demoStore.js, swRegister.js
        │   ├── qr/qrService.js                  # Active QR generation/file decoding
        │   ├── sync/syncService.js              # Active manual sync & outgoing reconciliation
        │   └── *.js                             # Legacy unused service modules retained on disk
        └── utils/                               # formatters.js, validators.js (+ legacy crypto/qrPayload)
```

> **Note:** Several legacy flat files (e.g., `Frontend/src/pages/*.jsx`, `Frontend/src/services/{api,authService,mockService,offlineDb,paymentService,transactionService}.js`, `Frontend/src/styles/*`, and `backend/OfflinePay/src/main/java/com/OfflinPay.zip`) remain in the repository but are not part of the active runtime paths.

---

## 8. Backend Architecture

The Spring Boot backend uses a standard layered architecture under `com.OfflinPay`:

- **Controllers (9):**
  - `AuthController` (`/api/v1/auth`)
  - `UserController` (`/api/v1/users`)
  - `AccountController` (`/api/v1/accounts`)
  - `PaymentController` (`/api/v1/payments`)
  - `OfflineWalletController` (`/api/v1/offline-wallet`)
  - `DeviceController` (`/api/v1/devices`)
  - `OfflineAuthorizationController` (`/api/v1/offline-authorizations`)
  - `OfflinePaymentController` (`/api/v1/offline-payments/*`)
  - `AdminController` (`/api/v1/admin`)
- **Services (12):**
  - `AuthService`, `UserService`, `AccountService`, `PaymentService`, `OfflineWalletService`, `DeviceService`, `OfflineAuthorizationService`, `OfflineAuthorizationScheduler`, `OfflinePaymentVerificationService`, `OfflinePaymentSyncService`, `AdminService`, `SecurityAuditService`.
- **Exception Handling:** `GlobalExceptionHandler` (`@RestControllerAdvice`) maps:
  - `ResourceNotFoundException` → `404 Not Found` (`ExceptionForResourceNotFound`)
  - `MethodArgumentNotValidException` → `400 Bad Request` (`ValidationExceptionResponseDTO`)
  - `DuplicateResourceException` → `409 Conflict` (`ExceptionforDuplicate`)
  - `AccessDeniedException` → `403 Forbidden` (`ErrorResponseDTO`)
  - `IllegalStateException` → `409 Conflict` (`ErrorResponseDTO`)
  - `IllegalArgumentException` → `400 Bad Request` (plain text message)
  - Generic `Exception` → `500 Internal Server Error` (plain text class/message)
- **Scheduling:** `@EnableScheduling` is enabled on `OfflinePayApplication` to drive `OfflineAuthorizationScheduler` every 60 seconds (`fixedDelay = 60000`).
- **Actuator:** `spring-boot-starter-actuator` is included in `pom.xml`. Note that `SecurityConfig` applies `.anyRequest().hasAnyRole("USER", "ADMIN")`, so non-public actuator endpoints also require authentication.

---

## 9. Frontend Architecture

The React 19 application uses `BrowserRouter` (`Frontend/src/App.jsx`) wrapped in four context providers:

1. `AuthProvider` — manages RS256 JWT persistence (`localStorage` or `sessionStorage`), parses non-sensitive claims for UI display (`authorities` → `roles` → `role` fallback), handles expiry timers, and listens for HTTP `401` events.
2. `NetworkProvider` — tracks online/offline status.
3. `NotificationProvider` — drives toast notifications (`ToastContainer`).
4. `WalletProvider` — manages main account and offline wallet hydration.

### Active Routes

| Route | Access | Page Component |
| :--- | :--- | :--- |
| `/login` | Public only | `pages/auth/LoginPage.jsx` |
| `/register` | Public only | `pages/auth/RegisterPage.jsx` |
| `/dashboard` | Protected | `pages/dashboard/DashboardPage.jsx` |
| `/wallet` | Protected | `pages/wallet/WalletPage.jsx` |
| `/authorizations` | Protected | `pages/authorization/AuthorizationPage.jsx` |
| `/payments` | Protected | `pages/payments/PaymentsPage.jsx` |
| `/transactions` | Protected | `pages/transactions/TransactionsPage.jsx` |
| `/devices` | Protected | `pages/devices/DevicesPage.jsx` |
| `/admin` | Protected (UI checks `isAdmin`) | `pages/admin/AdminPage.jsx` |
| `/send`, `/receive`, `/scan` | Protected redirects | Redirect to `/payments?tab=send` or `?tab=receive` |

### IndexedDB (`OfflinePayDB` v4)
- **v3-compatible stores:** `deviceKeys` (account-scoped `device-key:<email>` and `registered-device:<email>`), `pendingPayments`, `senderPublicKeys`.
- **v4 stores:** `walletState`, `walletLedger`, `authorizations`, `rejectedPayments`, `demoDevices`, `syncHistory`.
- Legacy unscoped key records (`primary-device-key`, `registered-device`) are intentionally not auto-loaded.

### Service Worker (`Frontend/public/sw.js`)
- Caches app shell (`/`, `/index.html`, `/favicon.svg`, and `/assets/*`) for production builds.
- Uses network-first for navigations (cached fallback offline) and cache-first for static assets.
- **Never** caches `/api/*` requests.
- `swRegister.js` skips registration during `vite dev` (`import.meta.env.DEV`).

---

## 10. Database Overview

OfflinePay uses MySQL with JPA/Hibernate (`spring.jpa.hibernate.ddl-auto=update` in `application.properties`).

| Entity Class | Table Name | Key Columns & Constraints |
| :--- | :--- | :--- |
| `User` | `users` | `id`, `fullName`, `email` (unique), `phoneNumber` (unique), `passwordHash`, `status` (`PENDING`, `ACTIVE`, `DEACTIVATED`, `SUSPENDED`), `role` (`USER`, `ADMIN`), `createdAt`. One-to-one with `Account`. |
| `Account` | `Accounts` | `Id`, `accountNumber` (unique), `balance` (`DECIMAL(19,2)`), `status` (`ACTIVE`, `BLOCKED`, `CLOSED`), `user_id` (unique FK → `users`), `createdAt`. |
| `OfflineWallet` | `offline_wallets` | `id`, `account_id` (unique FK → `Accounts`), `balance`, `reservedBalance`, `maxBalance` (default `5000.00`), `maxTransactionAmount` (default `1000.00`), `status` (`ACTIVE`, `BLOCKED`, `CLOSED`), `createdAt`, `updatedAt`. `availableBalance` is `@Transient` (`balance - reservedBalance`). |
| `OfflineWalletTransaction` | `offline_wallet_transactions` | `id`, `offline_wallet_id` (FK), `transactionType` (`LOAD`, `WITHDRAW`, `PAYMENT`), `amount`, `status` (`SUCCESS`, `FAILED`, `PENDING`), `reference` (unique), `idempotency_key` (unique per `offline_wallet_id`), `createdAt`. |
| `Device` | `devices` | `id`, `device_identifier` (unique, updatable=false), `deviceName`, `user_id` (FK → `users`), `public_key` (`TEXT`, JWK JSON), `status` (`ACTIVE`, `REVOKED`, `BLOCKED`), `registeredAt`, `updatedAt`. |
| `OfflineAuthorization` | `offline_authorizations` | `id`, `authorizationId` (unique UUID), `offline_wallet_id` (FK), `device_id` (FK), `authorizedAmount`, `remainingAmount`, `status` (`ACTIVE`, `EXPIRED`, `REVOKED`, `EXHAUSTED`), `expiresAt` (UTC), `createdAt` (UTC), `updatedAt` (UTC). |
| `PaymentTransaction` | `payment_transactions` | `Id`, `transactionReference` (unique), `sender_account_id` (FK), `receiver_account_id` (FK), `amount`, `status` (`PENDING`, `SUCCESS`, `FAILED`), `idempotency_key` (unique), `packet_fingerprint` (unique, length 64 SHA-256 hex), `failureReason`, `createdAt`, `completedAt`. |
| `LedgerEntry` | `LedgerEntry` | `Id`, `payment_transaction_id` (nullable FK), `offline_wallet_transaction_id` (nullable FK), `account_id` (nullable FK), `offline_wallet_id` (nullable FK), `entryType` (`DEBIT`, `CREDIT`), `amount`, `createdAt`. |

```mermaid
erDiagram
    users ||--o| Accounts : "owns"
    users ||--o{ devices : "registers"
    Accounts ||--o| offline_wallets : "has"
    offline_wallets ||--o{ offline_wallet_transactions : "records"
    offline_wallets ||--o{ offline_authorizations : "reserves"
    devices ||--o{ offline_authorizations : "bound to"
    Accounts ||--o{ payment_transactions : "sends / receives"
    payment_transactions ||--o{ LedgerEntry : "posts"
    offline_wallet_transactions ||--o{ LedgerEntry : "posts"
    Accounts ||--o{ LedgerEntry : "account entries"
    offline_wallets ||--o{ LedgerEntry : "wallet entries"
```

---

## 11. Authentication and Authorization

- **Password Storage:** `BCryptPasswordEncoder` (`SecurityConfig`).
- **Session Policy:** `SessionCreationPolicy.STATELESS`; CSRF, formLogin, httpBasic, and logout are disabled.
- **JWT Signing & Validation:**
  - RSA key pair loaded from external Base64-encoded PKCS#8 / X.509 files configured by `app.jwt.private-key-path` and `app.jwt.public-key-path` (default: `${user.home}/.offlinepay/keys/private_key.b64` and `public_key.b64`).
  - `JwtService` issues **RS256** JWTs with `iss: "offlinepay"`, `sub: <email>`, `userId`, `authorities` (e.g., `["ROLE_USER"]` or `["ROLE_ADMIN"]`), `iat`, and `exp` (default `900000` ms = 15 minutes).
  - `JwtAuthenticationConverter` reads the `authorities` claim with empty prefix (`""`), preserving `ROLE_USER` / `ROLE_ADMIN`.
- **Route Authorization (`SecurityConfig`):**
  - `POST /api/v1/users` → `permitAll()`
  - `POST /api/v1/auth/login` → `permitAll()`
  - `OPTIONS /**` → `permitAll()`
  - `/api/v1/admin/**` → `hasRole("ADMIN")`
  - Any other request → `hasAnyRole("USER", "ADMIN")`
  - Unauthenticated requests return HTTP `401 Unauthorized` (no login redirect).
- **Service-Level Ownership & DB Role Checks:**
  - User update: owner or `ADMIN`. User deactivate: `ADMIN` only (cannot deactivate self).
  - Account creation (`POST /api/v1/accounts`): own `userId` or `ADMIN`. Account read/balance: owner or `ADMIN`. Block/unblock/close/fund: `ADMIN` only (cannot block or close own account).
  - Online payment (`POST /api/v1/payments`): strictly sender account owner (even `ADMIN` cannot send from another user's account), verified **before** idempotency lookup.
  - Payment read by ID/reference: sender, receiver, or `ADMIN`. Payment history by account: owner or `ADMIN`.
  - Offline sync (`POST /api/v1/offline-payments/sync`): strictly authenticated receiver account owner.
- **CORS:** Allows `http://localhost:5173` and `http://localhost:4173`, methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`, headers `Authorization, Content-Type, Idempotency-Key`, `allowCredentials = false`.
- **Rate Limiting (`InMemoryRateLimitFilter`):** Single-node in-memory 60-second sliding-window counter per `path + clientIp`:
  - `POST /api/v1/auth/login`: max `5` requests/minute.
  - `POST /api/v1/payments`: max `10` requests/minute.
  - Excess requests return HTTP `429` JSON and log `RATE_LIMIT_EXCEEDED`.
- **Frontend Role Parsing:** `AuthContext.jsx` extracts `claims?.authorities ?? claims?.roles ?? claims?.role ?? response.roles ?? response.role ?? 'USER'` and normalizes `ROLE_ADMIN`/`ADMIN` → `ADMIN` (strictly for UI visibility; backend remains authoritative).

---

## 12. Offline Wallet Functionality

- Each main `Account` can have one `OfflineWallet`.
- Funds move between the main account and offline wallet via `POST /api/v1/offline-wallet/load` and `POST /api/v1/offline-wallet/withdraw` (both require an `Idempotency-Key` header).
- Balance invariant: `0 <= reservedBalance <= balance`, with `availableBalance = balance - reservedBalance`.
- Default configured limits (`application.properties`):
  - Standard users: `maxBalance = 5000.00`, `maxTransactionAmount = 1000.00`.
  - Administrators: `admin-max-balance = 20000.00`, `admin-max-transaction = 5000.00`.
- Users can query and update their wallet limits via `GET/PUT /api/v1/offline-wallet/limits`.
- When an offline authorization is created, the requested amount is added to `reservedBalance`, preventing withdrawal or re-authorization of the same funds while active.

---

## 13. Device Registration and Cryptography

- **Key Generation (Browser):** `generateDeviceKeyPair()` in `Frontend/src/services/crypto/deviceCrypto.js` generates an **ECDSA P-256** key pair via Web Crypto API with `extractable: false` for the private key (`['sign', 'verify']`).
- **Private Key Storage:** The non-extractable `CryptoKey` object is stored in IndexedDB (`deviceKeys` store) under an account-scoped ID (`device-key:<lowercase-email>`). It is never exported or transmitted to the backend.
- **Public Key Export & Registration:** Only the public JWK (`kty: "EC"`, `crv: "P-256"`, `x`, `y`) is exported and posted to `POST /api/v1/devices/register`. Both frontend (`exportDevicePublicKey`) and backend (`PublicKeyValidator`) reject any JWK containing private component `d`.
- **Signature Format:** Web Crypto signs UTF-8 bytes of the canonical JSON signing payload with ECDSA SHA-256, producing a **64-byte raw IEEE P1363** signature encoded as **88 Base64 characters**.
- **Server Verification:** `DeviceSignatureVerifier.java` validates the JWK coordinates (32-byte `x` and `y` on `secp256r1`), checks signature length (`88` chars / `64` bytes), and verifies with Java `Signature.getInstance("SHA256withECDSAinP1363Format")`.
- **Revocation:** Revoking a device (by owner or admin) locks owner resources in canonical order (`Owner Account → Owner OfflineWallet → Device → OfflineAuthorization`), revalidates status after locking, transitions active authorizations, and releases unused reserved balance.

---

## 14. QR Payment Workflow

### Deterministic Packet Schema (Version `1`)

Both `Frontend/src/services/crypto/paymentPacket.js` and `backend/OfflinePay/src/main/java/com/OfflinPay/Util/PaymentSigningPayload.java` serialize the exact same 9 fields in identical order before signing/verifying:

```json
{
  "packetVersion": 1,
  "paymentId": "<uuid>",
  "senderDeviceIdentifier": "<device-id>",
  "authorizationId": "<auth-uuid>",
  "receiverAccountNumber": "<account-number>",
  "amount": "200.00",
  "currency": "INR",
  "createdAt": 1735470000000,
  "expiresAt": 1735473600000
}
```

The transmitted QR payload adds `"signature": "<88-char-base64-p1363-ecdsa-signature>"`.

### End-to-End Offline Payment Flow

```mermaid
sequenceDiagram
    participant S as Sender Browser
    participant R as Receiver Browser
    participant B as Spring Boot Backend
    participant DB as MySQL

    Note over S,B: Online Setup Phase
    S->>B: Register ECDSA P-256 Public Key (POST /devices/register)
    S->>B: Load Offline Wallet (POST /offline-wallet/load)
    S->>B: Create Authorization & Reserve Balance (POST /offline-authorizations)
    R->>B: Pre-cache Sender Active Public Key (GET /devices/{id}/public-key)

    Note over S,R: Offline Exchange Phase (No Internet Required)
    S->>S: Build canonical packet v1 & sign with non-extractable private key
    S->>S: Save SENT packet in IndexedDB (pendingPayments)
    S-->>R: Render & transfer QR Code (PNG via qrcode)
    R->>R: Scan QR or upload image (html5-qrcode)
    R->>R: Validate structure, expiry & ECDSA signature via cached public key
    R->>R: Save RECEIVED packet in IndexedDB (status: PENDING)

    Note over R,DB: Deferred Settlement Phase (Connectivity Restored)
    R->>B: Manual Sync (POST /offline-payments/sync)
    B->>DB: Lock Accounts → Idempotency Check → Lock Wallet → Device → Authorization
    B->>B: Re-verify packet, signature, expiry, limits & balances
    B->>DB: Debit sender wallet & reservedBalance, consume auth, credit receiver account
    B->>DB: Insert PaymentTransaction (OFF-UUID) & paired LedgerEntry rows
    B-->>R: 200 OK (status: SUCCESS, transactionReference)
    R->>R: Mark local packet SETTLED & append syncHistory
```

---

## 15. Offline Synchronization and Settlement

- **Manual Receiver-Initiated Sync:** `syncService.js` uses a single-flight mutex (`syncInFlight`) and **never** auto-settles packets when the browser reconnects. Only incoming `RECEIVED` packets in `PENDING` state are submitted to `POST /api/v1/offline-payments/sync`; outgoing `SENT` packets are skipped and can be reconciled read-only via `GET /api/v1/payments/me`.
- **Canonical Lock Order (`OfflinePaymentSyncService.java`):**
  1. Accounts (ordered by account ID via `findPaymentAccountsWithLock`).
  2. Locking idempotency lookup by `paymentId` (allows retries of already-settled packets to succeed even if the authorization later expired/exhausted or the device was revoked).
  3. Sender `OfflineWallet`.
  4. Sender `Device`.
  5. `OfflineAuthorization`.
  6. Second locking idempotency lookup after wallet/device/authorization locks (protects against MySQL `REPEATABLE READ` snapshot misses on concurrent first-time syncs).
- **Replay & Tampering Protection:** `PaymentPacketFingerprint` computes a **SHA-256 hex digest** over `signingPayload + "\n" + signature`, stored in the unique `packet_fingerprint` column. Reusing a `paymentId` with different details or signature is rejected.
- **Double-Entry Recording:** Debits the sender's offline wallet (`balance` and `reservedBalance`), decrements authorization `remainingAmount` (marking `EXHAUSTED` when `0`), credits the receiver's main account, creates a `PaymentTransaction` (`OFF-<UUID>`), and writes paired `DEBIT` (wallet) and `CREDIT` (account) `LedgerEntry` rows in one `@Transactional(rollbackFor = Exception.class)` boundary.
- **Client Confirmation Rule:** `syncService.js` marks a local packet `SETTLED` **only** when the server returns `status === "SUCCESS"` — never merely on HTTP `200`. Failed/rejected packets are preserved locally for auditing and safe retries.

---

## 16. Admin Dashboard

- **Backend (`/api/v1/admin/**`, `ROLE_ADMIN` required):**
  - Default pagination: `page=0`, `size=20`, capped at `MAX_PAGE_SIZE = 100`.
  - Non-transactional mutation wrappers in `AdminService` invoke `@Transactional` domain services first and emit SLF4J `ADMIN_ACTION` audit entries only after the delegated transaction succeeds:
    - `USER_UPDATE`, `USER_DEACTIVATE`, `ACCOUNT_BLOCK`, `ACCOUNT_UNBLOCK`, `ACCOUNT_CLOSE`, `ACCOUNT_FUND`, `AUTHORIZATION_REVOKE`, `DEVICE_REVOKE`.
  - `AuthService` logs `ADMIN_LOGIN_SUCCESS` when an `ADMIN` signs in.
  - Sensitive fields (`passwordHash`, `publicKey`) are excluded from admin summary DTOs.
  - `AdminService.revokeDevice` delegates to `DeviceService.revokeDeviceAsAdmin`, locking the **device owner's** account/wallet/device/authorizations and supporting deactivated owners.
- **Frontend (`Frontend/src/pages/admin/AdminPage.jsx`):**
  - **Live Mode:** 5 tabs (`Overview`, `Users & Accounts`, `Transactions`, `Devices`, `Authorizations`), `Manage User & Account` modal (edit profile, deactivate user, account status controls, funding form), device/authorization revocation, `ConfirmDialog` for every mutation (with irreversible warning for account closure and current/projected balance summary for funding), disabled self-edit-email / self-deactivate / self-block / self-close controls, loading/empty/error states, and manual refresh.
  - **Demo Mode:** Preserves `DemoAdminDashboard` with Recharts visualizations and simulated `DEMO_ADMIN_DATA` without calling live APIs.

---

## 17. API Overview

Base URL: `/api/v1` (all endpoints except `POST /users`, `POST /auth/login`, and `OPTIONS /**` require `Authorization: Bearer <JWT>`).

### Authentication & Users
| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Public | Rate-limited (5/min/IP). Returns RS256 `accessToken` + expiry. |
| `POST` | `/users` | Public | Creates `ACTIVE` user + 1 main account atomically (`201 Created`). |
| `PATCH` | `/users/{id}` | `USER` (self) / `ADMIN` | Updates `fullName`, `email`, and/or `phoneNumber`. |
| `PATCH` | `/users/{Id}/deactivate` | `ADMIN` only | Returns plain-text message; self-deactivation blocked. |

### Main Accounts
| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/accounts` | `USER` (self) / `ADMIN` | Creates account (`201 Created`). |
| `GET` | `/accounts/me` | Authenticated | Returns caller's main account. |
| `GET` | `/accounts/{id}` | Owner / `ADMIN` | Account details (`Id` serialized capitalized). |
| `GET` | `/accounts/number/{accountNumber}` | Owner / `ADMIN` | Lookup by account number. |
| `GET` | `/accounts/{accountId}/balance` | Owner / `ADMIN` | Current balance. |
| `PATCH` | `/accounts/{accountId}/block` | `ADMIN` only | Cannot block own account. |
| `PATCH` | `/accounts/{accountId}/unblock` | `ADMIN` only | Restores `BLOCKED` → `ACTIVE`. |
| `PATCH` | `/accounts/{accountId}/close` | `ADMIN` only | Permanent; cannot close own account. |
| `POST` | `/accounts/fund` | `ADMIN` only | Credits main account. |

### Online Payments
| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/payments` | Sender Owner | Requires `Idempotency-Key` header; rate-limited (10/min/IP). |
| `GET` | `/payments/{transactionId}` | Sender / Receiver / `ADMIN` | Single transaction details. |
| `GET` | `/payments/reference/{reference}` | Sender / Receiver / `ADMIN` | Lookup by reference. |
| `GET` | `/payments/me` | Authenticated | Paginated (`size=20`, `createdAt DESC`). |
| `GET` | `/payments/account/{accountId}` | Owner / `ADMIN` | Paginated (`size=10`, `createdAt DESC`). |

### Offline Wallet
| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/offline-wallet` | Authenticated | Creates offline wallet (`201 Created`). |
| `GET` | `/offline-wallet` | Authenticated | Returns wallet balances, status, and limits. |
| `POST` | `/offline-wallet/load` | Authenticated | Requires `Idempotency-Key`. Moves funds main → wallet. |
| `POST` | `/offline-wallet/withdraw` | Authenticated | Requires `Idempotency-Key`. Moves funds wallet → main. |
| `GET` | `/offline-wallet/transactions` | Authenticated | Wallet transaction list. |
| `GET` | `/offline-wallet/limits` | Authenticated | Returns current & max allowed limits. |
| `PUT` | `/offline-wallet/limits` | Authenticated | Updates `maxBalance` / `maxTransactionAmount`. |

### Devices & Offline Authorizations
| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/devices/register` | Authenticated | Registers ECDSA P-256 JWK public key (`201 Created`). |
| `GET` | `/devices` | Authenticated | Lists caller's devices. |
| `GET` | `/devices/{deviceIdentifier}` | Owner | Single device details. |
| `DELETE` | `/devices/{deviceIdentifier}` | Owner | Revokes device & releases unused authorizations. |
| `GET` | `/devices/{deviceIdentifier}/public-key` | Authenticated | Returns active device public key for offline caching. |
| `POST` | `/offline-authorizations` | Authenticated | Reserves wallet funds for a device until UTC expiry (`201`). |
| `GET` | `/offline-authorizations` | Authenticated | Lists caller's authorizations. |
| `DELETE` | `/offline-authorizations/{authorizationId}` | Owner | Revokes authorization & releases reserved balance. |

### Offline Payment Verification & Sync
| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/offline-payments/verify-signature` | Authenticated | Raw ECDSA P-256 P1363 signature verification check. |
| `POST` | `/offline-payments/verify` | Authenticated | Verifies packet structure, receiver, auth, device, and signature. |
| `POST` | `/offline-payments/sync` | Receiver Owner | Settles signed packet atomically and idempotently. |

### Admin Endpoints (`ROLE_ADMIN`)
| Method | Endpoint | Notes |
| :--- | :--- | :--- |
| `GET` | `/admin/overview` | System KPI counts and aggregate wallet/reserved balances. |
| `GET` | `/admin/users?page=0&size=20` | Paginated `AdminUserSummaryDTO` (max `size=100`). |
| `GET` | `/admin/users/{userId}` | `UserProfileResponse`. |
| `PATCH` | `/admin/users/{userId}` | Update profile + `USER_UPDATE` audit log. |
| `PATCH` | `/admin/users/{userId}/deactivate` | Plain-text response + `USER_DEACTIVATE` audit log. |
| `GET` | `/admin/accounts/{accountId}` | `AccountCreateResponseDTO`. |
| `PATCH` | `/admin/accounts/{accountId}/block` | Blocks account (no self-block) + `ACCOUNT_BLOCK`. |
| `PATCH` | `/admin/accounts/{accountId}/unblock` | Unblocks account + `ACCOUNT_UNBLOCK`. |
| `PATCH` | `/admin/accounts/{accountId}/close` | Permanently closes account (no self-close) + `ACCOUNT_CLOSE`. |
| `POST` | `/admin/accounts/fund` | Funds account + `ACCOUNT_FUND`. |
| `GET` | `/admin/transactions?page=0&size=20` | Paginated `AdminTransactionSummaryDTO`. |
| `GET` | `/admin/devices?page=0&size=20` | Paginated `AdminDeviceSummaryDTO` (no public keys). |
| `DELETE` | `/admin/devices/{deviceIdentifier}` | Owner-locked revocation + `DEVICE_REVOKE`. |
| `GET` | `/admin/authorizations?page=0&size=20` | Paginated `AdminAuthorizationSummaryDTO`. |
| `DELETE` | `/admin/authorizations/{authorizationId}` | Revokes authorization + `AUTHORIZATION_REVOKE`. |

---

## 18. Installation Prerequisites

- **Java JDK:** Version **25** (configured in `backend/OfflinePay/pom.xml`)
- **MySQL Server:** 8.x running on `localhost:3306`
- **Node.js & npm:** Compatible with Vite 6 and React 19
- **OpenSSL** (or Java `keytool` / script) to generate local RS256 JWT keys (Base64 PKCS#8 private key and X.509 public key)
- **Modern browser** supporting Web Crypto API and IndexedDB over `localhost` or `HTTPS`

---

## 19. MySQL Database Setup

Create the primary database (and optional test database for `application-test.properties`):

```sql
CREATE DATABASE IF NOT EXISTS offlinepay
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS offlinepay_test
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

Hibernate uses `spring.jpa.hibernate.ddl-auto=update` for `offlinepay` and `create-drop` for `offlinepay_test`, so tables are created automatically on startup.

---

## 20. Backend Setup and Execution

### 1. Generate Local RS256 JWT Keys (One-Time)

`JwtKeyConfig` reads Base64-encoded single-line DER keys (without PEM headers/footers) from:
- `${user.home}/.offlinepay/keys/private_key.b64` (PKCS#8)
- `${user.home}/.offlinepay/keys/public_key.b64` (X.509)

Example using OpenSSL (keep generated private keys outside the repository and never commit them):

```bash
mkdir -p ~/.offlinepay/keys
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -outform DER -out /tmp/private_key.der
openssl rsa -in /tmp/private_key.der -inform DER -pubout -outform DER -out /tmp/public_key.der
base64 -w 0 /tmp/private_key.der > ~/.offlinepay/keys/private_key.b64
base64 -w 0 /tmp/public_key.der > ~/.offlinepay/keys/public_key.b64
rm -f /tmp/private_key.der /tmp/public_key.der
```

### 2. Set `DB_PASSWORD` and Start Spring Boot

**Windows PowerShell:**
```powershell
cd backend\OfflinePay
$env:DB_PASSWORD = "<your-mysql-password>"
.\mvnw.cmd spring-boot:run
```

**macOS / Linux:**
```bash
cd backend/OfflinePay
export DB_PASSWORD="<your-mysql-password>"
./mvnw spring-boot:run
```

The backend binds to `0.0.0.0:8080` (`server.address=0.0.0.0` in `application.properties`).

---

## 21. Frontend Setup and Execution

```powershell
cd Frontend
Copy-Item .env.example .env   # On Linux/macOS: cp .env.example .env
npm install
npm run dev
```

*(On Windows PowerShell environments where `npm.ps1` is blocked by execution policy, use `npm.cmd` instead of `npm`.)*

- Development server: `http://localhost:5173`
- Production build: `npm run build` (outputs to `Frontend/dist/`)
- Production preview: `npm run preview` (default port `4173`, allowed by backend CORS)

---

## 22. Environment Configuration

### Backend (`backend/OfflinePay/src/main/resources/application.properties`)

| Property | Default / Value | Description |
| :--- | :--- | :--- |
| `spring.datasource.url` | `jdbc:mysql://localhost:3306/offlinepay` | MySQL JDBC connection URL |
| `spring.datasource.username` | `root` | Database username |
| `spring.datasource.password` | `${DB_PASSWORD}` | Required environment variable (no default) |
| `spring.jpa.hibernate.ddl-auto` | `update` | Schema lifecycle (`create-drop` in test properties) |
| `app.jwt.private-key-path` | `${user.home}/.offlinepay/keys/private_key.b64` | Base64 PKCS#8 RSA private key |
| `app.jwt.public-key-path` | `${user.home}/.offlinepay/keys/public_key.b64` | Base64 X.509 RSA public key |
| `app.jwt.expiration` | `900000` | JWT TTL in milliseconds (15 minutes) |
| `offline.wallet.max-balance` | `5000.00` | Standard user max offline wallet balance |
| `offline.wallet.max-transaction` | `1000.00` | Standard user max offline transaction amount |
| `offline.wallet.admin-max-balance` | `20000.00` | Admin max offline wallet balance |
| `offline.wallet.admin-max-transaction` | `5000.00` | Admin max offline transaction amount |
| `server.address` | `0.0.0.0` | Bind address (port defaults to `8080`) |

### Frontend (`Frontend/.env.example`)

| Variable | Example | Description |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `http://localhost:8080/api/v1` | Backend API base URL when `VITE_USE_DEV_PROXY=false` |
| `VITE_USE_DEV_PROXY` | `false` | When `true`, sends requests to `/api/v1` via Vite's dev proxy (`http://localhost:8080`) |

---

## 23. Testing Instructions

### Backend Test Classes
Located under `backend/OfflinePay/src/test/java/`:
- `OfflinePayApplicationTests` (Spring context load — requires running MySQL and `DB_PASSWORD`)
- `Controller/AdminControllerSecurityTest` (WebMvc security checks)
- `Controller/GlobalExceptionHandlerSecurityTest` (`403` / `404` / `409` JSON handlers)
- `DTO/response/OfflineWalletResponseDTOTest`
- `Backend/OfflineWalletServiceTest`
- `Service/UserServiceTest`
- `Service/AccountServiceTest`
- `Service/PaymentServiceTest`
- `Service/DeviceServiceTest`
- `Service/OfflineAuthorizationServiceTest`
- `Service/OfflinePaymentSyncServiceTest`
- `Service/AdminServiceTest`

Run unit/security tests (or full suite when MySQL is running):

```powershell
# Full suite (requires MySQL + DB_PASSWORD)
cd backend\OfflinePay
$env:DB_PASSWORD = "<your-mysql-password>"
.\mvnw.cmd test

# Focused unit/security test example
.\mvnw.cmd test -Dtest=AdminServiceTest,AdminControllerSecurityTest
```

### Frontend Build Verification

```powershell
cd Frontend
npm run build
```

(Use `npm.cmd` if PowerShell blocks `npm.ps1`.) There is currently no automated frontend unit/E2E test runner configured in `Frontend/package.json`.

---

## 24. Security Considerations

- **RS256 Asymmetric JWTs:** Signing keys live outside the repository under `~/.offlinepay/keys/`. Tokens expire after 15 minutes (`900000` ms).
- **Non-Extractable Browser Keys:** Private device keys are created with `extractable: false` and kept only in IndexedDB. Only public JWKs are sent to the backend.
- **Database-Backed Authorization:** Service-layer checks verify the caller's live database role and `ACTIVE` status rather than trusting JWT claims alone.
- **Ownership Before Idempotency:** Online payments verify sender account ownership before querying idempotency keys to avoid leaking or colliding with other users' transactions.
- **Canonical Lock Ordering & Fingerprinting:** Offline sync prevents deadlocks, replay attacks, and payload tampering using ordered pessimistic locks and SHA-256 `packet_fingerprint` uniqueness.
- **Rate Limiting Caveat:** `InMemoryRateLimitFilter` is single-instance only and relies on `request.getRemoteAddr()` (not proxy-forwarded headers).
- **Audit Logging Caveat:** `SecurityAuditService` writes audit events via SLF4J logs only; logs are not persisted in a tamper-evident database table.
- **JWT Storage Trade-off:** The frontend stores the JWT in `localStorage` or `sessionStorage` (`axiosClient.js`), which is readable by JavaScript in the event of an XSS vulnerability.
- **Dev Config Defaults:** `application.properties` currently enables `spring.jpa.show-sql=true` and `TRACE` logging on `RequestMappingHandlerMapping`, and `DeviceSignatureVerifier.java` prints signature diagnostic lines to `System.out`. These should be hardened before any shared or deployed environment.

---

## 25. Offline Payment Limitations

1. **Double-Spending on Compromised Browser Devices:** Offline double-spending **cannot be completely prevented** when a sender controls or compromises their own browser/device environment. Without a hardware Secure Element, Trusted Execution Environment (TEE), or physical tamper-resistant smart card, a malicious sender can sign multiple conflicting offline payment packets exceeding their reserved balance while disconnected. The backend catches conflicts and rejects excess packets at settlement time (using pessimistic locks, remaining authorization amount, and `packet_fingerprint`), leaving later receivers exposed to settlement failure until synced.
2. **Pre-Cached Public Keys Required:** Offline verification on the receiver device requires the sender's active public key to have been fetched and cached locally beforehand.
3. **Browser Storage Volatility:** Clearing browser data, switching browsers/profiles, or losing the device permanently destroys non-extractable private keys and unsynced local pending packets.
4. **No Real Banking / UPI Integration:** Balances are simulated entries in MySQL; there is no NPCI/UPI rail, bank settlement, KYC, or regulatory compliance.
5. **Clock Skew Sensitivity:** Packet and authorization expiry checks rely on client and server timestamps (`expiresAt` in epoch ms on packets, UTC `LocalDateTime` on authorizations).
6. **Single-Currency Prototype:** Offline packet verification accepts `"INR"` only (`OfflinePaymentVerificationService.java`).

---

## 26. Future Improvements

- Hardware-backed key storage (WebAuthn / Android Keystore / Secure Enclave / TEE) to reduce offline double-spend and cloning risk.
- Persistent, tamper-evident database audit log table replacing SLF4J-only `SecurityAuditService` output.
- Distributed rate limiting (e.g., Redis) and reverse-proxy IP handling (`ForwardedHeaderFilter`).
- Token revocation / refresh token flow and `HttpOnly` cookie session options to mitigate XSS token exposure.
- Standardized DTO JSON naming (resolving capitalized `Id` and `Status_code` fields) and Spring `VIA_DTO` / `PagedModel` pagination configuration.
- Cleanup of legacy unused frontend files, duplicate `spring-boot-starter-validation` dependency in `pom.xml`, `com/OfflinPay.zip`, and `System.out.println` diagnostics in `DeviceSignatureVerifier.java`.
- Automated frontend unit/E2E test suite (e.g., Vitest + Playwright) and CI pipeline with containerized MySQL integration tests.
- Code-splitting in Vite to eliminate the >900 kB production bundle chunk warning.
- Complete live-backend deployment hardening (remove `TRACE` mapping logs, restrict `show-sql`, add HTTPS/TLS configuration).

---

## 27. Project Status

| Phase / Module | Status | Notes |
| :--- | :--- | :--- |
| Core Backend (Users, Accounts, Online Payments, Wallet, Devices, Authorizations, Sync) | **Implemented** | Verified in source; offline ₹200 QR payment flow previously verified end-to-end. |
| Option A (Immediate `ACTIVE` user + auto main account on registration) | **Implemented & Runtime-Verified** | Verified via unit tests and live backend registration/login/account flow. |
| Phase 1 (Read-Only Admin Dashboard) | **Implemented & Partially Live-Verified** | Unauth (`401`) and `USER` (`403`) checks verified live; SQL baseline collected. |
| Phase 2A (Backend Ownership Security Fixes) | **Implemented & Live-Verified** | Unauth (`401`), own-account (`200`), and cross-account (`403`) live checks passed. |
| Phase 2B (Admin Management APIs & SLF4J Audit Logging) | **Implemented & Unit-Tested** | Live unauth (`401`) and `USER` (`403`) checks passed; live `ADMIN` mutation smoke tests and log inspection remain manual. |
| Phase 2C (Frontend Admin Management UI) | **Implemented & Build-Verified** | Production build (`vite build`) passes with exit code `0`. Live browser smoke-testing with an `ADMIN` account (both Live & Demo modes) remains pending manual verification. |
| Documentation (`README.md`) | **Completed** | Initial comprehensive root README based on current source code. |
| `OfflinePayApplicationTests` (MySQL context test) | **Environment-Dependent** | Requires running MySQL (`offlinepay`) and `DB_PASSWORD`. |
| Automated Frontend Tests | **Not Implemented** | No test runner configured in `Frontend/package.json`. |
| Production Hardening & Real Payment Rails | **Planned / Out of Scope** | Prototype only. |

---

## 28. License

No `LICENSE` file is currently present in the repository root, and `backend/OfflinePay/pom.xml` contains an empty `<license/>` element. All rights are retained by the repository author until an explicit open-source or proprietary license is added.
