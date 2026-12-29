# OfflinePay — Offline-First Digital Wallet Frontend

A responsive React + Vite fintech frontend for **OfflinePay**, designed to integrate with the existing Spring Boot backend (`http://localhost:8080/api/v1`).

## Key Capabilities

- **Authentication**: Spring Boot JWT login (`POST /auth/login`), user registration (`POST /users`) with exact DTO validation, 401 session-expiry handling, and an explicitly labeled **Demonstration Mode** for offline UI previewing.
- **Dashboard**: Main account balance, offline wallet balance, reserved balance, available balance, Recharts activity visualization, quick actions, connectivity & device status, and recent transactions.
- **Offline Wallet**: Clear `Available Balance = Wallet Balance − Reserved Balance` formula view, load/withdraw flows with confirmation dialogs, limits, and ledger history.
- **Offline Authorization**: Create, monitor, filter (`Active`, `Expired`, `Exhausted`, `Revoked`), and revoke device spending authorizations.
- **Device Management**: Generates non-extractable **ECDSA P-256** keys via the Web Crypto API, stores private keys strictly inside IndexedDB (`OfflinePayDB.deviceKeys`), exports only JWK public keys, and integrates with confirmed `/devices/*` endpoints.
- **QR Payments (Send & Receive)**:
  - **Sender**: Constructs backend-compatible v1 payment packets, signs with deterministic `JSON.stringify` field ordering + ECDSA P-256 SHA-256, runs immediate self-verification (original / re-imported key / tamper test), and renders a downloadable QR code.
  - **Receiver**: Camera QR scanner (`html5-qrcode`), image upload decoding, and JSON paste fallback. Validates structure, expiry, sender public key (cache-first → backend), and ECDSA signature. Accepted payments are saved locally as `PENDING` (never claimed as settled).
- **Transaction History**: Filter by `All`, `Pending`, `Settled`, and `Rejected`, inspect signed packets, and trigger explicit manual synchronization (never auto-settles on reconnect).
- **Admin Overview**: Role-gated monitoring UI for users, accounts, wallets, devices, authorizations, and transaction status charts.
- **Offline-First**: IndexedDB persistence (`OfflinePayDB` v4, backward-compatible with v3 stores) and Service Worker (`public/sw.js`) app shell caching.

## Setup & Execution

```bash
npm install
cp .env.example .env
npm run dev
```

### Environment Variables (`.env`)

```env
VITE_API_BASE_URL=http://localhost:8080/api/v1
VITE_USE_DEV_PROXY=false
```

Set `VITE_USE_DEV_PROXY=true` during local development if the Spring Boot server does not yet emit CORS headers for `http://localhost:5173`.

## Production Build

```bash
npm run build
npm run preview
```

> Note: Service Worker (`public/sw.js`) registration runs automatically on production builds (`npm run preview` or HTTPS deployment).

## API Integration

See [API_INTEGRATION.md](./API_INTEGRATION.md) for the complete endpoint matrix distinguishing **Confirmed** backend routes from routes **Pending Backend Confirmation**, plus the exact payment packet and deterministic signing contract.
