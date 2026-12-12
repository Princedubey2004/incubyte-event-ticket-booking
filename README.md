# Event Ticket Booking System

Full-stack Event Ticket Booking System built with strict Red-Green-Refactor TDD, concurrency-safe PostgreSQL row locking, role-based access control, and a responsive React + Tailwind CSS frontend.

---

## 1. Features
- **Authentication & RBAC**: JWT (`HS256`) authentication, `bcrypt` password hashing, public registration always restricted to `USER`, and controlled `ADMIN` provisioning.
- **Event Management (`ADMIN`)**: Create, update, delete (blocked with `409` when booking history exists), and atomically add seats (`POST /api/events/:id/add-seats`).
- **Event Discovery (`USER` / `ADMIN`)**: Upcoming events listing (past events excluded) and parameterized search by `name`, `venue`, `category`, date range, and price range.
- **Concurrency-Safe Ticket Booking (`USER` / `ADMIN`)**: PostgreSQL `SELECT ... FOR UPDATE` transactions prevent overselling, calculate `totalPrice` server-side, and store immutable `unitPriceAtBooking` / `totalPrice` snapshots.
- **My Bookings & Cancellation**: Users view their booking history and can cancel eligible upcoming `CONFIRMED` bookings (strictly owner-only, atomic seat restoration, duplicate cancellation blocked with `409`).

---

## 2. Technology Stack
- **Backend**: Node.js, TypeScript, Express.js, Prisma ORM, PostgreSQL (`postgres:16-alpine`), JWT (`jsonwebtoken`), `bcrypt`
- **Backend Testing**: Jest, Supertest, `ts-jest`
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, React Router
- **Frontend Testing**: Vitest, React Testing Library, `@testing-library/user-event`, `jsdom`
- **Infrastructure**: Docker & Docker Compose

---

## 3. Architecture & Folder Structure
```text
.
├── .env.example                 # Root Docker PostgreSQL env template
├── AI_USAGE.md                  # AI tools, model, and co-authorship transparency
├── README.md                    # Project documentation
├── docker-compose.yml           # PostgreSQL 16 service (host port 5433 -> 5432)
├── docker/postgres/init.sql     # Creates event_booking_test alongside event_booking_dev
├── prompts/                     # Unedited AI conversation exports (chatgpt/ & antigravity/)
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        # User, Event, Booking models + indexes
│   │   ├── seed.ts              # Controlled ADMIN seed script (env-driven)
│   │   └── migrations/          # Initial SQL migration + PostgreSQL CHECK constraints
│   ├── src/
│   │   ├── config/env.ts        # JWT & CORS env configuration
│   │   ├── errors/AppError.ts   # Typed HTTP errors
│   │   ├── lib/prisma.ts        # PrismaClient singleton
│   │   ├── middleware/          # JWT auth, RBAC authorize, centralized errorHandler
│   │   ├── modules/
│   │   │   ├── auth/            # Register & login
│   │   │   ├── events/          # Event CRUD, search, add-seats
│   │   │   └── bookings/        # Book, my bookings, cancel
│   │   └── utils/               # JWT helpers & shared UUID/object validation
│   └── tests/                   # Jest + Supertest integration & concurrency tests
└── frontend/
    └── src/
        ├── api/                 # Typed fetch wrapper & endpoint clients
        ├── components/          # Navbar & ProtectedRoute
        ├── context/             # AuthContext (JWT expiry check & session persistence)
        ├── pages/               # Login, Register, Events, EventDetails, Bookings, AdminDashboard
        └── tests/               # Vitest + React Testing Library suites
```

---

## 4. Prerequisites
- Node.js (v20+ recommended)
- npm
- Docker & Docker Compose (Docker Desktop running)

---

## 5. Local Setup Instructions
1. Clone the repository and enter the project directory.
2. Copy the environment templates:
   ```bash
   cp .env.example .env
   cp backend/.env.example backend/.env
   ```
3. Install dependencies:
   ```bash
   cd backend && npm install
   cd ../frontend && npm install
   ```

---

## 6. Docker PostgreSQL Setup (Host Port `5433`)
PostgreSQL runs in Docker (`event-booking-postgres`) mapped to **host port `5433`** (container port `5432`) to avoid conflicts with any existing local PostgreSQL on `5432`.
```bash
docker-compose up -d --wait
```
`docker/postgres/init.sql` automatically creates both `event_booking_dev` and `event_booking_test`.

---

## 7. Environment Variable Configuration
Root `.env` (from `.env.example`):
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT=5433`

Backend `backend/.env` (from `backend/.env.example`):
- `PORT=4000`
- `NODE_ENV=development`
- `DATABASE_URL=postgresql://postgres:<password>@localhost:5433/event_booking_dev?schema=public`
- `TEST_DATABASE_URL=postgresql://postgres:<password>@localhost:5433/event_booking_test?schema=public`
- `JWT_SECRET=<strong-random-secret>`
- `JWT_EXPIRES_IN=1d`
- `CORS_ORIGIN=http://localhost:5173` (required in production; wildcard `*` is rejected)

---

## 8. Prisma Migrations (Development & Test Databases)
Generate Prisma Client and apply migrations to `event_booking_dev`:
```bash
cd backend
npx prisma generate
npx prisma migrate deploy
```
Apply migrations to `event_booking_test` (using `TEST_DATABASE_URL` for the command only):
```bash
DATABASE_URL="postgresql://postgres:<password>@localhost:5433/event_booking_test?schema=public" npx prisma migrate deploy
```

---

## 9. Backend Startup
```bash
cd backend
npm run dev
```
Backend runs at `http://localhost:4000` (`GET /health` returns `200 { "status": "ok" }`).

---

## 10. Frontend Startup
```bash
cd frontend
npm run dev
```
Frontend runs at `http://localhost:5173` and proxies `/api/*` requests to `http://localhost:4000`.

---

## 11. Backend & Frontend Test Commands
```bash
# Backend typecheck, build, and Jest integration/concurrency suite (targets event_booking_test only)
npm --prefix backend run typecheck
npm --prefix backend run build
npm --prefix backend test

# Frontend typecheck, build, and Vitest suite
npm --prefix frontend run typecheck
npm --prefix frontend run build
npm --prefix frontend test
```

---

## 12. Coverage Commands & Verified Results
```bash
npm --prefix backend run test:coverage
```
Verified test results (run against `event_booking_test` and Vitest `jsdom`):
- **Backend (Jest + Supertest)**: `6` test suites, `70` tests passing
  - Coverage: `94.72%+` statements/lines (`100%` functions) prior to final CORS suite; exact latest Phase 9E run reported below in verification output.
- **Frontend (Vitest + RTL)**: `3` test files, `28` tests passing.

---

## 13. API Endpoints Reference

| Method | Path | Auth | Role | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Public | Register a new `USER` account |
| `POST` | `/api/auth/login` | Public | Public | Authenticate and receive JWT + safe user |
| `POST` | `/api/events` | JWT | `ADMIN` | Create a new event (`availableSeats = totalSeats`) |
| `GET` | `/api/events` | JWT | `USER` / `ADMIN` | List upcoming events ordered ascending |
| `GET` | `/api/events/search` | JWT | `USER` / `ADMIN` | Filter by `name`, `venue`, `category`, date & price range |
| `PUT` | `/api/events/:id` | JWT | `ADMIN` | Update permitted fields while preserving booked seats |
| `DELETE` | `/api/events/:id` | JWT | `ADMIN` | Delete event (`409` if booking history exists) |
| `POST` | `/api/events/:id/book` | JWT | `USER` / `ADMIN` | Book tickets atomically with `SELECT ... FOR UPDATE` |
| `POST` | `/api/events/:id/add-seats` | JWT | `ADMIN` | Atomically add `additionalSeats` |
| `GET` | `/api/bookings/me` | JWT | `USER` / `ADMIN` | List authenticated user's bookings with event details |
| `POST` | `/api/bookings/:id/cancel` | JWT | Owner only | Cancel upcoming `CONFIRMED` booking & restore seats |

---

## 14. Admin Account Provisioning
Public registration always assigns `USER`. Provision an `ADMIN` account using the controlled idempotent seed script (`backend/prisma/seed.ts`), which refuses to run against `event_booking_test`:
```bash
cd backend
ADMIN_NAME="Platform Admin" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="StrongPassword123" npm run prisma:seed
```

---

## 15. Security Considerations
- **Passwords**: Hashed with `bcrypt` (10 rounds); `passwordHash` is never returned in API responses or logs; passwords are capped at 72 UTF-8 bytes.
- **JWT**: `HS256` algorithm pinned on both sign and verify; `JWT_SECRET` loaded exclusively from environment variables.
- **Authorization**: `ADMIN` endpoints enforced server-side via `authorize('ADMIN')`; booking cancellation is strictly owner-only (`booking.userId === req.user.userId`).
- **Database Integrity**: PostgreSQL `CHECK` constraints enforce positive prices/seat counts, `0 <= available_seats <= total_seats`, and `total_price = unit_price_at_booking * ticket_count`; `ON DELETE RESTRICT` preserves booking history.
- **CORS**: Explicit `CORS_ORIGIN` allowlist (production rejects missing `CORS_ORIGIN` or `*`).

---

## 16. Deployment Instructions (Not Yet Deployed)
This application is prepared for production builds (`npm run build` in `backend/` and `frontend/`) but **has not been deployed** to a live hosting environment.
To deploy:
1. Provision a managed PostgreSQL instance and run `npx prisma migrate deploy`.
2. Set `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, and explicit `CORS_ORIGIN` on the backend host; run `node dist/server.js`.
3. Build the frontend (`VITE_API_BASE_URL=<backend-url> npm run build`) and serve `frontend/dist/` via a static host/CDN.

---

## 17. Screenshots
Browser verification was performed during development across:
- **Login & Registration** (`/login`, `/register`)
- **Upcoming Events & Search Filters** (`/events`)
- **My Bookings** (`/bookings`)
- **Admin Dashboard** (`/admin` — create, add seats, edit, delete)

*(Exported screenshots or deployment captures can be placed in a `docs/screenshots/` directory for submission if required.)*

---

## 18. My AI Usage
- **ChatGPT**: Planning, architecture review, and code review.
- **Antigravity (Gemini 4 Hydrogen Medium)**: AI-assisted TDD development, test authoring, and verification.
- See [AI_USAGE.md](AI_USAGE.md) and `prompts/` for full details and unedited conversation export locations.
