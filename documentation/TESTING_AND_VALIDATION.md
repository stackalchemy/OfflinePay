# OfflinePay — Testing and Validation

This document summarizes the actual test suites, build checks, and live verification performed in the OfflinePay workspace, clearly separating **passed**, **partially verified**, **manual/pending**, and **not implemented** items. No test results are fabricated.

---

## 1. Backend Test Inventory (`backend/OfflinePay/src/test/java/`)

| Test Class | Type | Key Behaviors Covered |
| :--- | :--- | :--- |
| `Service/UserServiceTest` | Mockito Unit (12 tests) | Option A `ACTIVE` status + BCrypt hashing + single auto main account creation; duplicate email/phone rejection; account failure propagation; `@Transactional` presence; owner/admin `updateUser`; `ADMIN`-only `deactivateUser`; self-deactivation rejection; missing target `404`. |
| `Service/AccountServiceTest` | Mockito Unit (4 tests) | Owner/admin reads vs. cross-user denial; admin-only block/unblock/close/fund; admin self-block/self-close rejection; `createAccount` self/admin checks while preserving internal overload. |
| `Service/PaymentServiceTest` | Mockito Unit (7 tests) | History scoping & `paymentId` mapping; own-account online payment success; cross-account denial for both `USER` and `ADMIN` **before** idempotency lookup; idempotent retry without double debit; sender/receiver/admin reads vs. third-party denial; account history ownership. |
| `Service/AdminServiceTest` | Mockito Unit (11 tests) | Overview aggregation & empty-DB zero handling; N+1-free user pagination with null account/wallet; safe transaction/device/authorization pagination; audit logs emitted only on success (not on exception); non-read-only class annotation; invalid pagination rejection; sensitive field exclusion. |
| `Service/DeviceServiceTest` | Mockito Unit (7 tests) | Revocation with/without wallet; active-authorization release; duplicate active key reuse; revoked key rejection; `revokeDeviceAsAdmin` canonical owner lock order, inactive owner support, non-admin denial, and invalid reserve rollback exception. |
| `Service/OfflineAuthorizationServiceTest` | Mockito Unit (7 tests) | Device ID mapping; reserve creation & `remainingAmount`; partial revoke release; null-device DTO safety; UTC boundary enforcement under IST clock zone. |
| `Service/OfflinePaymentSyncServiceTest` | Mockito Unit (5 tests) | Idempotent retry even after expiry/exhaustion; reused `paymentId` conflict rejection; atomic settlement balances/auth/ledger entries; verification failure leaves state unchanged; cross-user device rejection. |
| `Backend/OfflineWalletServiceTest` | Unit (3 tests) | Rejects load above `maxBalance`, accepts within limit, rejects above `maxTransactionAmount`. |
| `DTO/response/OfflineWalletResponseDTOTest` | Unit (3 tests) | Available/reserved mapping; rejects negative reserve or reserve exceeding balance. |
| `Controller/AdminControllerSecurityTest` | WebMvc Security (3 tests) | Unauthenticated → `401`, `USER` → `403`, `ADMIN` → `200` across admin endpoints. |
| `Controller/GlobalExceptionHandlerSecurityTest` | WebMvc Security (3 tests) | `AccessDeniedException` → `403` JSON `ErrorResponseDTO` (`Status_code`), `404` and `401` preservation. |
| `OfflinePayApplicationTests` | Spring Boot Integration (1 test) | `contextLoads()` — requires live MySQL `offlinepay` DB and `DB_PASSWORD`. |

Total: **65 unit/WebMvc tests** + **1 DB-dependent context test** (66 total test methods).

---

## 2. Verification Status Matrix

### Passed (Verified)
- **Backend unit & WebMvc security suite (Phase 2B):** **65 / 65 passed** (`Failures: 0, Errors: 0` excluding `OfflinePayApplicationTests`).
- **Frontend production build (Phase 2C):** `npm.cmd --prefix Frontend run build` exited with code **`0`** (`vite v6.4.6`, `✓ built in 6.79s`, 2,386 modules transformed; pre-existing >900 kB bundle chunk warning).
- **Option A registration flow (live runtime):** `POST /api/v1/users` → `201 Created` (`status: ACTIVE`), exactly 1 linked main account (`balance: 0.00`, `status: ACTIVE`), `POST /api/v1/auth/login` → `200 OK`, `GET /api/v1/accounts/me` → `200 OK`.
- **JWT role extraction logic (`AuthContext.jsx`):** Verified against `USER`, `ROLE_USER`, `ADMIN`, `ROLE_ADMIN`, and fallback cases (14/14 Node test cases passed).
- **Phase 2A live `USER` ownership acceptance:** Unauth `GET /accounts/5` → `401`; `USER` `GET /accounts/5` → `200`; `USER` `GET /accounts/3` → `403`; `USER` `GET /accounts/3/balance` → `403`; `USER` `GET /payments/account/3` → `403` (JSON `ErrorResponseDTO`).
- **Phase 2B live admin route protection:** Unauthenticated → `401` and `USER` → `403` on all 7 read `/api/v1/admin/**` GET routes.
- **₹200 offline QR payment flow (end-to-end happy path):** Previously verified end-to-end across key generation, QR packet exchange, verification, and settlement.

### Partially Verified
- **Phase 1 read-only Admin Dashboard:** Unauth (`401`) and `USER` (`403`) verified live and SQL baseline collected on `offlinepay`; live `ADMIN` browser inspection remains manual because `ADMIN` credentials are not requested.
- **Concurrency & locking:** Pessimistic lock queries and double idempotency checks are implemented and unit-tested with mocks; multi-threaded MySQL contention tests have **not** been executed against live MySQL.
- **IndexedDB & offline storage:** Implemented across 9 stores in `OfflinePayDB` v4 and verified via the working offline QR flow; automated cross-browser storage/quota tests are not implemented.

### Awaiting Manual Verification
- Live `ADMIN` GET probes and mutation smoke-tests against `/api/v1/admin/**` (user edit/deactivate, account block/unblock/close/fund, device revocation, authorization revocation).
- Live browser testing of Phase 2C `AdminPage.jsx` in both **Live Mode** and **Demo Mode**.
- Inspection of running backend console logs for `ADMIN_LOGIN_SUCCESS` and `ADMIN_ACTION` SLF4J audit entries.
- Multi-device physical camera QR scan test across separate devices/phones (HTTPS required outside `localhost`).

### Not Implemented / Environment-Blocked
- **`OfflinePayApplicationTests.contextLoads()`:** Errors inside the sandboxed environment with `Communications link failure` because MySQL (`localhost:3306`) is unreachable in Standard Sandbox Mode. Must be run on a host with MySQL running and `DB_PASSWORD` set.
- **Automated MySQL transaction rollback integration test:** Not added (unit tests verify `@Transactional` annotations and exception propagation, not physical MySQL rollback).
- **Automated frontend unit / component / E2E tests:** No test framework (e.g., Vitest, React Testing Library, Playwright) is installed in `Frontend/package.json`.

---

## 3. How to Run Tests Locally

### Backend
```powershell
cd backend\OfflinePay
$env:DB_PASSWORD = "<your-mysql-password>"

# All tests (requires MySQL running for OfflinePayApplicationTests)
.\mvnw.cmd test

# Focused unit & security tests without MySQL
.\mvnw.cmd test -Dtest=UserServiceTest,AccountServiceTest,PaymentServiceTest,AdminServiceTest,AdminControllerSecurityTest,GlobalExceptionHandlerSecurityTest,DeviceServiceTest,OfflineAuthorizationServiceTest,OfflinePaymentSyncServiceTest,OfflineWalletServiceTest,OfflineWalletResponseDTOTest
```

### Frontend Build Check
```powershell
cd Frontend
npm.cmd run build
```

> **Note:** On JDK 25/26 in restricted shells where Mockito dynamic self-attach stalls, pass `-DargLine=-javaagent:<path-to-mockito-core-5.24.0.jar>` to the Maven command.
