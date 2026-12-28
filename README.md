# OfflinePay — Offline-First Digital Wallet & QR Payment System

**OfflinePay** is an offline-first digital wallet and QR-based payment simulation built using Java, Spring Boot, MySQL, and React. It demonstrates how users can exchange digitally signed payment packets without an active internet connection and synchronize transactions with a backend server when connectivity is restored.

The project explores offline payment authorization, device identity, cryptographic signatures, local browser storage, transaction integrity, and deferred settlement.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Problem Statement](#problem-statement)
3. [Key Features](#key-features)
4. [Technology Stack](#technology-stack)
5. [System Architecture](#system-architecture)
6. [How OfflinePay Works](#how-offlinepay-works)
7. [Security Architecture](#security-architecture)
8. [Database Design](#database-design)
9. [Project Structure](#project-structure)
10. [Getting Started](#getting-started)
11. [API Overview](#api-overview)
12. [Testing](#testing)
13. [Limitations](#limitations)
14. [Future Improvements](#future-improvements)
15. [Project Learning Outcomes](#project-learning-outcomes)

---

## 1. Project Overview

Traditional digital payment systems generally require an active internet connection to authorize and process transactions.

OfflinePay explores an alternative approach in which users can exchange payment information locally using QR codes, even when their devices are disconnected from the internet.

The system uses:

- A Spring Boot backend for user, account, wallet, authorization, device, and transaction management.
- MySQL for persistent storage.
- React for the web application.
- IndexedDB for local browser storage.
- Service Workers for offline application availability.
- Web Crypto API for cryptographic key generation and digital signatures.
- QR codes for exchanging signed payment packets.

OfflinePay is an educational payment simulation, not a production banking or UPI replacement.

## 2. Problem Statement

Internet connectivity is not always available. Users may experience network interruptions in remote locations, during travel, or in areas with unreliable connectivity.

OfflinePay demonstrates a way to exchange payment instructions without requiring both devices to contact a central server during the exchange.

The system introduces a reserved offline wallet balance and device-specific authorization. A sender creates a digitally signed payment packet, which a receiver scans and verifies locally.

Transactions are stored locally and submitted to the backend for verification and settlement when connectivity returns.

## 3. Key Features

### User Management
- User registration and account management.
- Password hashing.
- Input validation.
- Centralized exception handling.
- User status management.

### Account Management
- Main account creation.
- Unique account number generation.
- Balance management.
- Account status management.
- Account retrieval APIs.

### Online Payment Engine
- Sender and receiver validation.
- Debit and credit operations.
- Transactional payment processing.
- Pessimistic database locking.
- Idempotency protection.
- Insufficient balance handling.
- Transaction history.
- Ledger entries and rollback handling.

### Application Security
- Spring Security integration.
- Password-based authentication.
- JWT authentication.
- OAuth2 Resource Server integration.
- Role-based authorization.
- USER and ADMIN roles.
- Rate limiting.
- Security auditing.

### Offline Wallet Management
- Dedicated offline wallet for each user.
- Load money from the main account.
- Withdraw money to the main account.
- Available and reserved balance management.
- Wallet transaction history.
- Idempotency for wallet operations.
- Offline spending limits.
- Wallet consistency validation.

### Offline Authorization
- Device-specific offline authorization.
- Authorization expiry.
- Authorization revocation.
- Reserved balance management.
- Spending and transaction limits.
- Automatic release of unused reserved funds when authorization expires or is revoked.

### Device Identity and Cryptography
- Device registration and management.
- Device activation and revocation.
- ECDSA P-256 public-private key pairs.
- Browser-side private key storage.
- Public key registration.
- Digital signature generation.
- Digital signature verification.
- Signed payment packet validation.

### Offline QR Payments
- Unique payment ID generation.
- Structured payment packet creation.
- Payment packet signing.
- QR code generation.
- QR code scanning.
- Receiver-side signature verification.
- Authorization and expiry validation.
- Duplicate payment detection.
- Pending payment storage.

### Browser Offline Capabilities
- Service Worker registration.
- Application shell caching.
- Offline application loading.
- IndexedDB persistence.
- Local device key storage.
- Pending payment storage.
- Received payment storage.
- Connectivity detection.
- Offline transaction history.

### Synchronization and Settlement
- Submission of pending payment packets.
- Backend signature verification.
- Device and authorization validation.
- Expiry and duplicate checks.
- Spending limit validation.
- Deferred transaction settlement.
- Ledger updates.
- Idempotent synchronization.
- Rejection and reconciliation handling.

---

## 4. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React |
| Frontend tooling | Vite |
| Backend | Java |
| Backend framework | Spring Boot |
| Security | Spring Security, JWT |
| Authentication | OAuth2 Resource Server |
| ORM | Spring Data JPA, Hibernate |
| Database | MySQL |
| Cryptography | Web Crypto API |
| Digital signatures | ECDSA P-256 |
| Browser storage | IndexedDB |
| Offline support | Service Workers |
| Payment exchange | QR Codes |
| Build tool | Maven |
| API communication | REST |

---

## 5. System Architecture

OfflinePay follows a modular monolithic backend architecture with a separate React frontend.

```text
                  OFFLINEPAY SYSTEM
                         |
             +-----------+-----------+
             |                       |
       React Frontend          Spring Boot Backend
             |                       |
       +-----+------+          +------+-------+
       |            |          |              |
    Dashboard   Offline      Controllers   Security
                Features          |
       |            |          Services
       |       +----+----+         |
       |       |         |      Repositories
       |    IndexedDB  Web       |
       |              Crypto   MySQL
       |                |
       |             QR Codes
       |
    Service Worker
       |
    Offline App
```

### Main Backend Modules

- User Management
- Account Management
- Payment Management
- Ledger Management
- Offline Wallet Management
- Offline Authorization
- Device Management
- Offline Payment Verification
- Synchronization and Settlement
- Security and Auditing

### Frontend Modules

- Authentication
- Dashboard
- Main Account
- Offline Wallet
- Device Management
- QR Payment Generation
- QR Payment Scanning
- Pending Transactions
- Transaction History
- Connectivity Status

---

## 6. How OfflinePay Works

Consider the following example:

- Rahul has ₹5,000 in his main account.
- He reserves ₹1,000 for offline payments.
- Amit is the receiver.
- Rahul wants to pay Amit ₹200.

### Step 1: Reserve Offline Balance

Rahul transfers ₹1,000 from his main account into his offline wallet.

The system maintains the reserved balance and available balance separately.

### Step 2: Offline Authorization

Rahul's device receives an authorization that specifies:

- Authorized device.
- Maximum permitted spending.
- Authorization expiry.
- Wallet reference.
- Remaining authorized amount.

### Step 3: Create Payment Packet

Rahul enters Amit's account number and the payment amount.

The frontend creates a payment packet containing:

- Unique payment ID.
- Sender device identifier.
- Receiver account number.
- Payment amount.
- Authorization reference.
- Creation timestamp.
- Expiry timestamp.

### Step 4: Digital Signature

The frontend signs the payment packet using Rahul's private key through the Web Crypto API.

The private key remains on Rahul's device.

### Step 5: QR Code Generation

The signed payment packet is converted into a QR code.

### Step 6: Receiver Verification

Amit scans the QR code.

His application:

1. Decodes the payment packet.
2. Validates its structure.
3. Retrieves the sender's registered public key.
4. Verifies the digital signature.
5. Checks packet expiry and authorization information.
6. Checks receiver information.
7. Detects previously received payment IDs.
8. Stores the accepted packet locally as pending.

### Step 7: Offline Storage

The transaction remains stored in IndexedDB while both devices are offline.

### Step 8: Synchronization

When internet connectivity returns, the pending transaction is submitted to the backend.

The backend validates the signed packet and applies the settlement rules.

### Step 9: Settlement

After successful validation, the backend updates the relevant wallet/account balances, transaction records, and ledger entries.

The transaction status is updated accordingly.

---

## 7. Security Architecture

Security is a central component of OfflinePay.

### Authentication
- Password hashing.
- JWT-based authentication.
- Spring Security integration.
- Role-based authorization.

### Device Security
- Device-specific identity.
- Registered public keys.
- Device activation and revocation.
- Private key storage in browser IndexedDB using non-extractable CryptoKey objects.

### Cryptographic Verification

OfflinePay uses ECDSA with the P-256 elliptic curve.

The sender signs a deterministic payment payload using the private key.

The receiver and backend verify the signature using the corresponding public key.

This helps detect unauthorized modifications to signed payment data.

### Transaction Integrity
- Database transactions.
- Pessimistic locking.
- Idempotency.
- Duplicate payment detection.
- Authorization validation.
- Spending limits.
- Ledger consistency checks.

### Important Security Consideration

OfflinePay does not claim absolute double-spend prevention on compromised or cloned devices.

A browser-based application cannot fully guarantee that a malicious device will not reuse previously authorized offline funds.

The system therefore uses cryptographic signatures, device identity, spending limits, unique transaction IDs, reserved balances, and backend reconciliation to reduce the risk.

---

## 8. Database Design

The database uses MySQL with relational entities.

Core database entities include:

| Entity | Responsibility |
|---|---|
| User | Stores user information |
| Account | Maintains main account details and balances |
| PaymentTransaction | Stores payment transaction information |
| LedgerEntry | Records financial movements |
| OfflineWallet | Stores offline wallet balances |
| OfflineAuthorization | Stores device-specific offline spending authorization |
| Device | Maintains registered device identity and status |

The database maintains relationships between users, accounts, wallets, devices, authorizations, transactions, and ledger entries.

The ledger provides a record of financial movements and supports consistency and reconciliation.

---

## 9. Project Structure

The following is a conceptual structure of the project.

```text
OfflinePay/
│
├── backend/
│   ├── src/
│   │   └── main/
│   │       ├── java/
│   │       │   └── com/OfflinePay/
│   │       │       ├── Controller/
│   │       │       ├── Service/
│   │       │       ├── Repository/
│   │       │       ├── Entity/
│   │       │       ├── DTO/
│   │       │       ├── Security/
│   │       │       ├── Exception/
│   │       │       └── Configuration/
│   │       └── resources/
│   │           └── application.properties
│   │
│   └── pom.xml
│
├── frontend/
│   ├── public/
│   │   └── sw.js
│   │
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── crypto/
│   │   ├── storage/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   │
│   └── package.json
│
└── README.md
```

*The structure above is representative. Adjust folder names to match the actual repository.*

---

## 10. Getting Started

### Prerequisites

Install the following:

- Java Development Kit (JDK).
- Maven.
- MySQL Server.
- Node.js and npm.
- Git.

### Step 1: Clone the Repository

```bash
git clone https://github.com/stackalchemy/OfflinePay.git
cd OfflinePay
```

### Step 2: Configure MySQL

Create a database:

```sql
CREATE DATABASE offlinepay;
```

Configure the database connection in the backend's `application.properties`.

Example:

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/offlinepay
spring.datasource.username=${DB_USERNAME}
spring.datasource.password=${DB_PASSWORD}

spring.jpa.hibernate.ddl-auto=update
```

Use the project's actual schema-management configuration if it differs. Do not expose database credentials in source control.

### Step 3: Run the Backend

Navigate to the backend directory:

```bash
cd backend
```

Build the project:

```bash
mvn clean install
```

Run the application:

```bash
mvn spring-boot:run
```

The backend runs on the configured Spring Boot server port.

### Step 4: Run the Frontend

Open another terminal:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

For offline Service Worker testing, create and serve a production build:

```bash
npm run build
npm run preview
```

Open the local URL displayed by Vite.

**Note:** Service Worker registration and browser cryptographic features require an appropriate secure context. Localhost is supported by modern browsers.

---

## 11. API Overview

The backend exposes REST APIs for the following operations:

| Module | Operations |
|---|---|
| Authentication | Registration and login |
| Users | User retrieval and management |
| Accounts | Account creation and retrieval |
| Payments | Online payment processing and history |
| Wallets | Create, retrieve, load, withdraw |
| Wallet History | Retrieve wallet transactions |
| Authorization | Create, retrieve, revoke |
| Devices | Register, retrieve, revoke |
| Offline Payments | Verify signed payment packets |
| Synchronization | Submit pending payments |
| Settlement | Process validated transactions |

For exact endpoint paths, HTTP methods, request bodies, and response formats, refer to the backend controllers and DTOs.

---

## 12. Testing

The project should be validated across the following areas:

### Backend Testing
- User registration and authentication.
- Account creation.
- Online payment processing.
- Insufficient balance handling.
- Transaction rollback.
- Wallet load and withdrawal.
- Spending limit enforcement.
- Authorization expiry and revocation.
- Device registration and revocation.
- Signature verification.
- Synchronization and settlement.

### Consistency Testing
- Wallet balance invariants.
- Reserved balance validation.
- Ledger consistency.
- Idempotency.
- Concurrent payment requests.
- Duplicate payment detection.
- Safe synchronization retries.

### Frontend Testing
- Login and registration.
- Device registration.
- QR generation.
- QR scanning.
- Digital signature verification.
- Pending payment persistence.
- Offline page reload.
- IndexedDB persistence.
- Connectivity handling.

---

## 13. Limitations

OfflinePay is an academic simulation and has limitations:

1. It is not connected to real UPI infrastructure or banking networks.
2. Offline transactions are not instantly settled by a central authority.
3. Browser storage and device environments cannot be considered completely tamper-proof.
4. A compromised or cloned device may attempt to reuse offline authorization.
5. Backend reconciliation is necessary to detect conflicts and enforce final settlement.
6. Device key protection depends partly on browser and operating-system security.

These limitations are important when evaluating real-world offline payment systems.

---

## 14. Future Improvements

Potential extensions include:

- Hardware-backed device key storage.
- Stronger device attestation.
- Improved conflict resolution.
- Advanced fraud detection.
- More comprehensive reconciliation mechanisms.
- Enhanced administrative monitoring.
- Production-grade security assessments.
- Integration with authorized payment infrastructure where legally and technically permitted.

---

## 15. Project Learning Outcomes

OfflinePay demonstrates practical implementation of:

- Java and Spring Boot backend development.
- REST API design.
- Spring Security and JWT authentication.
- Relational database design.
- Transaction management and concurrency control.
- Financial ledger fundamentals.
- Cryptographic signatures.
- Public-key cryptography.
- Web Crypto API.
- IndexedDB.
- Service Workers.
- QR-based data exchange.
- Offline-first application architecture.
- Deferred transaction synchronization.

---

## Conclusion

OfflinePay demonstrates how an offline-first payment simulation can be designed using modern web technologies and backend security mechanisms.

By combining reserved wallet balances, device-specific authorization, cryptographically signed QR payment packets, browser-side persistence, and backend reconciliation, the project explores the challenges of exchanging payment instructions without continuous internet connectivity.

It serves as a practical demonstration of backend engineering, web cryptography, database consistency, and offline application development.

---

**Project:** OfflinePay  
**Category:** Full-Stack Development / Offline-First FinTech Simulation  
**Backend:** Java, Spring Boot, MySQL  
**Frontend:** React, Vite  
**Offline Technologies:** IndexedDB, Service Workers, Web Crypto API  
**Payment Exchange:** Signed QR Payment Packets  
**Repository:** https://github.com/stackalchemy/OfflinePay
