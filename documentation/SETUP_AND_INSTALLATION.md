# OfflinePay — Setup and Installation Guide

This guide covers exact local setup for the Spring Boot backend, MySQL database, RS256 JWT keys, and React + Vite frontend.

> **Security:** Never commit real passwords, `.env` files, or RSA private keys to source control. Always replace placeholders like `<your-mysql-password>` locally.

---

## 1. Prerequisites

| Tool | Required Version / Notes |
| :--- | :--- |
| **Java JDK** | **Java 25** (`<java.version>25</java.version>` in `backend/OfflinePay/pom.xml`) |
| **Maven** | Use included wrapper (`mvnw.cmd` / `./mvnw`) |
| **MySQL Server** | MySQL 8.x running on `localhost:3306` |
| **Node.js & npm** | Compatible with Vite `6.1.0` and React `19.0.0` |
| **OpenSSL** | Used once to generate local RS256 JWT keys |
| **Browser** | Modern Chromium/Firefox/Edge with Web Crypto API & IndexedDB (on `localhost` or HTTPS) |

---

## 2. MySQL Database Setup

Connect to MySQL and create the main database (plus the separate test database referenced by `application-test.properties`):

```sql
CREATE DATABASE IF NOT EXISTS offlinepay
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS offlinepay_test
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

Hibernate manages tables automatically:
- `offlinepay`: `spring.jpa.hibernate.ddl-auto=update`
- `offlinepay_test`: `spring.jpa.hibernate.ddl-auto=create-drop`

---

## 3. Generate RS256 JWT Keys (One-Time)

`JwtKeyConfig.java` expects single-line Base64-encoded DER files (without PEM headers/footers) at:
- `${user.home}/.offlinepay/keys/private_key.b64` (PKCS#8)
- `${user.home}/.offlinepay/keys/public_key.b64` (X.509)

**Linux / macOS / Git Bash:**
```bash
mkdir -p ~/.offlinepay/keys
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -outform DER -out /tmp/private_key.der
openssl rsa -in /tmp/private_key.der -inform DER -pubout -outform DER -out /tmp/public_key.der
base64 -w 0 /tmp/private_key.der > ~/.offlinepay/keys/private_key.b64
base64 -w 0 /tmp/public_key.der > ~/.offlinepay/keys/public_key.b64
rm -f /tmp/private_key.der /tmp/public_key.der
```

**Windows PowerShell (using OpenSSL on PATH):**
```powershell
$keyDir = Join-Path $HOME ".offlinepay\keys"
New-Item -ItemType Directory -Force -Path $keyDir | Out-Null
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -outform DER -out "$env:TEMP\private_key.der"
openssl rsa -in "$env:TEMP\private_key.der" -inform DER -pubout -outform DER -out "$env:TEMP\public_key.der"
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:TEMP\private_key.der")) | Set-Content -NoNewline (Join-Path $keyDir "private_key.b64")
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:TEMP\public_key.der")) | Set-Content -NoNewline (Join-Path $keyDir "public_key.b64")
Remove-Item "$env:TEMP\private_key.der", "$env:TEMP\public_key.der"
```

---

## 4. Backend Configuration & Startup

### Key Properties (`backend/OfflinePay/src/main/resources/application.properties`)

| Property | Default / Value |
| :--- | :--- |
| `spring.application.name` | `OfflinePay` |
| `spring.datasource.url` | `jdbc:mysql://localhost:3306/offlinepay` |
| `spring.datasource.username` | `root` |
| `spring.datasource.password` | `${DB_PASSWORD}` *(required environment variable)* |
| `spring.jpa.hibernate.ddl-auto` | `update` |
| `app.jwt.private-key-path` | `${user.home}/.offlinepay/keys/private_key.b64` |
| `app.jwt.public-key-path` | `${user.home}/.offlinepay/keys/public_key.b64` |
| `app.jwt.expiration` | `900000` *(15 minutes)* |
| `offline.wallet.max-balance` | `5000.00` |
| `offline.wallet.max-transaction` | `1000.00` |
| `offline.wallet.admin-max-balance` | `20000.00` |
| `offline.wallet.admin-max-transaction` | `5000.00` |
| `server.address` | `0.0.0.0` *(default port `8080`)* |

### Start Backend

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

---

## 5. Frontend Configuration & Startup

Copy `.env.example` to `.env` inside `Frontend/`:

```env
VITE_API_BASE_URL=http://localhost:8080/api/v1
VITE_USE_DEV_PROXY=false
```

- When `VITE_USE_DEV_PROXY=false`, Axios calls `VITE_API_BASE_URL` directly (requires CORS allowing `http://localhost:5173`).
- When `VITE_USE_DEV_PROXY=true`, Axios calls `/api/v1` and `vite.config.js` proxies `/api` to `http://localhost:8080`.

Install dependencies (if not already installed) and start Vite:

**Windows PowerShell:**
```powershell
cd Frontend
Copy-Item .env.example .env
npm.cmd install
npm.cmd run dev
```

*(On systems where PowerShell allows script execution, `npm` works directly. On macOS/Linux, use `cp .env.example .env`, `npm install`, `npm run dev`.)*

---

## 6. Local URLs

| Service | Default URL |
| :--- | :--- |
| Backend API | `http://localhost:8080/api/v1` |
| Frontend Dev Server | `http://localhost:5173` |
| Frontend Preview Build | `http://localhost:4173` |

Note: `SecurityConfig` explicitly allows CORS from `http://localhost:5173` and `http://localhost:4173`.

---

## 7. Common Errors & Troubleshooting

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| `Could not resolve placeholder 'DB_PASSWORD'` | Environment variable missing | Set `DB_PASSWORD` in the same terminal session before starting Spring Boot. |
| `Communications link failure` to port `3306` | MySQL service stopped or wrong port | Start MySQL 8.x and verify `localhost:3306` accepts connections. |
| `NoSuchFileException: ...private_key.b64` | RSA JWT keys not generated | Complete Step 3 so both `.b64` files exist in `~/.offlinepay/keys/`. |
| `npm.ps1 cannot be loaded because running scripts is disabled` | Windows PowerShell ExecutionPolicy | Run `npm.cmd` instead of `npm`. |
| `Unable to reach backend at http://localhost:8080/api/v1` | Backend down, stale process, or CORS origin mismatch | Start backend and open frontend on `http://localhost:5173` or `http://localhost:4173` (or enable `VITE_USE_DEV_PROXY=true`). |
| `Web Crypto API is unavailable` | Page opened over non-localhost `http://` IP | Access via `http://localhost:5173` or configure HTTPS. |
| `403` on `/api/v1/admin/**` | Signed-in account has `USER` role | Admin routes require a user with `UserRole.ADMIN` in the database. |
| `429 Too Many Requests` | Hit `InMemoryRateLimitFilter` | Wait 60 seconds (`POST /auth/login` allows 5/min, `POST /payments` allows 10/min per IP). |
| Mockito self-attach hang during tests (JDK 25/26) | JVM dynamic agent warning/hang in restricted shells | Pass `-DargLine=-javaagent:<path-to-mockito-core.jar>` to Maven `test`. |
