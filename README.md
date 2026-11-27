# FoodOrder - Online Food Ordering & Restaurant Management

![Project Banner](screenshots/banner.webp)

![Project Type](https://img.shields.io/badge/Project_Type-Full--Stack-blue)
![Primary Language](https://img.shields.io/badge/Primary_Language-Java_%26_TypeScript-blue)
![Framework](https://img.shields.io/badge/Framework-Spring_Boot_%26_React-orange)
![Runtime / Platform](https://img.shields.io/badge/Runtime_%2F_Platform-JVM_%26_Node.js-green)
![Package Manager](https://img.shields.io/badge/Package_Manager-Maven_%26_npm-red)
![Build Tool](https://img.shields.io/badge/Build_Tool-Maven_%26_Vite-purple)
![Database](https://img.shields.io/badge/Database-PostgreSQL_%26_Redis-informational)
![Project Status](https://img.shields.io/badge/Project_Status-Completed-success)
![Project Year](https://img.shields.io/badge/Project_Year-2026-blue)
![License](https://img.shields.io/badge/License-MIT-yellow)

## Project Overview

FoodOrder is a full-stack online food ordering and multi-role restaurant management platform designed to unify customer food discovery, transactional checkout, kitchen fulfillment, and platform-wide administration in a single cohesive system. It solves critical reliability challenges in food delivery commerce—such as concurrent promotion quota overbooking, stale menu pricing during checkout, duplicate order submissions, and dropped asynchronous notifications—by enforcing server-authoritative Rupiah integer pricing, idempotent order creation, HMAC-SHA256 payment webhook verification, and a PostgreSQL-backed transactional outbox worker with Redis queueing and automatic database fallback.

## Key Features

- **Location-Aware Restaurant Discovery & Catalog**: Supports keyword search, cuisine category filtering, minimum rating and price-level filters, relevance/rating/price sorting, pagination, and Haversine coordinate radius filtering across active restaurants.
- **Configurable Cart & Server-Authoritative Checkout**: Enforces single-restaurant cart grouping with user confirmation on restaurant switches, mandatory item variants, optional add-ons, item notes, quote fingerprint verification, and `Idempotency-Key` protection against duplicate orders.
- **Decoupled Payment & HMAC-SHA256 Webhook Pipeline**: Separates payment lifecycle (`PENDING`, `PAID`, `FAILED`, `EXPIRED`, `REFUNDED`, `PARTIALLY_REFUNDED`) from order fulfillment, validating raw JSON webhook signatures in constant time with event deduplication and a sandbox payment simulator.
- **Deterministic Order Fulfillment State Machine**: Tracks orders through `PENDING_PAYMENT`, `PENDING_RESTAURANT`, `CONFIRMED`, `PREPARING`, `READY_FOR_PICKUP`, `ON_DELIVERY`, and `COMPLETED`, with automatic payment/response timeouts, customer cancellation rules, reorder workflows, and verified single-review submission.
- **Transactional Outbox & Resilient Background Worker**: Processes in-app notifications and automated full or partial refunds via a dedicated worker process using `FOR UPDATE SKIP LOCKED`, Redis queue acceleration, exponential backoff retries (up to 5 attempts before `DEAD`), and automatic PostgreSQL fallback when Redis is unavailable.
- **Role-Based Restaurant & Admin Operations**: Provides scoped workspaces for `STAFF` (order transitions up to delivery and menu availability toggles), `MANAGER` (menu/category CRUD, staff provisioning, profile updates, date-filtered sales analytics, and CSV export), and `ADMIN` (restaurant onboarding/suspension, user management, global categories, promotions, cross-platform transactions, audit logs, worker health, and operational settings).

## Tech Stack

| Category | Technology | Purpose |
|---|---|---|
| Backend Framework | Spring Boot | Modular monolith REST API, scheduled expiration tasks, and separated background worker runtime |
| Backend Language | Java | Strongly typed application services, controllers, JDBC data access, and cryptographic guards |
| Frontend Library | React | Component-based single-page user interface across customer, restaurant, and admin views |
| Frontend Language | TypeScript | Static type checking across API clients, application context, and UI components |
| Frontend Build Tool | Vite | Fast development server with API proxying and production asset bundling |
| UI Styling & Charts | Bootstrap, Lucide React, Recharts | Responsive layout styling, iconography, and interactive sales trend area charts |
| Primary Database | PostgreSQL | Relational persistence, row-level locking (`FOR UPDATE`), immutable JSONB order snapshots, and outbox jobs |
| Schema Migrations | Flyway | Versioned SQL database migrations and initial platform configuration seeding |
| Caching & Queue Broker | Redis | 60-second catalog read caching with post-commit invalidation and background job queue dispatch |
| Reverse Proxy & Web Server | Nginx | Serves built static SPA assets, enforces security headers/CSP, and proxies `/api/` to the backend |
| Containerization | Docker & Docker Compose | Orchestrates database, Redis, API backend, background worker, and Nginx frontend containers |
| Verification & Ops Scripts | Python & PowerShell | Automated end-to-end acceptance/resilience test suites, `.env` generation, and database backup/restore |

## Application Architecture

FoodOrder is structured as a containerized five-service architecture behind a same-origin Nginx reverse proxy. Browser requests enter through Nginx, which serves the React/TypeScript SPA and proxies `/api/` traffic to the Spring Boot API server. Transactional state, row-level locking, and the durable `background_jobs` outbox reside in PostgreSQL, while Redis accelerates catalog reads (with 60-second TTL and post-commit invalidation) and job dispatch. A dedicated Spring Boot Worker instance (`WORKER_ENABLED=true`) consumes queued notification, refund, and expiration jobs, falling back directly to PostgreSQL polling if Redis is offline.

```mermaid
flowchart LR
    B["Browser (React + TypeScript)"] --> N["Nginx Same-Origin Proxy"]
    N --> A["Spring Boot REST API (WORKER_ENABLED=false)"]
    A --> P[("PostgreSQL 17 (Primary DB & Outbox)")]
    A --> R[("Redis 7.4 (Catalog Cache & Job List)")]
    A --> S["Payment Simulator / HMAC Webhook"]
    W["Spring Boot Worker (WORKER_ENABLED=true)"] --> P
    W --> R
    W --> F["Sandbox Refund Simulator"]
```

## Screenshots / Preview

### 1. Login & Role-Based Demo Access
![Login & Role-Based Demo Access](screenshots/image1.webp)
The authentication view supports email or phone login alongside password visibility toggling, registration, and password recovery links. It also provides quick role-selection pills for Customer, Manager, Staff, and Admin demo accounts to evaluate each role's workspace.

### 2. Customer Discovery & Hero Landing Page
![Customer Discovery & Hero Landing Page](screenshots/image2.webp)
The landing experience highlights the active delivery location selector, featured hero section, horizontal culinary category pills, and restaurant search and sorting controls. Users can browse 36 curated restaurants filtered by cuisine type, rating, price tier, and delivery radius.

### 3. Customer Orders Overview — All Orders
![Customer Orders Overview](screenshots/image3.webp)
The customer orders dashboard aggregates every order with clear status badges spanning expired payment, kitchen preparation, ready for pickup, on delivery, and completed states. Each card displays the restaurant thumbnail, line-item summary, timestamp, and formatted Rupiah total.

### 4. Order Detail & Payment Summary
![Order Detail & Payment Summary](screenshots/image4.webp)
Clicking an order opens a detailed breakdown containing immutable item snapshots, selected variants and add-ons, delivery address instructions, and an activity timeline. The right-hand summary panel itemizes menu subtotal, distance-based delivery fee, service fee, payment method status, and a one-click Reorder action.

### 5. Active Orders Filter Tab
![Active Orders Filter Tab](screenshots/image5.webp)
The ongoing orders tab filters the customer's list down to active fulfillment stages such as preparing, ready for pickup, and out for delivery. This focused view lets diners monitor live progress without clutter from past transactions.

### 6. Order History Tab
![Order History Tab](screenshots/image6.webp)
The order history tab isolates completed and expired orders so customers can review past meals and totals. From any historical entry, users can inspect full receipts or trigger a reorder flow.

### 7. Restaurant Grid, Pagination & Promotions Strip
![Restaurant Grid, Pagination & Promotions Strip](screenshots/image7.webp)
Further down the discovery page, paginated restaurant cards present ratings, cuisine categories, price brackets, estimated delivery times, and base delivery fees. Beneath the grid, active promotional voucher cards display discount amounts, minimum spend thresholds, and promo codes.

### 8. Customer Notification Center
![Customer Notification Center](screenshots/image8.webp)
The customer notification inbox delivers asynchronous updates for order creation, payment confirmation, kitchen cooking progress, and payment expiration. Unread indicators and individual or bulk mark-as-read actions keep users informed throughout the order lifecycle.

### 9. Customer Shopping Cart
![Customer Shopping Cart](screenshots/image9.webp)
The shopping cart groups selected items under a single active restaurant, displaying chosen variants, custom item notes, and quantity steppers. A clear order summary card calculates the menu subtotal and guides the customer directly into checkout.

### 10. Checkout & Delivery Address Selection
![Checkout & Delivery Address Selection](screenshots/image10.webp)
During checkout, customers select from saved delivery addresses with automatic Haversine distance calculation and delivery fee computation. Users can apply promo codes, review server-calculated totals, confirm the quote checkbox, and place an idempotent order.

### 11. Customer Profile & Saved Addresses
![Customer Profile & Saved Addresses](screenshots/image11.webp)
The profile workspace allows customers to update their full name and phone number while displaying verified email status. On the right, users manage multiple saved addresses (`Rumah`, `Apartemen`, `Kantor`) with default address indicators, edit controls, and delivery notes.

### 12. Restaurant Manager Overview Dashboard
![Restaurant Manager Overview Dashboard](screenshots/image12.webp)
Restaurant managers access a dedicated sidebar workspace summarizing today's orders, active orders, period order volume, and net transaction value. A Recharts area chart visualizes sales over time alongside cards for gross menu revenue, discounts, successful refunds, and completed orders.

### 13. Restaurant Manager Incoming Orders Table
![Restaurant Manager Incoming Orders Table](screenshots/image13.webp)
The incoming orders view displays only verified paid orders so kitchen teams never process unpaid checkouts. Managers can search by order number or customer, filter by fulfillment status, inspect full order details, and advance orders through each kitchen and delivery stage.

### 14. Restaurant Menu Management Grid
![Restaurant Menu Management Grid](screenshots/image14.webp)
Managers maintain their restaurant catalog through a searchable grid displaying category labels, descriptions, Rupiah pricing, variant/add-on counts, and instant availability switches. Dedicated controls allow creating new dishes, editing existing items, or archiving discontinued menu entries.

### 15. Restaurant Menu Category Management
![Restaurant Menu Category Management](screenshots/image15.webp)
The category management table enables managers to organize how dishes are grouped on their storefront using numeric sort orders. Categories can be created, renamed, or deactivated without affecting historical order records.

### 16. Restaurant Sales Report & CSV Export
![Restaurant Sales Report & CSV Export](screenshots/image16.webp)
The dedicated sales reporting tab supports custom date-range filtering in Asia/Jakarta (`WIB`) time with interactive Recharts trend visualization. Managers can download daily aggregated financial breakdowns via the CSV export button.

### 17. Restaurant Profile Management
![Restaurant Profile Management](screenshots/image17.webp)
Restaurant managers can inspect and edit their storefront identity, including banner imagery, cuisine classification, street address, opening hours, 15 km delivery radius, and operational open/closed status.

### 18. Restaurant Team & Staff Management
![Restaurant Team & Staff Management](screenshots/image18.webp)
The team management view lists all managers and staff assigned to the restaurant along with their contact details, role labels, and active or suspended status. Managers can provision new staff accounts and adjust operational access at any time.

### 19. Restaurant Manager Public Storefront Preview
![Restaurant Manager Public Storefront Preview](screenshots/image19.webp)
Authenticated restaurant managers can switch seamlessly back to the customer discovery storefront while retaining quick access to their management workspace via the header `Dashboard` link.

### 20. Restaurant Manager Notification Feed
![Restaurant Manager Notification Feed](screenshots/image20.webp)
The manager notification center surfaces incoming paid order alerts produced by the background outbox worker. Each notification links straight to the corresponding order detail view for rapid kitchen confirmation.

### 21. Restaurant Manager Account Profile
![Restaurant Manager Account Profile](screenshots/image21.webp)
Managers can review and update their personal account name, contact phone number, and verified email status from a focused profile screen.

### 22. Restaurant Staff Overview Dashboard
![Restaurant Staff Overview Dashboard](screenshots/image22.webp)
When logged in as `STAFF`, the sidebar navigation is strictly scoped to Overview, Orders, and Menu items, hiding manager-only sections such as Categories, Reports, Restaurant Profile, and Team management.

### 23. Restaurant Staff Incoming Orders Queue
![Restaurant Staff Incoming Orders Queue](screenshots/image23.webp)
Kitchen staff can monitor incoming paid orders and advance preparation states up to `ON_DELIVERY`. Final `COMPLETED` confirmation remains enforced at the backend and hidden from staff action buttons.

### 24. Restaurant Staff Menu Availability View
![Restaurant Staff Menu Availability View](screenshots/image24.webp)
Staff members can search menu items and toggle real-time item availability (`Tersedia`) during service hours while edit and archive controls remain restricted to managers.

### 25. Restaurant Staff Notification Feed
![Restaurant Staff Notification Feed](screenshots/image25.webp)
Staff accounts receive real-time in-app notifications whenever new paid orders arrive at their assigned restaurant, complete with read tracking.

### 26. Restaurant Staff Account Profile
![Restaurant Staff Account Profile](screenshots/image26.webp)
The staff profile page provides personal contact management and displays the verified account state within the shared navigation layout.

### 27. Admin Platform Restaurant Directory
![Admin Platform Restaurant Directory](screenshots/image27.webp)
Platform administrators oversee all registered restaurants through a searchable directory with status filtering (`Active`, `Pending`, `Rejected`, `Suspended`), live operational status indicators, and new restaurant plus manager onboarding.

### 28. Admin Platform User Directory
![Admin Platform User Directory](screenshots/image28.webp)
The user management screen allows administrators to search across hundreds of customer, manager, and staff accounts and immediately suspend or reactivate access, revoking active sessions when an account is suspended.

### 29. Admin Global Food Categories
![Admin Global Food Categories](screenshots/image29.webp)
Administrators curate platform-wide culinary categories (`Nusantara`, `Korea`, `Jepang`, `Western`, `Italia`, and more) with emoji icons, display ordering, and active/suspended toggles that immediately invalidate public catalog caches.

### 30. Admin Promotions & Discount Rules
![Admin Promotions & Discount Rules](screenshots/image30.webp)
The promotions console lets admins create and manage fixed-amount or percentage discount codes with maximum caps, minimum order values, total quotas, per-user limits, restaurant targeting, and scheduled validity windows.

### 31. Admin Platform Transactions Monitor
![Admin Platform Transactions Monitor](screenshots/image31.webp)
Administrators can inspect transactions across every restaurant on the platform using filters for restaurant, date range, order status, and payment status, as well as trigger administrative partial refunds on terminal orders.

### 32. Admin System Audit Log
![Admin System Audit Log](screenshots/image32.webp)
Every critical state transition—such as `ORDER_STATUS` updates, `REFUND_SUCCEEDED` events, settings modifications, and account status changes—is recorded in an immutable audit trail searchable by action or entity ID.

### 33. Admin Worker Queue & System Health
![Admin Worker Queue & System Health](screenshots/image33.webp)
The operational health dashboard reports live PostgreSQL and Redis connectivity, payment mode (`SANDBOX`), 60-second cache TTL, total processed job count, and per-job status logs with manual retry support for `DEAD` jobs.

### 34. Admin Operational Platform Settings
![Admin Operational Platform Settings](screenshots/image34.webp)
Centralized platform settings allow administrators to configure service fees, base delivery fees, per-kilometer rates, tax percentages, payment expiration minutes, restaurant response timeouts, and cancellation windows for newly placed orders.

### 35. Admin Account Profile
![Admin Account Profile](screenshots/image35.webp)
Administrators manage their personal profile details and phone contact information from the standard account view while navigating back to the `/admin` workspace at any time.

## Prerequisites

- **Docker & Docker Compose** (recommended for running the complete 5-service stack: PostgreSQL 17, Redis 7.4, Spring Boot API, Spring Boot Worker, and Nginx Frontend)
- **PowerShell** (for running `scripts/setup.ps1`, `scripts/backup.ps1`, and `scripts/restore.ps1`)
- **Java 21 (JDK 21)** and **Apache Maven 3.9+** (required only if building or running `backend/` directly outside Docker)
- **Node.js 22+** and **npm** (required only if building or running `frontend/` directly outside Docker)
- **Python 3** (required only for running the automated acceptance test scripts in `scripts/`)

## Installation & Setup

1. Clone the repository and enter the project directory:
   ```bash
   git clone https://github.com/weztcy/FoodOrder-Online-Food-Ordering-Restaurant-Management.git
   cd "FoodOrder - Online Food Ordering & Restaurant Management"
   ```
2. Generate a local `.env` file with randomized PostgreSQL and HMAC webhook secrets using the setup script (or copy `.env.example` to `.env` and populate secrets):
   ```powershell
   .\scripts\setup.ps1
   ```
3. Build and start all five containers (`database`, `redis`, `backend`, `worker`, `frontend`) via Docker Compose:
   ```bash
   docker compose up -d --build
   ```
4. Verify container health and confirm that Flyway migrations and demo seed data completed cleanly:
   ```bash
   docker compose ps
   ```

## Usage

Once all containers report healthy status, the application is accessible from a single same-origin Nginx entrypoint on port `4280`, with direct API access on port `5280` for local diagnostics.

1. Open the web application in your browser at `http://localhost:4280`.
2. Sign in on `/login` using the interactive role pills (**Pelanggan**, **Manajer**, **Staf**, **Admin**) or register a new customer account via `/register`.
3. Browse restaurants, add items with variants and add-ons to the cart, proceed to `/checkout` to preview Haversine delivery fees and apply promo codes (such as `MAKANHEMAT` or `COBAFOOD`), and complete payment using the sandbox payment simulator.
4. Switch to a Manager (`Dapur & cerita.`) or Admin (`/admin`) account to process incoming orders, inspect sales charts, manage menus/promotions, and monitor the background job queue.
5. For local frontend development with Vite HMR proxying `/api` to the backend on `http://localhost:5280`:
   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

## Environment Variables

The application reads runtime secrets and deployment configuration from `.env` (generated by `scripts/setup.ps1` and excluded from version control). Do not expose `PAYMENT_WEBHOOK_SECRET` or `DB_PASSWORD` in frontend `VITE_*` variables.

| Variable | Description | Example |
|---|---|---|
| `DB_PASSWORD` | PostgreSQL password for user `foodorder` | `generate-with-setup-script` |
| `DEMO_PASSWORD` | Initial password assigned to seeded demo accounts on first boot | `FoodOrder123!` |
| `PAYMENT_WEBHOOK_SECRET` | Secret key (32+ chars) used for HMAC-SHA256 payment webhook signatures | `generate-at-least-32-random-characters` |
| `PAYMENT_SANDBOX` | Enables local payment and refund simulators (`true` or `false`) | `true` |
| `SEED_DEMO` | Seeds demo restaurants, menus, promos, and accounts when `users` is empty | `true` |
| `PUBLIC_URL` | Exact browser origin allowed by `RequestGuard` for mutating requests | `http://localhost:4280` |
| `SECURE_COOKIE` | Sets the `Secure` flag on `foodorder_session` cookies (use `true` on HTTPS) | `false` |

Example `.env` template ([.env.example](.env.example)):

```env
DB_PASSWORD=generate-with-setup-script
DEMO_PASSWORD=FoodOrder123!
PAYMENT_WEBHOOK_SECRET=generate-at-least-32-random-characters
PAYMENT_SANDBOX=true
SEED_DEMO=true
PUBLIC_URL=http://localhost:4280
SECURE_COOKIE=false
```

## API Documentation

All endpoints are served under `/api` using JSON payloads and `foodorder_session` HttpOnly cookies. See [docs/API.md](docs/API.md) for the complete reference.

| Method | Endpoint | Description | Authentication |
|---|---|---|---|
| `POST` | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/refresh` | Account registration, session cookie issuance, revocation, and refresh | Public / Session |
| `GET` | `/api/categories`, `/api/restaurants`, `/api/restaurants/{id}/menu`, `/api/promotions` | Public catalog discovery with radius, category, rating, price, and pagination filters | Public |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/cart`, `/api/cart/items`, `/api/cart/items/{id}`, `/api/cart/items/all` | Persistent customer cart management with variant, add-on, and single-restaurant checks | `CUSTOMER` |
| `POST` | `/api/checkout/preview`, `/api/orders` | Server-side quote fingerprint calculation and idempotent order creation (`Idempotency-Key`) | `CUSTOMER` |
| `POST` | `/api/payments`, `/api/payments/{id}/simulate`, `/api/payments/webhook/sandbox` | Payment session creation, sandbox simulation, and HMAC-SHA256 raw webhook ingestion | `CUSTOMER` / HMAC Signature |
| `GET` / `PATCH` / `POST` | `/api/restaurant/dashboard`, `/api/restaurant/orders/{id}/status`, `/api/restaurant/menu-items`, `/api/restaurant/reports/sales/export` | Restaurant fulfillment transitions, menu/category/staff management, and CSV sales export | `STAFF` / `MANAGER` |
| `GET` / `POST` / `PATCH` | `/api/admin/dashboard`, `/api/admin/restaurants`, `/api/admin/users`, `/api/admin/promotions`, `/api/admin/orders/{id}/refund`, `/api/admin/jobs/{id}/retry`, `/api/admin/settings` | Platform governance, administrative partial refunds, audit log inspection, job retry, and fee settings | `ADMIN` |

Example order creation request:

```http
POST /api/orders
Idempotency-Key: checkout-unique-key-001
Content-Type: application/json

{
  "address_id": "customerhome",
  "promo_code": "MAKANHEMAT",
  "payment_method": "QRIS",
  "fingerprint": "value-from-preview"
}
```

Example consistent error response:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Penjelasan yang aman untuk pengguna."
  }
}
```

## Database Configuration

PostgreSQL 17 is the single source of truth for users, sessions, addresses, restaurants, menus, carts, promotions, orders, payments, refunds, notifications, reviews, audit logs, operational settings, and durable background jobs (`backend/src/main/resources/db/migration/V1__schema.sql` and `V2__refine_demo_menu.sql`). Redis 7.4 caches public catalog queries for 60 seconds and acts as a non-blocking job queue.

1. Flyway executes schema migrations automatically when the `backend` Spring Boot service starts.
2. When `SEED_DEMO=true` and the `users` table is empty, `DemoSeed` populates demo accounts, 36 restaurants, menus, promotions, and operational history.
3. To create a custom-format PostgreSQL backup archive in `backups/` (ignored by Git):
   ```powershell
   .\scripts\backup.ps1
   ```
4. To atomically restore a backup archive and flush the Redis FoodOrder cache namespace:
   ```powershell
   .\scripts\restore.ps1 -BackupFile .\backups\foodorder-YYYYMMDD-HHMMSS.dump
   ```

## Authentication & Authorization

Authentication is implemented via server-side sessions backed by PostgreSQL rather than browser `localStorage` tokens, paired with `RequestGuard` origin enforcement and per-IP auth rate limiting.

- **Session & Password Security**: Passwords are hashed with BCrypt (cost 10). Login issues a random token stored as a SHA-256 digest in `sessions` and delivered in an `HttpOnly`, `SameSite=Lax` cookie (`foodorder_session`) with a 7-day lifetime. Logout, suspension, and password resets revoke active sessions.
- **Cross-Site & Abuse Guards**: `RequestGuard` rejects mutating requests with mismatched `Origin` headers or `Sec-Fetch-Site: cross-site` (excluding signed payment webhooks) and rate-limits `/api/auth/*` mutations at 40 requests per minute per IP.
- **Role-Based Access Control (RBAC)**:
  - `CUSTOMER`: Discovery, persistent cart, address book, checkout, payments, order tracking, cancellations, reorders, and one review per completed order.
  - `STAFF`: Restaurant overview, paid order fulfillment transitions up to `ON_DELIVERY`, and menu item availability toggles scoped to `restaurant_id`.
  - `MANAGER`: Full `STAFF` permissions plus `COMPLETED` status confirmation, menu/category CRUD, staff provisioning, restaurant profile editing, and CSV sales reports.
  - `ADMIN`: Platform-wide restaurant approval/suspension, user suspension, global categories, promo configuration, cross-restaurant transactions, partial refunds, audit logs, job retries, and global fee/SLA settings.

## Testing

The repository includes two automated Python integration suites targeting the running Docker Compose stack, along with saved machine-readable verification reports in [docs/acceptance-results.json](docs/acceptance-results.json) and [docs/management-acceptance-results.json](docs/management-acceptance-results.json) (see [docs/VALIDATION.md](docs/VALIDATION.md) for recorded run details).

- **Core Commerce & Resilience Suite (`scripts/acceptance.py --resilience`)**: Covers 16 verification groups including RBAC isolation, Haversine coverage, cart rules, quote fingerprint drift, order idempotency, HMAC webhook verification, fulfillment transitions, refunds, concurrent promo quota locking, Redis outage fallback, and dead-letter job retry.
- **Management & Scheduler Suite (`scripts/management_acceptance.py`)**: Covers 10 verification groups including global/restaurant catalog CRUD, staff session revocation, restaurant onboarding/suspension, CSV export validation, and worker-driven payment/restaurant expiration.

Run the acceptance suites against a running stack on `http://127.0.0.1:4280`:

```bash
python scripts/acceptance.py --resilience
python scripts/management_acceptance.py
```

## Build & Deployment

All services are packaged into multi-stage Docker images defined in `backend/Dockerfile` (Maven 3.9 + Eclipse Temurin 21 JRE Alpine) and `frontend/Dockerfile` (Node 22 Alpine + Nginx 1.28 Alpine) and wired together in [compose.yml](compose.yml).

1. Build and validate the frontend production bundle locally:
   ```bash
   cd frontend
   npm ci
   npm run build
   ```
2. Build the backend JAR locally with Maven:
   ```bash
   cd backend
   mvn -B package
   ```
3. Launch or update the containerized stack via Docker Compose:
   ```bash
   docker compose up -d --build
   ```

## Contributing

Contributions are welcome to improve platform capabilities, test coverage, or operational tooling.

1. Fork the repository.
2. Create a feature or fix branch (`git checkout -b feature/your-feature`).
3. Make and test your changes against the local stack.
4. Commit and push your branch (`git push origin feature/your-feature`).
5. Open a pull request with a clear summary of your changes and verification results.

## License

This project is licensed under the MIT License.
See the [LICENSE](LICENSE) file for details.

## Author & Contact

**Yohanes Dimas Pratama**

- GitHub: [github.com/weztcy](https://github.com/weztcy)
- Portfolio: [yohanesdimas.com](https://yohanesdimas.com)
- LinkedIn: [linkedin.com/in/yohanes-dimas](https://www.linkedin.com/in/yohanes-dimas)
