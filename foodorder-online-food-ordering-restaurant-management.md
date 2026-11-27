# Portfolio Project Data — FoodOrder - Online Food Ordering & Restaurant Management

- **Category:** `web-development` (`Web Development`)
- **Accent Color:** `cyan`
- **Target Assets Folder:** `public/images/projects/foodorder_online_food_ordering/`
- **Required Local Images:** `banner.webp`, `image01.webp` .. `image35.webp`

## TypeScript Data (`ProjectCaseStudy`)

```typescript
{
  "id": "foodorder-online-food-ordering-restaurant-management",
  "code": "PRO-89 // WEB-24",
  "title": "FoodOrder - Online Food Ordering & Restaurant Management",
  "category": "web-development",
  "categoryLabel": "Website",
  "year": "2026",
  "status": "Completed",
  "accentColor": "cyan",
  "repoUrl": "https://github.com/weztcy/FoodOrder-Online-Food-Ordering-Restaurant-Management",
  "license": "MIT License",
  "banner": "/images/projects/foodorder_online_food_ordering/banner.webp",
  "summary": "Full-stack food ordering and multi-role restaurant platform with idempotent checkout, HMAC webhooks, and resilient outbox workers.",
  "projectDescription": "FoodOrder unifies customer food discovery, server-authoritative checkout, restaurant kitchen fulfillment, and platform governance. Built with Spring Boot, React, PostgreSQL, and Redis, it enforces idempotent orders, row-locked promo quotas, signed webhooks, and resilient outbox jobs.",
  "architectureSummary": "Nginx same-origin proxy fronts a React SPA and Spring Boot API backed by PostgreSQL transactional outbox storage, Redis caching, and a dedicated Worker.",
  "techStack": [
    "Java",
    "Spring Boot",
    "React",
    "TypeScript",
    "Vite",
    "Bootstrap",
    "Recharts",
    "PostgreSQL",
    "Redis",
    "Flyway",
    "Nginx",
    "Docker"
  ],
  "telemetryMatrix": {
    "projectType": "Full-Stack Commerce & Ops Platform",
    "targetPlatform": "Web Browser & Containerized Stack",
    "primaryDomain": "Food Delivery & Restaurant Management",
    "architecturePipeline": "SPA -> Nginx -> Spring API -> DB/Redis/Worker",
    "testingAndAudit": "Passed",
    "projectStatus": "Completed",
    "projectYear": "2026"
  },
  "projectInfo": {
    "projectType": "Full-Stack Web Application",
    "developmentStatus": "Completed",
    "developmentYear": "2026",
    "platform": "Web (Docker Compose + Nginx + JVM)",
    "projectCategory": "Web Development"
  },
  "projectBackground": "Online food ordering platforms often suffer from race conditions when concurrent diners claim limited vouchers, cart prices drift before checkout, or payment callbacks arrive multiple times. FoodOrder addresses these operational failures with strict server-side pricing, explicit role boundaries, and durable background processing.",
  "problemStatements": [
    {
      "title": "Concurrent Promotion Quota Overbooking",
      "description": "High-demand discount codes can exceed their configured total quota or per-customer usage limits if multiple checkouts validate availability concurrently without transactional row locks.",
      "issueCode": "ISSUE_01"
    },
    {
      "title": "Price Drift & Duplicate Order Submissions",
      "description": "Client-side price trust or network retries during checkout can cause customers to pay outdated menu totals or accidentally place duplicate orders from a single cart session.",
      "issueCode": "ISSUE_02"
    },
    {
      "title": "Unreliable Asynchronous Notifications & Refunds",
      "description": "Executing notifications, payment timeouts, and refund settlements inline inside HTTP requests slows responses and risks losing side effects if a cache or queue broker restarts.",
      "issueCode": "ISSUE_03"
    },
    {
      "title": "Leaked Unpaid Orders & Weak Role Isolation",
      "description": "Kitchen dashboards that display unpaid checkouts or fail to enforce restaurant ownership allow unauthorized staff actions and premature food preparation.",
      "issueCode": "ISSUE_04"
    }
  ],
  "projectObjectives": [
    {
      "title": "Enforce Server-Authoritative Idempotent Checkout",
      "description": "Compute all Rupiah amounts in integer bigint from PostgreSQL row locks, validate quote fingerprints against frontend approval, and deduplicate orders via (customer_id, idempotency_key).",
      "targetTag": "TARGET_01"
    },
    {
      "title": "Decouple Payment Verification from Fulfillment",
      "description": "Verify raw JSON webhook payloads with constant-time HMAC-SHA256 signatures, enforce unique event_id deduplication, and expose orders to kitchens only after PAID confirmation.",
      "targetTag": "TARGET_02"
    },
    {
      "title": "Guarantee Durable Outbox & Redis Fallback",
      "description": "Persist notifications and refunds in PostgreSQL background_jobs within the triggering transaction, dispatch via Redis lists, and fall back to PostgreSQL polling during Redis outages.",
      "targetTag": "TARGET_03"
    },
    {
      "title": "Isolate Multi-Role Operations & Auditability",
      "description": "Enforce backend RBAC across Customer, Staff, Manager, and Admin roles with HttpOnly SHA-256 session cookies and immutable before/after audit logging.",
      "targetTag": "TARGET_04"
    }
  ],
  "coreFeatures": [
    {
      "title": "Haversine Discovery & Catalog Caching",
      "description": "Filter active restaurants by keyword, category, rating, price level, and Haversine coordinate radius, backed by 60-second Redis caching with post-commit invalidation.",
      "badge": "DISCOVERY"
    },
    {
      "title": "Variant-Aware Cart & Quote Fingerprint Checkout",
      "description": "Manage single-restaurant carts with required variants, add-ons, and notes, then verify delivery distance, row-locked promo quotas, and quote fingerprints before order commit.",
      "badge": "COMMERCE"
    },
    {
      "title": "Fulfillment State Machine & Automated Refunds",
      "description": "Advance paid orders from PENDING_RESTAURANT through COMPLETED with strict actor rules, automatic timeout rejections, customer cancellations, and full or partial refunds.",
      "badge": "FULFILLMENT"
    },
    {
      "title": "Restaurant Analytics, Menu CRUD & CSV Export",
      "description": "Equip restaurant managers and staff with live order queues, menu/category/staff management, Recharts sales visualizations, and daily aggregated CSV financial exports.",
      "badge": "OPERATIONS"
    },
    {
      "title": "Platform Governance, Audit Logs & Worker Health",
      "description": "Provide administrators with restaurant onboarding, user suspension, promo rules, cross-restaurant transaction monitoring, dead-letter job retries, and fee settings.",
      "badge": "ADMIN"
    }
  ],
  "interfaceShowcase": [
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image01.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image02.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image03.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image04.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image05.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image06.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image07.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image08.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image09.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image10.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image11.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image12.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image13.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image14.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image15.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image16.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image17.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image18.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image19.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image20.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image21.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image22.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image23.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image24.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image25.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image26.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image27.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image28.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image29.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image30.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image31.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image32.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image33.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image34.webp"
    },
    {
      "imageUrl": "/images/projects/foodorder_online_food_ordering/image35.webp"
    }
  ],
  "userFlow": {
    "summary": "Customers browse radius-filtered restaurants, configure menu items in a single-restaurant cart, preview server-calculated totals and promos, place idempotent orders, settle payments via sandbox or HMAC webhook, and track fulfillment through kitchen preparation, delivery, and review.",
    "steps": [
      {
        "step": "01",
        "title": "Authenticate & Select Delivery Address",
        "description": "User signs in via HttpOnly session cookie or registers an account, then selects or creates a saved delivery address with coordinates.",
        "actorOrNode": "Customer / AuthController"
      },
      {
        "step": "02",
        "title": "Discover Restaurants & Customize Cart",
        "description": "Customer filters active restaurants within Haversine radius, chooses mandatory variants and optional add-ons, and persists items to the database cart.",
        "actorOrNode": "CatalogService / CartService"
      },
      {
        "step": "03",
        "title": "Preview Quote & Commit Idempotent Order",
        "description": "Backend calculates delivery fees, service fees, and promo discounts, returns a quote fingerprint, and commits an immutable order snapshot with Idempotency-Key.",
        "actorOrNode": "OrderService / PostgreSQL"
      },
      {
        "step": "04",
        "title": "Verify Payment Webhook & Dispatch Kitchen",
        "description": "Sandbox simulator or signed HMAC-SHA256 webhook marks payment PAID, transitions order to PENDING_RESTAURANT, and enqueues kitchen notifications.",
        "actorOrNode": "Payment Webhook / Jobs Outbox"
      },
      {
        "step": "05",
        "title": "Fulfill Order & Process Reviews or Refunds",
        "description": "Restaurant staff and managers advance order statuses to COMPLETED, while rejections, cancellations, or timeouts automatically enqueue refund jobs.",
        "actorOrNode": "RestaurantController / Worker"
      }
    ]
  },
  "systemArchitecture": {
    "summary": "A same-origin Nginx gateway serves the React/TypeScript SPA and proxies API traffic to a Spring Boot REST API. PostgreSQL stores relational records and the transactional outbox, Redis accelerates catalog reads and job dispatch, and an isolated Spring Boot Worker executes async jobs.",
    "layers": [
      {
        "name": "Client & Edge Proxy Layer",
        "role": "Serves static SPA bundles, enforces CSP/security headers, and proxies same-origin API requests.",
        "components": ["React", "TypeScript", "Vite", "Nginx"]
      },
      {
        "name": "Security & API Gateway Layer",
        "role": "Validates Origin/Sec-Fetch-Site headers, rate-limits auth endpoints, injects X-Request-Id, and enforces RBAC.",
        "components": ["RequestGuard", "AuthService", "Spring Boot Controllers"]
      },
      {
        "name": "Domain & Transaction Layer",
        "role": "Executes catalog caching, Haversine radius filtering, locked checkout pricing, and fulfillment state transitions.",
        "components": ["CatalogService", "CartService", "OrderService", "ManagementService"]
      },
      {
        "name": "Persistence & Async Worker Layer",
        "role": "Maintains ACID state, immutable order JSONB snapshots, Redis cache/queue, and outbox retry processing.",
        "components": ["PostgreSQL", "Flyway", "Redis", "Spring Boot Worker"]
      }
    ]
  },
  "databaseDataFlow": {
    "type": "Database Schema / ERD",
    "summary": "Relational PostgreSQL schema managed by Flyway separates mutable catalog entities from immutable JSONB order snapshots, HMAC-verified payment events, row-locked promotion quotas, audit trails, and transactional outbox jobs.",
    "entitiesOrPipelines": [
      {
        "name": "users & sessions",
        "type": "Table",
        "fields": ["id", "email", "phone", "password_hash", "role", "restaurant_id", "status", "token_hash"]
      },
      {
        "name": "restaurants & menu_items",
        "type": "Table",
        "fields": ["id", "category", "latitude", "longitude", "radius_km", "price", "variants", "addons", "available"]
      },
      {
        "name": "orders & order_history",
        "type": "Table",
        "fields": ["id", "order_number", "status", "payment_status", "items", "address_snapshot", "totals", "idempotency_key"]
      },
      {
        "name": "payments, payment_events & refunds",
        "type": "Table",
        "fields": ["id", "order_id", "provider_reference", "amount", "status", "event_id", "reason"]
      },
      {
        "name": "promotions & promotion_usage",
        "type": "Table",
        "fields": ["id", "code", "type", "value", "quota", "used", "per_user_limit", "discount"]
      },
      {
        "name": "background_jobs, notifications & audit_logs",
        "type": "Table",
        "fields": ["id", "job_type", "dedupe_key", "status", "attempts", "event_key", "action", "after_data"]
      }
    ]
  },
  "technicalImplementation": [
    {
      "category": "Concurrency & Idempotency",
      "title": "Row-Locked Checkout, Promo Quotas & Snapshot Fingerprints",
      "description": "Checkout locks the user's cart row, reads authoritative prices directly from PostgreSQL bypassing Redis cache, locks promo rows with FOR UPDATE, verifies the frontend quote fingerprint, and enforces UNIQUE(customer_id, idempotency_key).",
      "badge": "ACID LOCKS"
    },
    {
      "category": "Payment Security",
      "title": "Constant-Time HMAC-SHA256 Raw Body Webhook Verification",
      "description": "Incoming payment callbacks validate X-Payment-Signature over raw UTF-8 JSON bytes using PAYMENT_WEBHOOK_SECRET, enforce unique event_id deduplication, lock order/payment rows, and prevent illegal final state transitions.",
      "badge": "HMAC GUARD"
    },
    {
      "category": "Resilient Messaging",
      "title": "Transactional Outbox with Redis Queue & PostgreSQL Fallback",
      "description": "Notification and refund jobs commit atomically inside background_jobs, dispatch to Redis lists with 30-second dedupe keys, lock via FOR UPDATE SKIP LOCKED, retry up to 5 times with exponential backoff, and fall back to DB polling if Redis fails.",
      "badge": "OUTBOX WORKER"
    },
    {
      "category": "Auth & CSRF Defense",
      "title": "SHA-256 Session Cookies & Origin Validation Filter",
      "description": "Sessions store SHA-256 digests in PostgreSQL with HttpOnly/SameSite=Lax cookies and BCrypt cost 10 password hashes, while RequestGuard blocks cross-site mutations and rate-limits auth endpoints at 40 requests per minute.",
      "badge": "RBAC & CSRF"
    }
  ],
  "primaryTechSpecs": {
    "programmingLanguage": "Java & TypeScript",
    "framework": "Spring Boot & React",
    "database": "PostgreSQL & Redis"
  },
  "architectureQuality": {
    "badges": [
      "Idempotent Checkout",
      "Outbox Worker Queue",
      "HMAC Webhook Guard",
      "Role Based Access"
    ]
  }
}
```
