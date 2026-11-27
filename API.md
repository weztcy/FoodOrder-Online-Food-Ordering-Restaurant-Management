# FoodOrder — API Documentation

FoodOrder is a multi-role online food ordering and restaurant management platform (*Customer*, *Staff*, *Manager*, *Admin*). The system covers account authentication and verification, restaurant discovery & menu catalog (with Redis caching), validated shopping cart, *checkout* with idempotency keys, *sandbox* payment integration and HMAC-SHA256 webhooks, restaurant operations management (orders, menu, categories, staff, sales reports), as well as a platform administration panel and outbox *background worker*.

The backend is built with the following stack:
- **Language & Framework:** Java 21, Spring Boot `3.5.7` (`spring-boot-starter-web`, `spring-boot-starter-jdbc`, `spring-boot-starter-data-redis`, `spring-boot-starter-actuator`, `spring-security-crypto`)
- **Database & Migrations:** PostgreSQL 17 (`JdbcTemplate` + Flyway migrations `V1__schema.sql`, `V2__refine_demo_menu.sql`)
- **Cache & Queue:** Redis 7.4 (60-second TTL catalog cache + background job queue with PostgreSQL `background_jobs` outbox table *fallback*)
- **Default Port:** `8080` internal container (exposed to `127.0.0.1:5280` in Docker Compose, or `http://localhost:4280` via frontend Nginx proxy)

---

## 1. General Information & Base URL

- **Direct Backend (Docker port mapping):** `http://127.0.0.1:5280/api` (internal container port `8080`)
- **Nginx Frontend Proxy (Docker Compose):** `http://localhost:4280/api` (`frontend` forwards `/api/` to `http://backend:8080`)
- **Development Vite Proxy:** `/api` and `/actuator` forwarded to `http://localhost:5280`
- **Route Prefix:** All business endpoints use the `/api` prefix, except the Spring Boot Actuator health probe at `/actuator/health`.

### Request & Response Format
- **Request Content-Type:** `application/json` (except webhooks which accept raw JSON strings with `consumes = "application/json"`). There are no `multipart/form-data` file upload endpoints.
- **Response Content-Type:**
  - Standard: `application/json`
  - Restaurant sales export (`GET /api/restaurant/reports/sales/export`): `text/csv` with `Content-Disposition: attachment; filename=foodorder-sales.csv`.
- **Timestamp & Date Format:**
  - JSON timestamps: ISO-8601 UTC (`spring.jackson.time-zone: UTC`), converted from PostgreSQL `timestamptz` columns via `Timestamp.toInstant().toString()`.
  - Report date filters (`from`, `to`): `YYYY-MM-DD` (evaluated in the `Asia/Jakarta` timezone).
- **ID Type:** UUID v4 string (`UUID.randomUUID().toString()`).
- **Currency Unit:** Integer (Indonesian Rupiah / IDR, `bigint` in PostgreSQL).

---

## 2. Authentication & Authorization

### Authentication Mechanism
- FoodOrder uses an **HttpOnly Session Cookie** backed by the `sessions` table in PostgreSQL (`token_hash` is a SHA-256 hex digest of two concatenated random UUIDs; **7-day** validity).
- **Cookie Name:** `foodorder_session`
  - Properties: `httpOnly: true`, `secure: app.secure-cookie` (`SECURE_COOKIE`), `sameSite: "Lax"`, `path: "/"`, `maxAge: 7 days` (or `0` on logout).
- **Sending Credentials:** The browser/client automatically sends the `foodorder_session` cookie on every request.
- **Cross-Site Request Protection (`RequestGuard`):**
  - For any non-GET/HEAD/OPTIONS request (except `/api/payments/webhook/**`), if the `Origin` header is present and does not match `PUBLIC_URL` (`app.public-url`, default `http://localhost:4280`), or if `Sec-Fetch-Site` is `cross-site`, the request is immediately rejected with `403`.
- **Login, Refresh, Logout Flow:**
  - **Login (`POST /api/auth/login`):** Matches `email` or `phone` and password (`BCryptPasswordEncoder(10)`). Only accounts with `status = 'ACTIVE'` can log in. Sets the `foodorder_session` cookie.
  - **Refresh (`POST /api/auth/refresh`):** Validates the current active session, deletes the old session token, issues a new 7-day session token & cookie, and returns the user profile.
  - **Logout (`POST /api/auth/logout`):** Deletes the `sessions` row matching `token_hash` and clears the `foodorder_session` cookie (`maxAge=0`).

### Roles & Permissions Table (RBAC)
Checked via `auth.require(req, roles...)` in `AuthService.java`:

| Role | Description & Data Association | Primary Permissions |
| :--- | :--- | :--- |
| **Public (No Auth)** | Unauthenticated visitors | `/actuator/health`, `/api/categories`, `/api/config`, `/api/restaurants*`, `/api/promotions`, `/api/auth/login`, `/api/auth/register`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/payments/webhook/sandbox` (HMAC signature required) |
| **Authenticated (All Roles)** | `CUSTOMER`, `STAFF`, `MANAGER`, `ADMIN` | `/api/auth/logout`, `/api/auth/refresh`, `/api/me`, `/api/auth/verification`, `/api/auth/verify`, `/api/notifications*`, `/api/orders/{id}` (with ownership/restaurant authorization) |
| **`CUSTOMER`** | Customer user (`restaurant_id` = `null`) | Delivery addresses (`/api/addresses*`), cart (`/api/cart*`), checkout & orders (`/api/checkout/preview`, `/api/orders*`, `/api/orders/{id}/cancel`, `/api/orders/{id}/reorder`, `/api/orders/{id}/review`), payments (`/api/payments*`) |
| **`STAFF`** | Restaurant operational staff (`restaurant_id` required) | Restaurant dashboard, view restaurant profile, manage order list & update restaurant order status (except `COMPLETED`), view menu & toggle `availability`, view menu categories |
| **`MANAGER`** | Restaurant manager/owner (`restaurant_id` required) | All `STAFF` permissions **plus**: edit restaurant profile, complete orders (`COMPLETED`), add/edit/archive menu items & menu categories, manage restaurant `STAFF`/`MANAGER` accounts, view & export restaurant sales reports |
| **`ADMIN`** | Platform administrator (`restaurant_id` = `null`) | All `/api/admin/*` endpoints: platform dashboard, manage users, create/manage restaurant status, global food categories, promos, global transactions/orders, administrative refunds, audit logs, background jobs, internal health check, and fee/timeout settings |

---

## 3. Standard Response Format & Error Handling

### Success Response Pattern
The API returns JSON directly without a global wrapper:
- **Single Resource / Detail:** JSON map object (`{ "id": "...", ... }`) or `{ "ok": true }`.
- **List (without pagination):** Direct JSON array `[ { ... }, ... ]` (e.g., `/api/categories`, `/api/addresses`, `/api/notifications`, `/api/restaurants/{id}/reviews`, `/api/promotions`, `/api/restaurant/menu-items`, `/api/restaurant/categories`, `/api/restaurant/staff`, `/api/admin/restaurants`, `/api/admin/categories`, `/api/admin/promotions*`).
- **Paginated List:**
  - `/api/restaurants`: `{ "items": [...], "total": N, "page": 1, "size": 12 }`
  - `/api/restaurants/{id}/menu`: `{ "items": [...], "categories": [...], "total": N }`
  - `/api/orders`, `/api/restaurant/orders`, `/api/admin/users`, `/api/admin/orders`, `/api/admin/audit-logs`: `{ "items": [...], "total": N }`

### Error Response Pattern
Handled by `@RestControllerAdvice` in `Errors.java` and `RequestGuard.java`:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Field name harus 2–100 karakter."
  }
}
```
Error codes produced by `Errors.java` / `RequestGuard.java` / `ApiException.java`:
- `VALIDATION_ERROR` (`400`) — Input/business validation (`ApiException.bad` / `ApiException.check`)
- `INVALID_INPUT` (`400`) — Malformed JSON or mismatched URL parameter type (`HttpMessageNotReadableException`, `MethodArgumentTypeMismatchException`)
- `UNAUTHENTICATED` (`401`) — Missing / expired session cookie / inactive account
- `INVALID_CREDENTIALS` (`401`) — Incorrect email/phone or password
- `INVALID_SIGNATURE` (`401`) — Invalid payment webhook HMAC-SHA256 signature
- `FORBIDDEN` (`403`) — User role not permitted
- `REQUEST_BLOCKED` (`403` or `429`) — Rejected by `RequestGuard` (cross-site or rate limit)
- `NOT_FOUND` (`404`) — Data not found, unauthorized, or sandbox disabled
- `DATA_CONFLICT` (`409`) — PostgreSQL constraint violation (duplicate email, phone, promo code, duplicate review per order, etc.)
- `CART_RESTAURANT_CONFLICT` (`409`) — Adding an item from a different restaurant to the cart without `replace: true`
- `QUOTE_CHANGED` (`409`) — Checkout `fingerprint` changed during `POST /api/orders`
- `PAYMENT_FINAL` (`409`) — Webhook received a new status for an already-finalized payment (`!= PENDING`)
- `INTERNAL_ERROR` (`500`) — Unexpected server error
- `PROVIDER_REQUIRED` (`503`) — Production email/verification/gateway feature called when `app.sandbox = false`

### HTTP Status Code Table
| Status Code | Condition |
| :--- | :--- |
| `200 OK` | All successful endpoints (controllers do not use `201 Created`) |
| `400 Bad Request` | Input validation failed, unreadable JSON, or business flow rule violation |
| `401 Unauthorized` | Not logged in, invalid session, wrong credentials, or invalid webhook signature |
| `403 Forbidden` | Role access denied or cross-site request blocked by `RequestGuard` |
| `404 Not Found` | Resource not found, hidden due to authorization, or `/simulate` when `sandbox=false` |
| `409 Conflict` | DB data conflict, different restaurant in cart, checkout quote changed, or payment already final |
| `429 Too Many Requests` | Rate limit exceeded on mutating `/api/auth/*` endpoints (>40 req/min/IP) |
| `500 Internal Server Error` | Unexpected error |
| `503 Service Unavailable` | `PAYMENT_SANDBOX=false` on forgot-password, verification, or order creation flows |

---

## 4. Endpoint Summary (Quick Reference)

| Module | Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- | :--- |
| Infrastructure | `GET` | `/actuator/health` | Public | Spring Boot Actuator health probe |
| Auth & Profile | `POST` | `/api/auth/login` | Public (Rate Limit) | Login with email/phone & password |
| Auth & Profile | `POST` | `/api/auth/register` | Public (Rate Limit) | Register new `CUSTOMER` account |
| Auth & Profile | `POST` | `/api/auth/logout` | Public/Auth (Rate Limit) | Delete session & clear cookie |
| Auth & Profile | `POST` | `/api/auth/refresh` | Auth (Rate Limit) | Rotate session & extend 7-day expiry |
| Auth & Profile | `GET` | `/api/me` | Auth | Get current account profile |
| Auth & Profile | `PATCH` | `/api/me` | Auth | Update account name & phone number |
| Auth & Profile | `POST` | `/api/auth/forgot-password` | Public (Rate Limit) | Generate password reset token (`demo_token` in sandbox) |
| Auth & Profile | `POST` | `/api/auth/reset-password` | Public (Rate Limit) | Reset password with token & delete all sessions |
| Auth & Profile | `POST` | `/api/auth/verification` | Auth (Rate Limit) | Generate account verification token (`demo_token` in sandbox) |
| Auth & Profile | `POST` | `/api/auth/verify` | Auth (Rate Limit) | Verify account with token |
| Addresses | `GET` | `/api/addresses` | `CUSTOMER` | List customer delivery addresses |
| Addresses | `POST` | `/api/addresses` | `CUSTOMER` | Add new delivery address |
| Addresses | `PATCH` | `/api/addresses/{id}` | `CUSTOMER` | Update delivery address |
| Addresses | `DELETE` | `/api/addresses/{id}` | `CUSTOMER` | Delete delivery address |
| Notifications | `GET` | `/api/notifications` | Auth | List up to 100 latest notifications |
| Notifications | `PATCH` | `/api/notifications/{id}/read` | Auth | Mark one notification (or `all`) as read |
| Catalog | `GET` | `/api/categories` | Public | List active food categories (cached) |
| Catalog | `GET` | `/api/config` | Public | Public configuration (`cancellation_minutes`, `payment_minutes`, `delivery_base`) |
| Catalog | `GET` | `/api/restaurants` | Public | Search & filter active restaurants (cached) |
| Catalog | `GET` | `/api/restaurants/{id}` | Public | Get single active restaurant details (cached) |
| Catalog | `GET` | `/api/restaurants/{id}/menu` | Public | Paginated restaurant menu & category list (cached) |
| Catalog | `GET` | `/api/restaurants/{id}/reviews` | Public | List up to 50 latest restaurant reviews |
| Catalog | `GET` | `/api/promotions` | Public | List active public promos with remaining quota |
| Reviews | `POST` | `/api/orders/{id}/review` | `CUSTOMER` | Submit review (rating 1–5) for `COMPLETED` order |
| Cart | `GET` | `/api/cart` | `CUSTOMER` | Get cart contents with latest price validation |
| Cart | `POST` | `/api/cart/items` | `CUSTOMER` | Add menu item (+ variant & add-ons) to cart |
| Cart | `PATCH` | `/api/cart/items/{id}` | `CUSTOMER` | Update cart item quantity and note |
| Cart | `DELETE` | `/api/cart/items/{id}` | `CUSTOMER` | Remove one item (or `all` to clear cart) |
| Orders | `POST` | `/api/checkout/preview` | `CUSTOMER` | Calculate fee breakdown, delivery, promo, & `fingerprint` |
| Orders | `POST` | `/api/orders` | `CUSTOMER` + Idempotency | Create new order & payment |
| Orders | `GET` | `/api/orders` | `CUSTOMER` | List customer orders (`all`/`active`/`history`) |
| Orders | `GET` | `/api/orders/{id}` | Auth (Scoped) | Full order details (`history`, `payment`, `refunds`, `review`) |
| Orders | `POST` | `/api/orders/{id}/cancel` | `CUSTOMER` | Cancel order within cancellation window |
| Orders | `POST` | `/api/orders/{id}/reorder` | `CUSTOMER` | Re-add past order items into empty cart |
| Payments | `POST` | `/api/payments` | `CUSTOMER` + Idempotency | Get payment object for an `order_id` |
| Payments | `POST` | `/api/payments/{id}/simulate` | `CUSTOMER` (Sandbox) | Simulate payment webhook from sandbox gateway |
| Payments | `POST` | `/api/payments/webhook/sandbox` | Public (HMAC Signature) | Payment status update webhook endpoint |
| Restaurant | `GET` | `/api/restaurant/dashboard` | `MANAGER`, `STAFF` | Sales summary & today's order statistics |
| Restaurant | `GET` | `/api/restaurant/profile` | `MANAGER`, `STAFF` | Own restaurant profile details |
| Restaurant | `PATCH` | `/api/restaurant/profile` | `MANAGER` | Update restaurant profile, hours, location, open status |
| Restaurant | `GET` | `/api/restaurant/orders` | `MANAGER`, `STAFF` | List incoming (paid) orders |
| Restaurant | `PATCH` | `/api/restaurant/orders/{id}/status` | `MANAGER`, `STAFF` | Advance/reject restaurant order workflow status |
| Restaurant | `GET` | `/api/restaurant/menu-items` | `MANAGER`, `STAFF` | List active (non-archived) restaurant menu items |
| Restaurant | `POST` | `/api/restaurant/menu-items` | `MANAGER` | Add new menu item |
| Restaurant | `PATCH` | `/api/restaurant/menu-items/{id}` | `MANAGER` | Update menu item |
| Restaurant | `PATCH` | `/api/restaurant/menu-items/{id}/availability` | `MANAGER`, `STAFF` | Toggle menu item `available` status |
| Restaurant | `DELETE` | `/api/restaurant/menu-items/{id}` | `MANAGER` | Archive menu item (`archived=true, available=false`) |
| Restaurant | `GET` | `/api/restaurant/categories` | `MANAGER`, `STAFF` | List restaurant menu categories |
| Restaurant | `POST` | `/api/restaurant/categories` | `MANAGER` | Add restaurant menu category |
| Restaurant | `PATCH` | `/api/restaurant/categories/{id}` | `MANAGER` | Update restaurant menu category |
| Restaurant | `DELETE` | `/api/restaurant/categories/{id}` | `MANAGER` | Deactivate menu category (`active=false`) |
| Restaurant | `GET` | `/api/restaurant/staff` | `MANAGER` | List restaurant staff & managers |
| Restaurant | `POST` | `/api/restaurant/staff` | `MANAGER` | Add new staff or manager account for restaurant |
| Restaurant | `PATCH` | `/api/restaurant/staff/{id}` | `MANAGER` | Update staff status (`ACTIVE`/`SUSPENDED`) & role |
| Restaurant | `GET` | `/api/restaurant/reports/sales` | `MANAGER` | Restaurant sales report by date range |
| Restaurant | `GET` | `/api/restaurant/reports/sales/export` | `MANAGER` | Download daily sales report as CSV |
| Admin | `GET` | `/api/admin/dashboard` | `ADMIN` | Global transaction summary & platform metrics |
| Admin | `GET` | `/api/admin/users` | `ADMIN` | List all users with search & pagination |
| Admin | `PATCH` | `/api/admin/users/{id}` | `ADMIN` | Activate/suspend non-admin account |
| Admin | `GET` | `/api/admin/restaurants` | `ADMIN` | List all restaurants (max 200) |
| Admin | `POST` | `/api/admin/restaurants` | `ADMIN` | Register new restaurant along with its manager account |
| Admin | `PATCH` | `/api/admin/restaurants/{id}` | `ADMIN` | Moderate/update restaurant status |
| Admin | `GET` | `/api/admin/categories` | `ADMIN` | List all global food categories |
| Admin | `POST` | `/api/admin/categories` | `ADMIN` | Add global food category |
| Admin | `PATCH` | `/api/admin/categories/{id}` | `ADMIN` | Update global food category (syncs to restaurants) |
| Admin | `GET` | `/api/admin/promotions/customers` | `ADMIN` | List customers for targeted promo codes |
| Admin | `GET` | `/api/admin/promotions` | `ADMIN` | List all promos |
| Admin | `POST` | `/api/admin/promotions` | `ADMIN` | Create new promo code |
| Admin | `PATCH` | `/api/admin/promotions/{id}` | `ADMIN` | Update promo code |
| Admin | `GET` | `/api/admin/orders` / `/api/admin/transactions` | `ADMIN` | Paginated list of global orders/transactions |
| Admin | `POST` | `/api/admin/orders/{id}/refund` | `ADMIN` | Issue full or partial refund for terminal orders |
| Admin | `GET` | `/api/admin/audit-logs` | `ADMIN` | Paginated system audit logs |
| Admin | `GET` | `/api/admin/jobs` | `ADMIN` | List 100 latest jobs & `background_jobs` status metrics |
| Admin | `POST` | `/api/admin/jobs/{id}/retry` | `ADMIN` | Retry a `DEAD` job by resetting it to `PENDING` |
| Admin | `GET` | `/api/admin/health` | `ADMIN` | PostgreSQL, Redis, payment mode, & cache status |
| Admin | `GET` | `/api/admin/settings` | `ADMIN` | Get platform fee & timeout settings |
| Admin | `PATCH` | `/api/admin/settings` | `ADMIN` | Update platform fee & timeout settings |

---

## 5. Endpoint Details by Module

### 5.1 System Health

#### `GET /actuator/health`
- **Description & Business Logic:** Built-in Spring Boot Actuator healthcheck endpoint (`management.endpoint.health.show-details: never`, `probes.enabled: true`) used by Docker Compose to monitor backend readiness.
- **Access:** Public.
- **Success Response (`200 OK`):** `{ "status": "UP" }`

---

### 5.2 Authentication, Profile, Addresses & Notifications

#### `POST /api/auth/login`
- **Description & Business Logic:** Authenticates a user by matching `email` (lowercased input) against `email` or `phone`, verifies `password` (BCrypt), and ensures `status = 'ACTIVE'`. Issues the `foodorder_session` cookie.
- **Access:** Public (`RequestGuard` rate limit: max 40 req/min/IP).
- **Request Body:**
  | Name | Type | Required | Validation / Rules | Description |
  | :--- | :--- | :--- | :--- | :--- |
  | `email` | string | Yes | 3–200 characters | Registered email or phone number |
  | `password` | string | Yes | 1–72 characters | Password |
- **Success Response (`200 OK`):** User object (`id`, `name`, `email`, `phone`, `role`, `restaurant_id`, `status`, `verified`, `created_at`) without `password_hash`.
- **Error Response:** `400`, `401` (`INVALID_CREDENTIALS`), `429`.

#### `POST /api/auth/register`
- **Description & Business Logic:** Registers a new account with role `CUSTOMER` and immediately creates a login session (`Set-Cookie: foodorder_session`).
- **Access:** Public (Rate limit).
- **Request Body:**
  | Name | Type | Required | Validation / Rules | Description |
  | :--- | :--- | :--- | :--- | :--- |
  | `name` | string | Yes | 2–100 characters | Full name |
  | `email` | string | Yes | 5–200 chars, valid email format, auto-lowercased | Unique email |
  | `phone` | string | Yes | 9–20 chars, regex `\+?[0-9 -]{9,20}` | Unique phone number |
  | `password` | string | Yes | 8–72 characters (max 72 UTF-8 bytes) | Password |
- **Success Response (`200 OK`):** `{ "id", "name", "email", "phone", "role": "CUSTOMER", "restaurant_id": null, "verified": false }`.
- **Error Response:** `400`, `409` (`DATA_CONFLICT` if email/phone is duplicate), `429`.

#### `POST /api/auth/logout`
- **Description & Business Logic:** Deletes the session in the database based on the current cookie and clears the `foodorder_session` cookie.
- **Access:** Public / Authenticated (Rate limit).
- **Success Response (`200 OK`):** `{ "ok": true }`

#### `POST /api/auth/refresh`
- **Description & Business Logic:** Refreshes the active session: deletes the old token in `sessions` and issues a new 7-day cookie.
- **Access:** Authenticated (Rate limit).
- **Success Response (`200 OK`):** Active user profile object.
- **Error Response:** `401`, `429`.

#### `GET /api/me` and `PATCH /api/me`
- **Description & Business Logic:** `GET` retrieves current account data; `PATCH` updates `name` (2–100 chars) and `phone` (`\+?[0-9 -]{9,20}`).
- **Access:** Authenticated.
- **Success Response (`200 OK`):** User object (`id`, `name`, `email`, `phone`, `role`, `restaurant_id`, `status`, `verified`).
- **Error Response:** `400`, `401`, `409` (phone number already used by another user).

#### `POST /api/auth/forgot-password`
- **Description & Business Logic:** Prepares a password reset token (`kind = 'RESET'`, valid for 15 minutes) and invalidates previous reset tokens for the user. In sandbox mode (`PAYMENT_SANDBOX=true`), returns `demo_token`; in non-sandbox mode, returns `503`.
- **Access:** Public (Rate limit).
- **Request Body:** `{ "email": "user@example.com" }` (valid email 5–200 chars).
- **Success Response (`200 OK`):** `{ "message": "Jika akun terdaftar, instruksi pemulihan akan disiapkan.", "demo_token": "..." }` (`demo_token` only appears if email is found and `sandbox=true`).
- **Error Response:** `400`, `429`, `503` (`PROVIDER_REQUIRED`).

#### `POST /api/auth/reset-password`
- **Description & Business Logic:** Changes the password using an unused, unexpired reset token, marks the token as `used_at = now()`, and deletes all user login sessions.
- **Access:** Public (Rate limit).
- **Request Body:** `{ "token": "<10-200 char>", "password": "<8-72 char>" }`.
- **Success Response (`200 OK`):** `{ "ok": true }`
- **Error Response:** `400`, `429`.

#### `POST /api/auth/verification` and `POST /api/auth/verify`
- **Description & Business Logic:** `POST /api/auth/verification` issues an email verification token (`kind='VERIFY'`, valid for 15 minutes, returning `{ "demo_token": "..." }` in sandbox mode or `503` in non-sandbox). `POST /api/auth/verify` validates `{ "token": "<10-200 char>" }` and sets `users.verified = true`.
- **Access:** Authenticated (Rate limit).
- **Success Response (`200 OK`):** `{ "demo_token": "..." }` (on `/verification`) or `{ "ok": true }` (on `/verify`).
- **Error Response:** `400`, `401`, `429`, `503`.

#### `GET /api/addresses`, `POST /api/addresses`, `PATCH /api/addresses/{id}`, `DELETE /api/addresses/{id}`
- **Description & Business Logic:** Manages delivery addresses for `CUSTOMER` (`ORDER BY is_default DESC, label`). When saving (`POST`/`PATCH`), if `is_default: true`, other default addresses are automatically set to `false`.
- **Access:** Role `CUSTOMER`.
- **Request Body (`POST` & `PATCH`):**
  | Name | Type | Required | Validation / Rules | Description |
  | :--- | :--- | :--- | :--- | :--- |
  | `label` | string | Yes | 2–50 characters | Address label (e.g., Home, Office) |
  | `recipient` | string | Yes | 2–100 characters | Recipient name |
  | `phone` | string | Yes | 9–20 chars, regex `\+?[0-9 -]{9,20}` | Recipient phone number |
  | `address` | string | Yes | 8–500 characters | Full address |
  | `notes` | string | No | 0–300 characters | Landmark/courier notes |
  | `area` | string | Yes | 2–100 characters | Area/district |
  | `latitude` | number \| string | Yes | Finite `-90` to `90` | Latitude |
  | `longitude` | number \| string | Yes | Finite `-180` to `180` | Longitude |
  | `is_default` | boolean | No | `true` / `false` | Set as primary address |
- **Success Response (`200 OK`):** Array of addresses (`GET`), address object (`POST`/`PATCH`), or `{ "ok": true }` (`DELETE`).
- **Error Response:** `400`, `401`, `403`, `404` (`PATCH` if address not found/not owned by user).

#### `GET /api/notifications` & `PATCH /api/notifications/{id}/read`
- **Description & Business Logic:** `GET` retrieves up to 100 latest notifications for the user. `PATCH` marks a specific notification as read (`read_at = now()`), or all unread notifications if path parameter `id` is `"all"`.
- **Access:** Authenticated.
- **Success Response (`200 OK`):** Array of notifications (`GET`) or `{ "ok": true }` (`PATCH`).

---

### 5.3 Public Catalog & Reviews

#### `GET /api/categories`
- **Description & Business Logic:** Retrieves active food categories (`active = true`, cached in Redis for 60 seconds).
- **Access:** Public.
- **Success Response (`200 OK`):** Array of category objects (`id`, `name`, `emoji`, `sort_order`, `active`).

#### `GET /api/config`
- **Description & Business Logic:** Returns public settings for the frontend: `cancellation_minutes`, `payment_minutes`, and `delivery_base`.
- **Access:** Public.
- **Success Response (`200 OK`):** `{ "cancellation_minutes": "10", "payment_minutes": "15", "delivery_base": "8000" }`.

#### `GET /api/restaurants`
- **Description & Business Logic:** Discovers `ACTIVE` restaurants whose categories are active (cached in Redis for 60 seconds per query combination). Supports text search (`name`/`description`), category, price level, minimum rating, area, coordinate distance (Haversine `<= radius_km`), sorting, and pagination.
- **Access:** Public.
- **Query Parameters:**
  | Name | Type | Required | Default / Rules | Description |
  | :--- | :--- | :--- | :--- | :--- |
  | `q` | string | No | `""` | Keyword in restaurant name or description |
  | `category` | string | No | `""` | Exact food category name |
  | `price` | integer | No | `0`–`3` (default `0` = all) | Price level (`1`–`3`) |
  | `rating` | number | No | `0`–`5` (default `0`) | Minimum rating |
  | `area` | string | No | `""` | Area filter (case-insensitive exact match) |
  | `latitude`, `longitude` | number | No | Both required if used | Filter restaurants serving radius to this coordinate |
  | `sort` | string | No | `relevance` (default: open first then rating), `rating`, `price` | Sort order |
  | `page` | integer | No | `1`–`10000` (default `1`) | Page number |
  | `size` | integer | No | `1`–`60` (default `12`) | Items per page |
- **Success Response (`200 OK`):** `{ "items": [...], "total": 10, "page": 1, "size": 12 }`

#### `GET /api/restaurants/{id}`
- **Description & Business Logic:** Retrieves details of a single restaurant with `status = 'ACTIVE'` (cached 60 seconds).
- **Access:** Public.
- **Success Response (`200 OK`):** Restaurant object.
- **Error Response:** `404` if not found or not `ACTIVE`.

#### `GET /api/restaurants/{id}/menu`
- **Description & Business Logic:** Retrieves non-archived menu items (`archived = false`) in active categories belonging to an `ACTIVE` restaurant, along with menu categories (cached 60 seconds).
- **Access:** Public.
- **Query Parameters:** `page` (default `1`, `1`–`9999`), `size` (default `60`, `1`–`100`).
- **Success Response (`200 OK`):** `{ "items": [...], "categories": [...], "total": N }`.

#### `GET /api/restaurants/{id}/reviews`
- **Description & Business Logic:** Retrieves up to 50 latest restaurant reviews along with reviewer `name`.
- **Access:** Public.

#### `GET /api/promotions`
- **Description & Business Logic:** Retrieves active public promos (`customer_id IS NULL`) within `starts_at <= now < ends_at` that still have remaining quota (`used < quota`).
- **Access:** Public.

#### `POST /api/orders/{id}/review`
- **Description & Business Logic:** Submits a review (1 per order due to unique constraint `reviews.order_id`) for a `CUSTOMER` order with status `COMPLETED`. Automatically recalculates the restaurant's average `rating` and `review_count` and invalidates the catalog cache.
- **Access:** Role `CUSTOMER`.
- **Request Body:**
  | Name | Type | Required | Validation / Rules | Description |
  | :--- | :--- | :--- | :--- | :--- |
  | `rating` | integer | Yes | `1`–`5` | Star rating |
  | `comment` | string | Yes | 3–1000 characters | Review text |
- **Success Response (`200 OK`):** `{ "ok": true }`
- **Error Response:** `400`, `401`, `403`, `404` (order not found/not `COMPLETED`), `409` (already reviewed).

---

### 5.4 Shopping Cart (`Cart`)

All cart endpoints are restricted to `CUSTOMER` and locked with `SELECT ... FOR UPDATE` on the `carts` table.

#### `GET /api/cart`
- **Description & Business Logic:** Retrieves customer cart contents along with restaurant info and latest price calculations for each item (`unit_price`, `line_total`, `option_labels`, `valid`). If an item/variant/add-on is no longer available, it is marked `valid: false` with an `error` message and excluded from `subtotal`.
- **Access:** `CUSTOMER`.
- **Success Response (`200 OK`):** `{ "restaurant_id": "...", "restaurant": {...}, "items": [...], "subtotal": 45000 }`

#### `POST /api/cart/items`
- **Description & Business Logic:** Adds a menu item (with required variant if the menu item has variants, and optional add-ons) to the cart. The restaurant must be `ACTIVE` and `is_open = true`. Maximum 50 item lines in the cart. If the cart already contains items from another restaurant and `replace` is not `true`, returns `409 CART_RESTAURANT_CONFLICT`.
- **Access:** `CUSTOMER`.
- **Request Body:**
  | Name | Type | Required | Validation / Rules | Description |
  | :--- | :--- | :--- | :--- | :--- |
  | `menu_item_id` | string | Yes | 1–100 characters | Menu item ID |
  | `quantity` | integer | Yes | `1`–`50` | Quantity |
  | `variant` | string | Conditional | Required if menu has `variants`; must be empty if none | Variant option ID |
  | `addons` | string[] | No | Max 20 unique string IDs, must be active on menu | List of add-on IDs |
  | `note` | string | No | 0–300 characters | Item note |
  | `replace` | boolean | No | Default `false` | If `true`, clears previous restaurant's cart |
- **Success Response (`200 OK`):** Updated cart object (same as `GET /api/cart`).
- **Error Response:** `400`, `401`, `403`, `404` (menu/restaurant closed), `409` (`CART_RESTAURANT_CONFLICT`).

#### `PATCH /api/cart/items/{id}`
- **Description & Business Logic:** Updates `quantity` (`1`–`50`) and `note` (`0`–`300` chars) for a single `cart_items` row.
- **Access:** `CUSTOMER`.
- **Success Response (`200 OK`):** Updated cart object.

#### `DELETE /api/cart/items/{id}`
- **Description & Business Logic:** Removes a single item row (`id`) or all cart items (`id = "all"`). If the cart becomes empty, `carts.restaurant_id` is automatically reset to `null`.
- **Access:** `CUSTOMER`.
- **Success Response (`200 OK`):** Updated cart object.

---

### 5.5 Checkout, Orders & Payments

#### `POST /api/checkout/preview`
- **Description & Business Logic:** Calculates a checkout preview from the current cart: checks restaurant is open & active, checks address distance to restaurant (`<= radius_km`), recalculates all item prices, validates optional promo code (`active`, time, `quota`, `minimum`, restaurant/customer match, `per_user_limit`), calculates `service_fee`, delivery fee (`delivery_base + ceil(km) * delivery_per_km`), `tax_percent`, final total, and generates a SHA-256 `fingerprint` hash.
- **Access:** `CUSTOMER`.
- **Request Body:**
  | Name | Type | Required | Validation / Rules | Description |
  | :--- | :--- | :--- | :--- | :--- |
  | `address_id` | string | Yes | 1–100 chars, owned by user | Delivery address ID |
  | `promo_code` | string | No | Case-insensitive (uppercased) | Optional promo code |
- **Success Response (`200 OK`):** `{ "restaurant_id", "restaurant_name", "items", "address", "totals": { "subtotal", "discount", "service", "delivery", "tax", "total", "distance_km" }, "promo", "fingerprint" }`.
- **Error Response:** `400`, `401`, `403`, `404`.

#### `POST /api/orders`
- **Description & Business Logic:** Creates a new order idempotently (keyed by `(customer_id, Idempotency-Key)`). If `app.sandbox = false`, returns `503`. Re-verifies all prices and ensures `fingerprint` matches the latest calculation (if different, returns `409 QUOTE_CHANGED`). Creates `orders` (`PENDING_PAYMENT`), `payments` (`SBX-<orderId>`), `order_history`, `promotion_usage` (if promo used), clears the cart, records audit, and queues notifications via `background_jobs`.
- **Access:** `CUSTOMER`.
- **Special Request Headers:** `Idempotency-Key` (required, regex `[A-Za-z0-9_-]{8,100}`).
- **Request Body:**
  | Name | Type | Required | Validation / Rules | Description |
  | :--- | :--- | :--- | :--- | :--- |
  | `address_id` | string | Yes | 1–100 characters | Delivery address ID |
  | `promo_code` | string | No | Optional | Promo code |
  | `fingerprint` | string | Yes | Must match `fingerprint` from `/checkout/preview` | Quote integrity key |
  | `payment_method` | string | Yes | Enum: `QRIS`, `VIRTUAL_ACCOUNT`, `EWALLET` | Payment method |
- **Success Response (`200 OK`):** Full order detail object (same as `GET /api/orders/{id}`).
- **Error Response:** `400`, `401`, `403`, `404`, `409` (`QUOTE_CHANGED`), `503` (`PROVIDER_REQUIRED`).
- **`curl` Example:**
  ```bash
  curl -X POST http://127.0.0.1:4280/api/orders \
    -b cookies.txt -H "Content-Type: application/json" \
    -H "Idempotency-Key: ord-2026-0001" \
    -d '{"address_id":"<addr-id>","fingerprint":"<hash>","payment_method":"QRIS"}'
  ```

#### `GET /api/orders`
- **Description & Business Logic:** Retrieves the `CUSTOMER`'s orders ordered by newest first.
- **Access:** `CUSTOMER`.
- **Query Parameters:** `page` (`1`–`10000`, default `1`), `size` (`1`–`100`, default `20`), `scope` (`all` [default], `active`, `history`).
- **Success Response (`200 OK`):** `{ "items": [...], "total": N }`

#### `GET /api/orders/{id}`
- **Description & Business Logic:** Retrieves full order details including `history`, `payment`, `refunds`, `review`, and `sandbox` flag. Access is scoped: `ADMIN` (all), `CUSTOMER` (own), `MANAGER`/`STAFF` (related restaurant only and payment not `PENDING_PAYMENT`/`PAYMENT_EXPIRED`).
- **Access:** Authenticated (role-scoped).
- **Success Response (`200 OK`):** Full order object.
- **Error Response:** `401`, `404`.

#### `POST /api/orders/{id}/cancel`
- **Description & Business Logic:** Cancels a `CUSTOMER` order if its status is `PENDING_PAYMENT` or `PENDING_RESTAURANT` and within `cancellation_minutes` of `created_at`. If already `PAID`, automatically creates a `refunds` record and queues a `REFUND` job. Restores promo quota if used.
- **Access:** `CUSTOMER`.
- **Request Body:** `{ "reason": "<3-300 characters>" }`.
- **Success Response (`200 OK`):** Updated order detail (`status: "CANCELLED"`).

#### `POST /api/orders/{id}/reorder`
- **Description & Business Logic:** Re-adds items from a past order into the customer's cart. The current cart must be empty (`restaurant_id == null`). Unavailable items are skipped and reported in the `skipped` array.
- **Access:** `CUSTOMER`.
- **Success Response (`200 OK`):** `{ "cart": {...}, "skipped": ["Item Name: reason"] }`.

#### `POST /api/payments`
- **Description & Business Logic:** Retrieves payment details for an `order_id` owned by `CUSTOMER` (requires `Idempotency-Key`).
- **Access:** `CUSTOMER`.
- **Special Request Headers:** `Idempotency-Key` (required, regex `[A-Za-z0-9_-]{8,100}`).
- **Request Body:** `{ "order_id": "<id>" }`.
- **Success Response (`200 OK`):** Record object from the `payments` table.

#### `POST /api/payments/{id}/simulate`
- **Description & Business Logic:** Sandbox mode only (`app.sandbox = true`, returns `404` if disabled). Triggers a payment webhook simulation by internally signing the payload with `PAYMENT_WEBHOOK_SECRET` and processing it for payment `id`.
- **Access:** `CUSTOMER` (order owner).
- **Request Body:**
  | Name | Type | Required | Validation / Rules | Description |
  | :--- | :--- | :--- | :--- | :--- |
  | `status` | string | Yes | Enum: `PAID`, `FAILED`, `EXPIRED` | Simulated payment status |
  | `event_id` | string | No | 5–200 chars (default: `"demo-" + uuid`) | Idempotency event ID |
- **Success Response (`200 OK`):** Updated order detail.

#### `POST /api/payments/webhook/sandbox`
- **Description & Business Logic:** Receives webhook notifications from the payment gateway (`consumes: application/json`, payload size `< 10000` chars, exempted from CSRF origin check in `RequestGuard`). Verifies HMAC-SHA256 hex payload in `X-Payment-Signature` header using `PAYMENT_WEBHOOK_SECRET`. Idempotent by `event_id` (`payment_events`).
  - If `status = "PAID"` before `expires_at`: order transitions from `PENDING_PAYMENT` to `PENDING_RESTAURANT`, sets `restaurant_deadline`, and notifies all restaurant staff. If past `expires_at`, status becomes `PAYMENT_EXPIRED` and automatically triggers a refund.
  - If `FAILED` or `EXPIRED`: order becomes `PAYMENT_EXPIRED` and promo quota is released.
- **Access:** Public (authenticated via HMAC-SHA256 `X-Payment-Signature`).
- **Special Request Headers:** `X-Payment-Signature` (required, hex HMAC-SHA256 of raw body).
- **Request Body:**
  ```json
  {
    "event_id": "evt-12345",
    "reference": "SBX-<orderId>",
    "amount": 55000,
    "status": "PAID"
  }
  ```
- **Success Response (`200 OK`):** `{ "ok": true, "duplicate": false }` (or `"duplicate": true` if event was already processed).
- **Error Response:** `400`, `401` (`INVALID_SIGNATURE`), `404`, `409` (`PAYMENT_FINAL`).

---

### 5.6 Restaurant Operations (`/api/restaurant`)

All endpoints in this module access data based on the `restaurant_id` of the logged-in `MANAGER` or `STAFF` account.

#### `GET /api/restaurant/dashboard`
- **Description & Business Logic:** Returns the restaurant's sales summary report (`summary`, `daily`, `orders`, `from`, `to`) (default last 30 days in `Asia/Jakarta`, max range 366 days) plus `today` metrics (`orders`, `completed` today).
- **Access:** `MANAGER`, `STAFF`.
- **Query Parameters:** `from` (`YYYY-MM-DD`), `to` (`YYYY-MM-DD`).
- **Success Response (`200 OK`):** Report object + `today`.

#### `GET /api/restaurant/profile` and `PATCH /api/restaurant/profile`
- **Description & Business Logic:** `GET` (`MANAGER`, `STAFF`) retrieves restaurant profile details. `PATCH` (`MANAGER` only) updates the restaurant profile and invalidates the catalog cache.
- **Request Body (`PATCH`):**
  | Name | Type | Required | Validation / Rules |
  | :--- | :--- | :--- | :--- |
  | `name` | string | Yes | 2–150 characters |
  | `description` | string | Yes | 3–1200 characters |
  | `category` | string | Yes | Must exist in `food_categories` with `active = true` |
  | `address` | string | Yes | 5–500 characters |
  | `area` | string | Yes | 2–100 characters |
  | `image` | string | Yes | Starts with `/images/...` or `https://images.unsplash.com/` |
  | `price_level` | integer | Yes | `1`–`3` |
  | `eta` | integer | Yes | `5`–`180` (minutes) |
  | `opening_hours` | string | Yes | 3–100 characters |
  | `is_open` | boolean | Yes | `true` / `false` |
  | `latitude` | number \| string | Yes | `-90` to `90` |
  | `longitude` | number \| string | Yes | `-180` to `180` |
  | `radius_km` | integer | Yes | `1`–`50` |

#### `GET /api/restaurant/orders`
- **Description & Business Logic:** Retrieves paid restaurant orders (`PAID`, `REFUNDED`, `PARTIALLY_REFUNDED`) excluding `PENDING_PAYMENT`/`PAYMENT_EXPIRED`.
- **Access:** `MANAGER`, `STAFF`.
- **Query Parameters:** `status` (exact status filter), `q` (search `order_number` or customer name), `page` (`1`–`9999`, default `1`), `size` (`1`–`100`, default `30`).
- **Success Response (`200 OK`):** `{ "items": [...], "total": N }`.

#### `PATCH /api/restaurant/orders/{id}/status`
- **Description & Business Logic:** Advances or rejects order status according to the state machine:
  - `PENDING_RESTAURANT` → `CONFIRMED` or `REJECTED` (if `REJECTED`, `reason` is required 3–300 chars, automatically triggers refund & releases promo)
  - `CONFIRMED` → `PREPARING`
  - `PREPARING` → `READY_FOR_PICKUP`
  - `READY_FOR_PICKUP` → `ON_DELIVERY`
  - `ON_DELIVERY` → `COMPLETED` (allowed only for `MANAGER` or `ADMIN`; `STAFF` is rejected with `403`)
- **Access:** `MANAGER`, `STAFF` (except transition to `COMPLETED`).
- **Request Body:** `{ "status": "CONFIRMED", "reason": "" }`.
- **Success Response (`200 OK`):** Updated order detail.
- **Error Response:** `400`, `401`, `403`, `404`.

#### `GET /api/restaurant/menu-items`, `POST /api/restaurant/menu-items`, `PATCH /api/restaurant/menu-items/{id}`, `PATCH /api/restaurant/menu-items/{id}/availability`, `DELETE /api/restaurant/menu-items/{id}`
- **Description & Business Logic:** Manages the restaurant's menu list (excluding `archived = true`). Every mutation records an audit log and invalidates the Redis cache.
- **Access:** `GET` & `PATCH .../availability`: `MANAGER`, `STAFF`; `POST`, `PATCH /{id}`, `DELETE /{id}`: `MANAGER` only.
- **Request Body (`POST` & `PATCH /{id}`):**
  | Name | Type | Required | Validation / Rules |
  | :--- | :--- | :--- | :--- |
  | `category_id` | string | Yes | Active menu category owned by restaurant |
  | `name` | string | Yes | 2–150 characters |
  | `description` | string | Yes | 3–1000 characters |
  | `image` | string | Yes | `/images/...` or `https://images.unsplash.com/...` |
  | `price` | integer | Yes | `1000`–`10000000` |
  | `available` | boolean | Yes | `true` / `false` |
  | `popular` | boolean | No | Default `false` |
  | `variants`, `addons` | array of object | No | Max 20 items; each item: `{ id (1–80, unique), name (1–100), price (0–1000000), active? (boolean) }` |
- **Request Body (`PATCH .../availability`):** `{ "available": true }`.
- **Success Response (`200 OK`):** Array of menu items (`GET`), menu object (`POST`/`PATCH /{id}`), or `{ "ok": true }` (`availability`/`DELETE`).

#### `GET /api/restaurant/categories`, `POST /api/restaurant/categories`, `PATCH /api/restaurant/categories/{id}`, `DELETE /api/restaurant/categories/{id}`
- **Description & Business Logic:** Manages internal restaurant menu categories (`DELETE` deactivates category with `active = false`).
- **Access:** `GET`: `MANAGER`, `STAFF`; `POST`/`PATCH`/`DELETE`: `MANAGER` only.
- **Request Body (`POST`/`PATCH`):** `{ "name": "<2-100>", "sort_order": <0-1000>, "active": <boolean> }`.
- **Success Response (`200 OK`):** Array of categories (`GET`) or `{ "ok": true }`.

#### `GET /api/restaurant/staff`, `POST /api/restaurant/staff`, `PATCH /api/restaurant/staff/{id}`
- **Description & Business Logic:** Manages restaurant team accounts (`STAFF` and `MANAGER`). Managers cannot change their own account permissions (`400`). When staff is updated via `PATCH`, all login sessions for that staff member are deleted.
- **Access:** `MANAGER` only.
- **Request Body (`POST /api/restaurant/staff`):** `{ "name": "<2-100>", "email": "...", "phone": "...", "password": "<8-72>", "role": "STAFF" | "MANAGER" }`.
- **Request Body (`PATCH /api/restaurant/staff/{id}`):** `{ "status": "ACTIVE" | "SUSPENDED", "role": "STAFF" | "MANAGER" }`.
- **Success Response (`200 OK`):** Array of staff (`GET`) or `{ "ok": true }`.

#### `GET /api/restaurant/reports/sales` & `GET /api/restaurant/reports/sales/export`
- **Description & Business Logic:** Detailed sales report and daily CSV export (`Tanggal,Pesanan,Nilai transaksi IDR`).
- **Access:** `MANAGER` only.
- **Query Parameters:** `from` (`YYYY-MM-DD`), `to` (`YYYY-MM-DD`), max range 366 days.

---

### 5.7 Administration Panel (`/api/admin`)

All endpoints in this module require role `ADMIN`.

#### `GET /api/admin/dashboard`
- **Description & Business Logic:** Global transaction report across all restaurants plus `platform` object (`customers`, `restaurants`, `pending_restaurants`, `failed_jobs`).
- **Query Parameters:** `from`, `to` (`YYYY-MM-DD`).

#### `GET /api/admin/users` & `PATCH /api/admin/users/{id}`
- **Description & Business Logic:** `GET` searches users by name/email (`q`, `page` with fixed size 30/page). `PATCH` updates `status` (`ACTIVE` or `SUSPENDED`) for non-ADMIN users (deletes sessions if suspended).
- **Request Body (`PATCH`):** `{ "status": "ACTIVE" | "SUSPENDED" }`.

#### `GET /api/admin/restaurants`, `POST /api/admin/restaurants`, `PATCH /api/admin/restaurants/{id}`
- **Description & Business Logic:**
  - `GET`: List restaurants (max 200), filter by `q` and `status`.
  - `POST`: Creates a new restaurant along with its first `MANAGER` account (`manager: { name, email, phone, password }`) and default menu category `"Menu utama"`.
  - `PATCH`: Updates restaurant status (`ACTIVE`, `SUSPENDED`, `REJECTED`, `PENDING`) with `reason` (`3`–`300` chars) and invalidates cache.

#### `GET /api/admin/categories`, `POST /api/admin/categories`, `PATCH /api/admin/categories/{id}`
- **Description & Business Logic:** Manages master `food_categories`. If category name is changed on `PATCH`, all restaurants using the old category name are automatically updated.
- **Request Body (`POST`/`PATCH`):** `{ "name": "<2-100>", "emoji": "<1-20>", "sort_order": <0-1000>, "active": <boolean> }`.

#### `GET /api/admin/promotions/customers`, `GET /api/admin/promotions`, `POST /api/admin/promotions`, `PATCH /api/admin/promotions/{id}`
- **Description & Business Logic:** Manages promo codes.
- **Request Body (`POST`/`PATCH`):**
  | Name | Type | Required | Validation / Rules |
  | :--- | :--- | :--- | :--- |
  | `code` | string | Yes | 3–30 chars `[A-Z0-9_-]+` (uppercased) |
  | `type` | string | Yes | `FIXED` or `PERCENT` |
  | `value` | integer | Yes | `1`–`100` (if `PERCENT`) or `1`–`10000000` (if `FIXED`) |
  | `max_discount` | integer | Yes | `1`–`10000000` |
  | `minimum` | integer | Yes | `0`–`10000000` |
  | `quota` | integer | Yes | `0`–`1000000`, on edit cannot be `< used` |
  | `per_user_limit` | integer | Yes | `1`–`1000` |
  | `restaurant_id` | string | No | Valid restaurant ID or empty/null |
  | `customer_id` | string | No | Valid `CUSTOMER` user ID or empty/null |
  | `starts_at`, `ends_at` | string | Yes | ISO-8601 timestamp (`ends_at > starts_at`) |
  | `active` | boolean | Yes | `true` / `false` |

#### `GET /api/admin/orders` / `GET /api/admin/transactions` & `POST /api/admin/orders/{id}/refund`
- **Description & Business Logic:** `GET` (two path aliases) searches all orders/transactions with query `page` (30 items/page), `q`, `status` (matches `orders.status` or `payment_status`), `restaurant_id`, `from`, `to` (`YYYY-MM-DD`). `POST .../refund` creates a partial/full refund request (`amount`: `1` to remaining payment amount, `reason`: 3–300 chars) only for orders in terminal status (`COMPLETED`, `CANCELLED`, `REJECTED`, `PAYMENT_EXPIRED`) with payment status `PAID` or `PARTIALLY_REFUNDED`.

#### `GET /api/admin/audit-logs`, `GET /api/admin/jobs`, `POST /api/admin/jobs/{id}/retry`
- **Description & Business Logic:**
  - `GET /api/admin/audit-logs`: Query `q`, `page` (40 items/page).
  - `GET /api/admin/jobs`: 100 latest jobs + aggregated metrics per status.
  - `POST /api/admin/jobs/{id}/retry`: Resets a `DEAD` job back to `PENDING` with `attempts = 0`.

#### `GET /api/admin/health`, `GET /api/admin/settings`, `PATCH /api/admin/settings`
- **Description & Business Logic:**
  - `GET /api/admin/health`: Checks DB connection, Redis (`UP`/`DEGRADED`), outbox fallback info, payment mode, and cache TTL.
  - `GET`/`PATCH /api/admin/settings`: Manages global JSON settings (`service_fee`, `delivery_base`, `delivery_per_km` [`0`–`100000`]; `tax_percent` [`0`–`30`]; `payment_minutes`, `restaurant_minutes`, `cancellation_minutes` [`1`–`120`]).

---

## 6. Real-Time / WebSocket / SSE / Webhooks

FoodOrder **does not use WebSocket or Server-Sent Events (SSE)**.

However, the system provides **1 Webhook endpoint** for payment gateway integration:
- **`POST /api/payments/webhook/sandbox`**
  - **Security:** Verified via the `X-Payment-Signature` header (HMAC-SHA256 hex of raw body with key `PAYMENT_WEBHOOK_SECRET`), checked using `MessageDigest.isEqual` (constant-time). Exempted from Origin/Sec-Fetch-Site checks in `RequestGuard`.
  - **Payload:** `{ "event_id": "...", "reference": "SBX-...", "amount": 55000, "status": "PAID" | "FAILED" | "EXPIRED" }` (max `9999` chars).
  - **Idempotency:** Uses the `payment_events` table with unique `event_id`; resending an identical payload returns `{ "ok": true, "duplicate": true }`.

In addition, there is a **background `Worker`** (active when `WORKER_ENABLED=true`):
- Processes `NOTIFICATION` and `REFUND` queues every 2 seconds (using Redis list `foodorder:queue` with direct *fallback* to PostgreSQL `background_jobs` table, *exponential backoff* retries up to 5 times before status becomes `DEAD`).
- Evaluates order expirations (`PENDING_PAYMENT` past `expires_at` and `PENDING_RESTAURANT` past `restaurant_deadline`) and cleans up expired `sessions` & `auth_tokens` every 15 seconds.

---

## 7. Rate Limiting, Security & Operational Notes

- **Rate Limiting:**
  - Implemented in `RequestGuard.java`: maximum **40 mutating requests per minute per IP** for all paths starting with `/api/auth/`. Exceeding the limit returns `429 Too Many Requests` (`REQUEST_BLOCKED`). The in-memory map is automatically cleared if it exceeds `10,000` IP entries.
- **Security & Cross-Site Protection:**
  - All API responses include headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cache-Control: no-store`, and `X-Request-Id` (random UUID).
  - `RequestGuard` blocks mutating requests (except webhooks) if `Origin != app.public-url` or `Sec-Fetch-Site == "cross-site"`.
  - Passwords are hashed with BCrypt (strength 10, max 72 UTF-8 bytes). Session and verification/reset tokens are SHA-256 hashed.
- **Redis Caching:**
  - Public catalog endpoints (`/api/categories`, `/api/restaurants`, `/api/restaurants/{id}`, `/api/restaurants/{id}/menu`) are cached in Redis with prefix `foodorder:cache:` for **60 seconds** and automatically invalidated after committing changes to restaurants, menus, categories, or reviews. If Redis is unavailable, the system transparently falls back to PostgreSQL.
- **Payload Limits:**
  - Frontend Nginx limits `client_max_body_size 1m`. There is no multipart file upload.
- **Default & Maximum Pagination:**
  - `/api/restaurants`: default `size = 12`, max `60`, `page` max `10000`.
  - `/api/restaurants/{id}/menu`: default `size = 60`, max `100`.
  - `/api/orders`: default `size = 20`, max `100`.
  - `/api/restaurant/orders`: default `size = 30`, max `100`.
  - `/api/admin/users` & `/api/admin/orders`: fixed `30` per page.
  - `/api/admin/audit-logs`: fixed `40` per page.
