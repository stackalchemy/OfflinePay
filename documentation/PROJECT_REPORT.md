# OfflinePay — Offline-First Digital Wallet & QR Payment System
## Final-Year Engineering Project Report (Draft)

---

## 1. Title Page

- **Project Title:** OfflinePay — Offline-First Digital Wallet & QR Payment System
- **Degree / Program:** `<Degree Name, e.g., B.E. / B.Tech in Computer Science & Engineering>`
- **Academic Year:** `<Academic Year>`
- **Institution:** `<College / University Name>`
- **Department:** `<Department Name>`
- **Submitted By:**
  - `<Student Name 1>` — `<Roll / Registration Number>`
  - `<Student Name 2>` — `<Roll / Registration Number>` *(remove/add rows as applicable)*
- **Project Supervisor / Guide:** `<Supervisor Name & Designation>`
- **Date of Submission:** `<Submission Date>`

---

## 2. Certificate *(Placeholder)*

> *Insert official institutional certificate signed by the Project Supervisor, Head of Department, and Principal/Dean.*

This is to certify that the project titled **"OfflinePay — Offline-First Digital Wallet & QR Payment System"** is a bona fide work carried out by **`<Student Name(s)>`** (`<Roll Number(s)>`) in partial fulfillment of the requirements for the award of **`<Degree Name>`** from **`<University / Institution Name>`** during the academic year **`<Academic Year>`**.

| Supervisor Signature | Head of Department | External Examiner |
| :--- | :--- | :--- |
| `<Name & Date>` | `<Name & Date>` | `<Name & Date>` |

---

## 3. Declaration *(Placeholder)*

> *Insert student declaration required by your institution.*

I/We hereby declare that this project report titled **"OfflinePay — Offline-First Digital Wallet & QR Payment System"** submitted to **`<Institution Name>`** is an original work carried out under the guidance of **`<Supervisor Name>`**, and that all sources, libraries, and frameworks used have been acknowledged appropriately.

- Student Signature(s): `<Name, Roll No., Date>`

---

## 4. Acknowledgement *(Placeholder)*

I/We express sincere gratitude to **`<Supervisor Name>`** for technical guidance and constructive feedback throughout the development of OfflinePay. I/We also thank **`<HOD Name>`**, faculty members of **`<Department Name>`**, and **`<Institution Name>`** for providing the academic environment and resources needed to complete this prototype.

---

## 5. Abstract

Digital payment systems predominantly rely on continuous internet connectivity to authenticate users, validate balances, and settle transfers. In regions or situations with intermittent connectivity, online-only payment flows fail. **OfflinePay** is an educational, offline-first digital wallet and QR-based payment prototype built with **Spring Boot 4.2.0**, **MySQL 8.x**, **React 19**, **Vite 6**, **IndexedDB**, **Service Workers**, and the **Web Crypto API**.

The system pairs pre-funded, capped offline wallets with device-bound, time-limited spending authorizations that reserve funds ahead of time. Devices generate **ECDSA P-256** key pairs locally in the browser (keeping private keys non-extractable inside IndexedDB) and register only public JWKs with the backend. While offline, a sender signs a deterministic JSON payment packet (v1, **INR**) and presents it as a QR code; a receiver scans and verifies the signature locally against a pre-cached active sender public key and stores the pending packet in IndexedDB. Upon reconnection, the receiver manually triggers synchronization, and the backend re-verifies the packet under canonical pessimistic locks, prevents replay via `paymentId` idempotency and a SHA-256 `packet_fingerprint`, settles balances atomically, and records double-entry `LedgerEntry` rows. The platform also includes RS256 JWT authentication, service-layer ownership checks, in-memory rate limiting, SLF4J audit logging, and a live Admin Management Console with an isolated Demo Mode.

OfflinePay is strictly a simulation — not a banking or UPI-integrated system — and transparently documents why browser-based offline payments cannot guarantee complete double-spend prevention on a compromised device.

---

## 6. Table of Contents *(Placeholder)*

*Generate page numbers using your word processor or PDF exporter after final formatting.*

1. Title Page
2. Certificate
3. Declaration
4. Acknowledgement
5. Abstract
6. Table of Contents
7. Introduction
8. Problem Statement
9. Objectives
10. Existing System
11. Proposed System
12. Literature and Technology Overview
13. Requirements Analysis
14. Functional Requirements
15. Non-Functional Requirements
16. System Architecture
17. Database Design
18. Module Descriptions
19. Implementation Details
20. Security Mechanisms
21. Offline Payment Workflow
22. Testing and Results
23. Limitations
24. Future Scope
25. Conclusion
26. References

---

## 7. Introduction

Modern cashless transactions depend on real-time communication with centralized payment servers. While highly reliable in urban areas with stable broadband or cellular coverage, online-only workflows break down during travel, disasters, rural dead zones, or temporary ISP outages. OfflinePay investigates how standard web cryptography (`ECDSA P-256`), browser persistence (`IndexedDB`), portable data exchange (`QR codes`), and strict server-side transactional settlement can work together to demonstrate deferred-settlement offline payments in a web application.

---

## 8. Problem Statement

When either the payer or payee lacks internet connectivity, real-time account balance verification and settlement cannot occur. This creates the challenge of enabling peer-to-peer payment packet exchange offline while preserving:

- Cryptographic authenticity of payment instructions.
- Bounded financial exposure via pre-funded, capped, and reserved authorizations.
- Idempotent, deadlock-free, and tamper-resistant deferred settlement upon reconnection.
- Strict server-side ownership, role-based access control, and administrative oversight.

---

## 9. Objectives

1. Design and build a Spring Boot + MySQL backend supporting users, accounts, online payments, offline wallets, devices, authorizations, settlement, and admin management.
2. Implement an offline-first React 19 frontend utilizing Web Crypto API (`ECDSA P-256`), `IndexedDB` (`OfflinePayDB` v4), QR generation/scanning, and a production Service Worker.
3. Enforce RS256 JWT authentication, database-backed ownership checks, rate limiting, and SLF4J audit logging.
4. Achieve deterministic signing payload parity between JavaScript and Java for reliable offline signing and online verification.
5. Document and evaluate security boundaries, including offline double-spend limitations on compromised devices.

---

## 10. Existing System

Conventional digital wallets and instant-payment systems generally require:
- Live server reachability for every transaction initiation and confirmation.
- Server-hosted session or payment orchestration without client-side offline signing.
- Hardware-coupled solutions (such as NFC smart cards or proprietary SIM/TEE wallets) for true offline value transfer, which are unavailable inside standard web browsers.

---

## 11. Proposed System

OfflinePay models an **account → offline wallet → device-bound authorization → signed QR packet → deferred settlement** pipeline:
- **Immediate Registration (Option A):** Newly registered users become `ACTIVE` immediately and receive one linked main account atomically.
- **Pre-Funded Offline Value:** Users load capped funds (`maxBalance = 5000.00`, `maxTransactionAmount = 1000.00` by default) into an offline wallet and reserve funds under UTC-expiring authorizations tied to a registered device.
- **Browser Cryptography:** Non-extractable `ECDSA P-256` private keys sign canonical v1 payment packets transmitted as QR codes.
- **Safe Deferred Settlement:** Receivers manually trigger settlement once online; the backend enforces canonical pessimistic locks, double idempotency checks, SHA-256 fingerprinting, and double-entry ledger entries.

---

## 12. Literature and Technology Overview

- **Backend:** Java 25, Spring Boot `4.2.0`, Spring Security OAuth2 Resource Server (Nimbus RS256 JWT), Spring Data JPA / Hibernate, Jakarta Bean Validation, Spring Boot Actuator, Maven.
- **Database:** MySQL 8.x (`mysql-connector-j`).
- **Frontend:** React `19.0.0`, Vite `6.1.0`, React Router `7.1.5`, Tailwind CSS `4.3.5`, Axios `1.7.9`, `qrcode` `1.5.4`, `html5-qrcode` `2.3.8`, `recharts` `3.11.3`, `lucide-react` `0.475.0`.
- **Browser Platform Standards:** W3C Web Crypto API (`ECDSA` / `P-256` / `SHA-256`), W3C IndexedDB API, W3C Service Worker API.

---

## 13. Requirements Analysis

- **Hardware (Development):** Standard desktop/laptop running Java 25, MySQL 8.x, and Node.js; webcam or image upload for QR decoding.
- **Software:** Modern browser supporting Web Crypto API and IndexedDB over `localhost` or HTTPS; OpenSSL for generating local RSA JWT key pairs.
- **Operational Scope:** Local prototype environment; no external banking APIs or live payment gateways.

---

## 14. Functional Requirements

1. **User Management:** Register (`ACTIVE` + auto main account), login (RS256 JWT), update profile (self/admin), deactivate user (admin only, no self-deactivation).
2. **Account Management:** Create account (self/admin), read own account/balance (admin reads any), block/unblock/close/fund account (admin only, no self-block/self-close).
3. **Online Payments:** Atomic transfer with mandatory `Idempotency-Key`, strict sender ownership, transaction lookup, paginated history.
4. **Offline Wallet:** Create wallet, load/withdraw with idempotency, inspect transactions, manage limits within server caps.
5. **Device Management:** Register ECDSA P-256 public JWK, list/inspect own devices, fetch active public key for caching, revoke device (owner or admin) with reserved-balance release.
6. **Offline Authorizations:** Reserve funds for an active device until UTC expiry, list, revoke, and automatic 60-second expiry scheduler.
7. **Offline QR Payments & Sync:** Generate/sign v1 packet, render/scan QR, verify locally, store pending/rejected records, manually synchronize receiver packets, reconcile outgoing packets.
8. **Admin Console:** System overview KPIs, paginated listings (users, transactions, devices, authorizations), full management actions with confirmation dialogs, isolated Demo Mode.

---

## 15. Non-Functional Requirements

- **Security:** BCrypt hashing, stateless RS256 JWT, RBAC (`USER`/`ADMIN`), DB-backed ownership checks, non-extractable browser private keys, rate limiting, no sensitive field leaks in admin DTOs.
- **Reliability & Consistency:** `@Transactional(rollbackFor = Exception.class)`, canonical pessimistic lock ordering, unique idempotency keys, SHA-256 `packet_fingerprint`, double-entry `LedgerEntry` posting.
- **Usability:** Responsive Tailwind CSS UI, explicit loading/empty/error states, confirmation dialogs for destructive/financial actions, Demo Mode exploration.
- **Offline Availability:** Production Service Worker caches app shell; IndexedDB stores keys, cached public keys, pending packets, and sync history.

---

## 16. System Architecture

See detailed documentation in [ARCHITECTURE.md](./ARCHITECTURE.md) and diagram [system-architecture.mmd](./diagrams/system-architecture.mmd).

- Three-tier architecture (React SPA → Spring Boot REST API → MySQL) plus offline browser layer (Web Crypto API, IndexedDB, Service Worker, QR).
- Backend enforces layered separation: Controllers → Services → Repositories → Entities/MySQL, with DTO mapping and `@RestControllerAdvice` exception handling.

---

## 17. Database Design

See detailed schema specification in [DATABASE_DESIGN.md](./DATABASE_DESIGN.md) and diagram [database-er.mmd](./diagrams/database-er.mmd).

Eight JPA entities map to eight MySQL tables: `users`, `Accounts`, `offline_wallets`, `offline_wallet_transactions`, `devices`, `offline_authorizations`, `payment_transactions`, and `LedgerEntry`, accompanied by 10 enum types and double-entry ledger associations.

---

## 18. Module Descriptions

1. **Authentication & Security Module:** `SecurityConfig`, `JwtKeyConfig`, `JwtService`, `CustomUserDetails*`, `InMemoryRateLimitFilter`, `AuthService`, `SecurityAuditService`.
2. **User & Account Module:** `UserController`/`UserService`, `AccountController`/`AccountService`.
3. **Online Payment Engine:** `PaymentController`/`PaymentService`.
4. **Offline Wallet Module:** `OfflineWalletController`/`OfflineWalletService`.
5. **Device Identity Module:** `DeviceController`/`DeviceService`, `PublicKeyValidator`, `deviceCrypto.js`.
6. **Offline Authorization Module:** `OfflineAuthorizationController`/`OfflineAuthorizationService`, `OfflineAuthorizationScheduler`.
7. **Verification & Settlement Engine:** `OfflinePaymentController`, `OfflinePaymentVerificationService`, `OfflinePaymentSyncService`, `PaymentSigningPayload`, `DeviceSignatureVerifier`, `PaymentPacketFingerprint`.
8. **Admin Management Module:** `AdminController`/`AdminService` (15 endpoints) + `AdminPage.jsx` (`LiveAdminDashboard` and `DemoAdminDashboard`).
9. **Frontend Offline & Sync Layer:** `paymentPacket.js`, `offlineDb.js`, `qrService.js`, `syncService.js`, `sw.js`.

---

## 19. Implementation Details

- **Base Package & API Prefix:** `com.OfflinPay` serving `/api/v1/**` (see [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)).
- **Deterministic Signing Contract:** Both `paymentPacket.js` and `PaymentSigningPayload.java` serialize identical ordered 9-field v1 JSON signed as raw 64-byte IEEE P1363 ECDSA P-256 Base64 (`88` chars) and verified with Java `SHA256withECDSAinP1363Format`.
- **Canonical Lock Ordering:** Settlement locks `Accounts (ordered by ID) → OfflineWallet → Device → OfflineAuthorization`, with locking idempotency checks both before and after wallet/device/authorization locks.
- **Admin Audit Logging:** `AdminService` delegates mutations to `@Transactional` domain services and records SLF4J `ADMIN_ACTION` entries only after successful completion.

---

## 20. Security Mechanisms

See full analysis in [SECURITY_DOCUMENTATION.md](./SECURITY_DOCUMENTATION.md) and [authentication-flow.mmd](./diagrams/authentication-flow.mmd).

Highlights include BCrypt password hashing, externalized RS256 keys, live DB role/status checks, sender ownership verification prior to idempotency lookup, admin self-deactivation/self-block/self-close protection, rate limiting (5/min login, 10/min payments), public-key validation rejecting private parameter `d`, cached key pinning, and SHA-256 packet fingerprinting.

---

## 21. Offline Payment Workflow

See the complete 17-step workflow in [OFFLINE_PAYMENT_WORKFLOW.md](./OFFLINE_PAYMENT_WORKFLOW.md) and sequence diagrams [payment-sequence.mmd](./diagrams/payment-sequence.mmd) and [offline-sync-sequence.mmd](./diagrams/offline-sync-sequence.mmd).

---

## 22. Testing and Results

See complete verification breakdown in [TESTING_AND_VALIDATION.md](./TESTING_AND_VALIDATION.md).

Summary of verified results:
- **Backend unit & WebMvc security tests:** **65 / 65 passed** (`Failures: 0, Errors: 0`, excluding `OfflinePayApplicationTests` which requires reachable MySQL).
- **Frontend production build:** `npm.cmd --prefix Frontend run build` passed (exit code `0`, `vite v6.4.6`, `6.79s`).
- **Live runtime checks verified:** Option A registration (`201`, `ACTIVE`, 1 main account, login `200`, `/accounts/me` `200`); Phase 2A ownership (`401` unauth, `200` own account, `403` cross-account); Phase 2B admin read route guards (`401` unauth, `403` `USER`).
- **Verified offline happy path:** ₹200.00 offline QR payment flow verified end-to-end.
- **Pending manual checks:** Live `ADMIN` browser smoke-test of Phase 2C UI, live `ADMIN` mutation probes, SLF4J `ADMIN_LOGIN_SUCCESS`/`ADMIN_ACTION` console inspection, and host-level `OfflinePayApplicationTests` execution.

---

## 23. Limitations

See [LIMITATIONS_AND_FUTURE_SCOPE.md](./LIMITATIONS_AND_FUTURE_SCOPE.md). Key limitations include:
- Browser-based offline double-spending cannot be fully prevented on a compromised device without hardware tamper resistance.
- Receivers need pre-cached sender public keys and cannot learn of revocations while offline.
- JWTs reside in Web Storage (`localStorage`/`sessionStorage`).
- Audit logs are SLF4J-only; rate limiting is in-memory/single-node.
- Prototype only — no real banking, UPI, KYC, or regulatory compliance.

---

## 24. Future Scope

Hardware-backed keys (WebAuthn / TEE / Secure Element), persistent database audit logs, `HttpOnly` cookie sessions with refresh/revocation, Redis-backed rate limiting, Flyway/Liquibase migrations, standardized UTC timestamps and DTO naming, automated Testcontainers + Vitest/Playwright suites, code-splitting, and legacy file cleanup.

---

## 25. Conclusion

OfflinePay demonstrates an end-to-end, architecturally coherent approach to offline-first digital wallet payments using standard web technologies and a strongly consistent Spring Boot + MySQL backend. It enforces asymmetric authentication, ownership security, deterministic ECDSA P-256 packet signing, pessimistic locking, idempotent deferred settlement, and administrative management while remaining candid about the inherent security limitations of browser-based offline value exchange.

---

## 26. References

*Add formal citations according to your institution's citation style (IEEE / APA). Official specifications and documentation used by the technologies in this project:*

1. Spring Boot Documentation — `<Insert exact URL / version consulted>`
2. Spring Security & OAuth2 Resource Server Reference — `<Insert exact URL / version consulted>`
3. Spring Data JPA Reference Documentation — `<Insert exact URL / version consulted>`
4. React & Vite Documentation — `<Insert exact URL / version consulted>`
5. W3C Web Cryptography API Specification — `<Insert exact URL / date accessed>`
6. W3C Indexed Database API Specification — `<Insert exact URL / date accessed>`
7. W3C Service Workers Specification — `<Insert exact URL / date accessed>`
8. MySQL 8.0 Reference Manual — `<Insert exact URL / date accessed>`
9. RFC 7519 (JSON Web Token) & RFC 7517 (JSON Web Key) — `<Insert exact URL / date accessed>`
10. FIPS 186-5 (Digital Signature Standard — ECDSA) — `<Insert exact URL / date accessed>`
