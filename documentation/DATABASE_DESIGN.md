# OfflinePay — Database Design

OfflinePay uses **MySQL 8.x** with **Spring Data JPA / Hibernate** (`spring.jpa.hibernate.ddl-auto=update` in `application.properties`; `create-drop` in `application-test.properties`).

All tables, columns, relationships, enums, and constraints below are verified directly against the JPA entity classes under `backend/OfflinePay/src/main/java/com/OfflinPay/Entity/`.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o| Accounts : "owns (1:1)"
    users ||--o{ devices : "registers (1:N)"
    Accounts ||--o| offline_wallets : "links (1:1)"
    offline_wallets ||--o{ offline_wallet_transactions : "records (1:N)"
    offline_wallets ||--o{ offline_authorizations : "reserves (1:N)"
    devices ||--o{ offline_authorizations : "bound to (1:N)"
    Accounts ||--o{ payment_transactions : "sends (1:N)"
    Accounts ||--o{ payment_transactions : "receives (1:N)"
    payment_transactions ||--o{ LedgerEntry : "posts (1:N)"
    offline_wallet_transactions ||--o{ LedgerEntry : "posts (1:N)"
    Accounts ||--o{ LedgerEntry : "account entry (1:N)"
    offline_wallets ||--o{ LedgerEntry : "wallet entry (1:N)"
```

Full attribute-level ER diagram source: [database-er.mmd](./diagrams/database-er.mmd).

---

## 2. Table Summary

| Entity Class | MySQL Table Name | Primary Key | Primary Purpose |
| :--- | :--- | :--- | :--- |
| `User` | `users` | `id` (`BIGINT IDENTITY`) | Registered users, credentials, status, and role. |
| `Account` | `Accounts` | `Id` (`BIGINT IDENTITY`) | Primary monetary account owned by a user. |
| `OfflineWallet` | `offline_wallets` | `id` (`BIGINT IDENTITY`) | Dedicated offline spending wallet linked to an account. |
| `OfflineWalletTransaction` | `offline_wallet_transactions` | `id` (`BIGINT IDENTITY`) | Wallet load/withdrawal transaction log with per-wallet idempotency. |
| `Device` | `devices` | `id` (`BIGINT IDENTITY`) | Registered user devices and ECDSA P-256 public JWKs. |
| `OfflineAuthorization` | `offline_authorizations` | `id` (`BIGINT IDENTITY`) | Time-limited, device-bound reserved spending authorizations. |
| `PaymentTransaction` | `payment_transactions` | `Id` (`BIGINT IDENTITY`) | Online and settled offline account-to-account payments. |
| `LedgerEntry` | `LedgerEntry` | `Id` (`BIGINT IDENTITY`) | Double-entry `DEBIT` / `CREDIT` ledger records. |

> **Table-name casing note:** `Accounts` and `LedgerEntry` use mixed case as declared in `@Table(name = ...)` while the other six tables use lowercase snake_case. On case-sensitive Linux MySQL installations, always reference the exact declared casing.

---

## 3. Detailed Table Specifications

### 3.1 `users` (`User.java`)

| Column | Java Field / Type | Constraints & Notes |
| :--- | :--- | :--- |
| `id` | `id` (`Long`) | PK, `GenerationType.IDENTITY` |
| `full_name` / `fullName` | `fullName` (`String`) | `NOT NULL`, `length = 100` |
| `email` | `email` (`String`) | `NOT NULL`, `UNIQUE` |
| `phone_number` / `phoneNumber` | `phoneNumber` (`String`) | `NOT NULL`, `UNIQUE` |
| `password_hash` / `passwordHash` | `passwordHash` (`String`) | `NOT NULL`, `length = 255` (BCrypt hash) |
| `status` | `status` (`UserStatus`) | `NOT NULL`, `EnumType.STRING`. Entity field default is `PENDING`; `UserService.mapToEntity()` sets `ACTIVE` on registration. |
| `role` | `role` (`UserRole`) | `NOT NULL`, `EnumType.STRING`, default `USER` |
| `created_at` / `createdAt` | `createdAt` (`LocalDateTime`) | `NOT NULL` (JVM default clock via `LocalDateTime.now()`) |

**Relationship:** `@OneToOne(mappedBy = "user")` → `Account` (inverse side).

---

### 3.2 `Accounts` (`Account.java`)

| Column | Java Field / Type | Constraints & Notes |
| :--- | :--- | :--- |
| `Id` | `Id` (`Long`) | PK, `GenerationType.IDENTITY` |
| `accountNumber` | `accountNumber` (`String`) | `NOT NULL`, `UNIQUE` |
| `balance` | `balance` (`BigDecimal`) | `NOT NULL`, `precision = 19, scale = 2`, default `0` |
| `status` | `status` (`AccountStatus`) | `NOT NULL`, `EnumType.STRING`, default `ACTIVE` |
| `createdAt` | `createdAt` (`LocalDateTime`) | `NOT NULL` |
| `user_id` | `user` (`User`) | `NOT NULL`, `UNIQUE` FK → `users.id` (`@OneToOne`) |

---

### 3.3 `offline_wallets` (`OfflineWallet.java`)

| Column | Java Field / Type | Constraints & Notes |
| :--- | :--- | :--- |
| `id` | `id` (`Long`) | PK, `GenerationType.IDENTITY` |
| `account_id` | `account` (`Account`) | `NOT NULL`, `UNIQUE` FK → `Accounts.Id` (`@OneToOne(LAZY)`) |
| `balance` | `balance` (`BigDecimal`) | `NOT NULL`, `precision = 19, scale = 2`, default `0` |
| `reservedBalance` | `reservedBalance` (`BigDecimal`) | `NOT NULL`, `precision = 19, scale = 2`, default `0` |
| `maxBalance` | `maxBalance` (`BigDecimal`) | `NOT NULL`, `precision = 19, scale = 2`, default `5000.00` |
| `maxTransactionAmount` | `maxTransactionAmount` (`BigDecimal`) | `NOT NULL`, `precision = 19, scale = 2`, default `1000.00` |
| `status` | `status` (`OfflineWalletStatus`) | `NOT NULL`, `EnumType.STRING`, default `ACTIVE` |
| `createdAt` | `createdAt` (`LocalDateTime`) | `NOT NULL`, `updatable = false` (`@PrePersist`) |
| `updatedAt` | `updatedAt` (`LocalDateTime`) | `NOT NULL` (`@PrePersist` / `@PreUpdate`) |

**Derived field (not stored):** `getAvailableBalance()` is `@Transient` and computes `balance.subtract(reservedBalance)`.  
**Invariant enforced in services & DTOs:** `0 <= reservedBalance <= balance`.

---

### 3.4 `offline_wallet_transactions` (`OfflineWalletTransaction.java`)

| Column | Java Field / Type | Constraints & Notes |
| :--- | :--- | :--- |
| `id` | `id` (`Long`) | PK, `GenerationType.IDENTITY` |
| `offline_wallet_id` | `offlineWallet` (`OfflineWallet`) | `NOT NULL` FK → `offline_wallets.id` (`@ManyToOne(LAZY)`) |
| `transactionType` | `transactionType` (`OfflineWalletTransactionType`) | `NOT NULL`, `EnumType.STRING` |
| `amount` | `amount` (`BigDecimal`) | `NOT NULL`, `precision = 19, scale = 2` |
| `status` | `status` (`OfflineWalletTransactionStatus`) | `NOT NULL`, `EnumType.STRING` |
| `reference` | `reference` (`String`) | `NOT NULL`, `UNIQUE` |
| `idempotency_key` | `idempotencyKey` (`String`) | `length = 100`, composite unique with `offline_wallet_id` (`uk_wallet_idempotency`) |
| `createdAt` | `createdAt` (`LocalDateTime`) | `NOT NULL`, `updatable = false` (`@PrePersist`) |

**Unique Constraint:** `uk_wallet_idempotency` on `(offline_wallet_id, idempotency_key)`.

---

### 3.5 `devices` (`Device.java`)

| Column | Java Field / Type | Constraints & Notes |
| :--- | :--- | :--- |
| `id` | `id` (`Long`) | PK, `GenerationType.IDENTITY` |
| `device_identifier` | `deviceIdentifier` (`String`) | `NOT NULL`, `UNIQUE` (`uk_device_identifier`), `updatable = false`, `length = 100` |
| `user_id` | `user` (`User`) | `NOT NULL` FK → `users.id` (`@ManyToOne(LAZY)`) |
| `public_key` | `publicKey` (`String`) | `NOT NULL`, `columnDefinition = "TEXT"` (ECDSA P-256 public JWK JSON) |
| `deviceName` | `deviceName` (`String`) | `NOT NULL`, `length = 100` |
| `status` | `status` (`DeviceStatus`) | `NOT NULL`, `EnumType.STRING`, default `ACTIVE` |
| `registeredAt` | `registeredAt` (`LocalDateTime`) | `NOT NULL`, `updatable = false` (`@PrePersist`) |
| `updatedAt` | `updatedAt` (`LocalDateTime`) | `NOT NULL` (`@PrePersist` / `@PreUpdate`) |

---

### 3.6 `offline_authorizations` (`OfflineAuthorization.java`)

| Column | Java Field / Type | Constraints & Notes |
| :--- | :--- | :--- |
| `id` | `id` (`Long`) | PK, `GenerationType.IDENTITY` |
| `authorizationId` | `authorizationId` (`String`) | `NOT NULL`, `UNIQUE`, `updatable = false` (UUID string) |
| `offline_wallet_id` | `offlineWallet` (`OfflineWallet`) | `NOT NULL` FK → `offline_wallets.id` (`@ManyToOne(LAZY)`) |
| `device_id` | `device` (`Device`) | Nullable FK → `devices.id` (`@ManyToOne(LAZY)`) |
| `authorizedAmount` | `authorizedAmount` (`BigDecimal`) | `NOT NULL`, `precision = 19, scale = 2` |
| `remainingAmount` | `remainingAmount` (`BigDecimal`) | `NOT NULL`, `precision = 19, scale = 2` |
| `status` | `status` (`OfflineAuthorizationStatus`) | `NOT NULL`, `EnumType.STRING`, default `ACTIVE` |
| `createdAt` | `createdAt` (`LocalDateTime`) | `NOT NULL`, `updatable = false` (UTC via `ZoneOffset.UTC`) |
| `expiresAt` | `expiresAt` (`LocalDateTime`) | `NOT NULL` (UTC) |
| `updatedAt` | `updatedAt` (`LocalDateTime`) | `NOT NULL` (UTC) |

---

### 3.7 `payment_transactions` (`PaymentTransaction.java`)

| Column | Java Field / Type | Constraints & Notes |
| :--- | :--- | :--- |
| `Id` | `Id` (`Long`) | PK, `GenerationType.IDENTITY` |
| `transactionReference` | `transactionReference` (`String`) | `NOT NULL`, `UNIQUE` (offline settlements use `OFF-<UUID>`) |
| `sender_account_id` | `senderAccount` (`Account`) | `NOT NULL` FK → `Accounts.Id` (`@ManyToOne`) |
| `receiver_account_id` | `receiverAccount` (`Account`) | `NOT NULL` FK → `Accounts.Id` (`@ManyToOne`) |
| `amount` | `amount` (`BigDecimal`) | `NOT NULL`, `precision = 19, scale = 2` |
| `status` | `status` (`TransactionStatus`) | `NOT NULL`, `EnumType.STRING`, default `PENDING` |
| `createdAt` | `createdAt` (`LocalDateTime`) | `NOT NULL`, `updatable = false` (`@PrePersist`) |
| `completedAt` | `completedAt` (`LocalDateTime`) | Nullable |
| `failureReason` | `failureReason` (`String`) | Nullable |
| `idempotency_key` | `idempotencyKey` (`String`) | `UNIQUE`, `length = 100` (for offline sync, stores `packet.paymentId`) |
| `packet_fingerprint` | `packetFingerprint` (`String`) | `UNIQUE`, `length = 64` (SHA-256 hex digest of signing payload + signature) |

---

### 3.8 `LedgerEntry` (`LedgerEntry.java`)

| Column | Java Field / Type | Constraints & Notes |
| :--- | :--- | :--- |
| `Id` | `Id` (`Long`) | PK, `GenerationType.IDENTITY` |
| `payment_transaction_id` | `paymentTransaction` (`PaymentTransaction`) | Nullable FK → `payment_transactions.Id` (`@ManyToOne(LAZY)`) |
| `offline_wallet_transaction_id` | `offlineWalletTransaction` (`OfflineWalletTransaction`) | Nullable FK → `offline_wallet_transactions.id` (`@ManyToOne(LAZY)`) |
| `account_id` | `account` (`Account`) | Nullable FK → `Accounts.Id` (`@ManyToOne(LAZY)`) |
| `offline_wallet_id` | `offlineWallet` (`OfflineWallet`) | Nullable FK → `offline_wallets.id` (`@ManyToOne(LAZY)`) |
| `entryType` | `entryType` (`EntryType`) | `NOT NULL`, `EnumType.STRING` |
| `amount` | `amount` (`BigDecimal`) | `NOT NULL`, `precision = 19, scale = 2` |
| `createdAt` | `createdAt` (`LocalDateTime`) | `NOT NULL`, `updatable = false` (`@PrePersist`) |

> **Design note:** Each ledger row links either to a `PaymentTransaction` (online transfer or offline settlement) or to an `OfflineWalletTransaction` (load/withdraw), and identifies either a main `Account` or an `OfflineWallet` as the financial side of the entry. During offline settlement, `DEBIT` points to the sender's `offline_wallet_id` and `CREDIT` points to the receiver's `account_id`.

---

## 4. Enum Reference

| Enum Class | Values |
| :--- | :--- |
| `UserStatus` | `PENDING`, `ACTIVE`, `DEACTIVATED`, `SUSPENDED` |
| `UserRole` | `USER`, `ADMIN` |
| `AccountStatus` | `ACTIVE`, `BLOCKED`, `CLOSED` |
| `DeviceStatus` | `ACTIVE`, `REVOKED`, `BLOCKED` |
| `OfflineWalletStatus` | `ACTIVE`, `BLOCKED`, `CLOSED` |
| `OfflineWalletTransactionType` | `LOAD`, `WITHDRAW`, `PAYMENT` |
| `OfflineWalletTransactionStatus` | `SUCCESS`, `FAILED`, `PENDING` |
| `OfflineAuthorizationStatus` | `ACTIVE`, `EXPIRED`, `REVOKED`, `EXHAUSTED` |
| `TransactionStatus` | `PENDING`, `SUCCESS`, `FAILED` |
| `EntryType` | `DEBIT`, `CREDIT` |

---

## 5. Timestamp & Schema Notes

- **Mixed timezones:** `OfflineAuthorization` explicitly stores `createdAt`, `expiresAt`, and `updatedAt` in UTC (`LocalDateTime.now(ZoneOffset.UTC)`). Other entities (`User`, `Account`, `OfflineWallet`, `OfflineWalletTransaction`, `Device`, `PaymentTransaction`, `LedgerEntry`) use `LocalDateTime.now()` (JVM default timezone).
- **No explicit secondary `@Index` annotations** are declared beyond primary keys, foreign keys, and unique constraints.
- **No Flyway/Liquibase migrations** exist; schema creation and evolution rely on Hibernate `ddl-auto`.
- **No database audit-log table:** Security and admin audit events are written via SLF4J (`SecurityAuditService`), not persisted in MySQL.
