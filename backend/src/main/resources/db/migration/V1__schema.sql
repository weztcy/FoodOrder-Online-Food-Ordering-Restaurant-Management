CREATE TABLE restaurants (
 id text PRIMARY KEY, name text NOT NULL, description text NOT NULL, category text NOT NULL,
 address text NOT NULL, area text NOT NULL DEFAULT 'Jakarta Selatan', image text NOT NULL,
 rating numeric(3,2) NOT NULL DEFAULT 0 CHECK(rating BETWEEN 0 AND 5), review_count int NOT NULL DEFAULT 0,
 price_level int NOT NULL CHECK(price_level BETWEEN 1 AND 3), eta int NOT NULL DEFAULT 25,
 opening_hours text NOT NULL DEFAULT '08.00–22.00 WIB', is_open boolean NOT NULL DEFAULT true,
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('ACTIVE','PENDING','REJECTED','SUSPENDED')),
 latitude double precision NOT NULL DEFAULT -6.24, longitude double precision NOT NULL DEFAULT 106.81,
 radius_km int NOT NULL DEFAULT 15, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE users (
 id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, phone text NOT NULL UNIQUE,
 password_hash text NOT NULL, role text NOT NULL CHECK(role IN ('CUSTOMER','STAFF','MANAGER','ADMIN')),
 restaurant_id text REFERENCES restaurants(id), status text NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','SUSPENDED')),
 verified boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((role IN ('STAFF','MANAGER') AND restaurant_id IS NOT NULL) OR (role IN ('CUSTOMER','ADMIN') AND restaurant_id IS NULL))
);
CREATE TABLE sessions (token_hash text PRIMARY KEY,user_id text NOT NULL REFERENCES users(id),expires_at timestamptz NOT NULL);
CREATE TABLE auth_tokens (id text PRIMARY KEY,user_id text NOT NULL REFERENCES users(id),token_hash text NOT NULL UNIQUE, kind text NOT NULL,expires_at timestamptz NOT NULL,used_at timestamptz);
CREATE TABLE addresses (
 id text PRIMARY KEY,user_id text NOT NULL REFERENCES users(id),label text NOT NULL,recipient text NOT NULL,
 phone text NOT NULL,address text NOT NULL,notes text NOT NULL DEFAULT '',area text NOT NULL,
 latitude double precision NOT NULL,longitude double precision NOT NULL,is_default boolean NOT NULL DEFAULT false
);
CREATE TABLE food_categories(id text PRIMARY KEY,name text NOT NULL UNIQUE,emoji text NOT NULL DEFAULT '🍽️',sort_order int NOT NULL DEFAULT 0,active boolean NOT NULL DEFAULT true);
CREATE TABLE menu_categories(id text PRIMARY KEY,restaurant_id text NOT NULL REFERENCES restaurants(id),name text NOT NULL,sort_order int NOT NULL DEFAULT 0,active boolean NOT NULL DEFAULT true);
CREATE TABLE menu_items (
 id text PRIMARY KEY,restaurant_id text NOT NULL REFERENCES restaurants(id),category_id text NOT NULL REFERENCES menu_categories(id),
 name text NOT NULL,description text NOT NULL,price bigint NOT NULL CHECK(price BETWEEN 1000 AND 10000000),image text NOT NULL,
 available boolean NOT NULL DEFAULT true,archived boolean NOT NULL DEFAULT false,popular boolean NOT NULL DEFAULT false,
 variants jsonb NOT NULL DEFAULT '[]',addons jsonb NOT NULL DEFAULT '[]',created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE carts(user_id text PRIMARY KEY REFERENCES users(id),restaurant_id text REFERENCES restaurants(id),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE cart_items(id text PRIMARY KEY,user_id text NOT NULL REFERENCES carts(user_id),menu_item_id text NOT NULL REFERENCES menu_items(id),quantity int NOT NULL CHECK(quantity BETWEEN 1 AND 50),note text NOT NULL DEFAULT '',variant text NOT NULL DEFAULT '',addons jsonb NOT NULL DEFAULT '[]');
CREATE TABLE promotions (
 id text PRIMARY KEY,code text NOT NULL UNIQUE,type text NOT NULL CHECK(type IN ('FIXED','PERCENT')),
 value bigint NOT NULL CHECK(value>0),max_discount bigint NOT NULL CHECK(max_discount>0),minimum bigint NOT NULL DEFAULT 0 CHECK(minimum>=0),
 quota int NOT NULL CHECK(quota>=0),used int NOT NULL DEFAULT 0 CHECK(used>=0 AND used<=quota),per_user_limit int NOT NULL DEFAULT 1 CHECK(per_user_limit>0),
 restaurant_id text REFERENCES restaurants(id),customer_id text REFERENCES users(id),starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL,active boolean NOT NULL DEFAULT true,
 CHECK(ends_at>starts_at),CHECK(type!='PERCENT' OR value<=100)
);
CREATE TABLE orders (
 id text PRIMARY KEY,order_number text NOT NULL UNIQUE,customer_id text NOT NULL REFERENCES users(id),restaurant_id text NOT NULL REFERENCES restaurants(id),
 status text NOT NULL CHECK(status IN ('PENDING_PAYMENT','PENDING_RESTAURANT','CONFIRMED','PREPARING','READY_FOR_PICKUP','ON_DELIVERY','COMPLETED','REJECTED','CANCELLED','PAYMENT_EXPIRED')),
 payment_status text NOT NULL CHECK(payment_status IN ('PENDING','PAID','FAILED','EXPIRED','REFUNDED','PARTIALLY_REFUNDED')),
 items jsonb NOT NULL,address_snapshot jsonb NOT NULL,totals jsonb NOT NULL,promo_snapshot jsonb,
 total bigint NOT NULL CHECK(total>0),idempotency_key text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,restaurant_deadline timestamptz,UNIQUE(customer_id,idempotency_key)
);
CREATE TABLE order_history(id text PRIMARY KEY,order_id text NOT NULL REFERENCES orders(id),from_status text,to_status text NOT NULL,actor_id text REFERENCES users(id),note text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE payments(id text PRIMARY KEY,order_id text NOT NULL UNIQUE REFERENCES orders(id),provider text NOT NULL DEFAULT 'SANDBOX',provider_reference text NOT NULL UNIQUE,amount bigint NOT NULL CHECK(amount>0),status text NOT NULL DEFAULT 'PENDING',method text NOT NULL DEFAULT 'QRIS',paid_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE payment_events(id text PRIMARY KEY,payment_id text NOT NULL REFERENCES payments(id),event_id text NOT NULL UNIQUE,status text NOT NULL,payload jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE refunds(id text PRIMARY KEY,payment_id text NOT NULL REFERENCES payments(id),amount bigint NOT NULL CHECK(amount>0),reason text NOT NULL,status text NOT NULL DEFAULT 'PENDING',provider_reference text UNIQUE,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE promotion_usage(id text PRIMARY KEY,promotion_id text NOT NULL REFERENCES promotions(id),user_id text NOT NULL REFERENCES users(id),order_id text NOT NULL UNIQUE REFERENCES orders(id),discount bigint NOT NULL);
CREATE TABLE notifications(id text PRIMARY KEY,user_id text NOT NULL REFERENCES users(id),event_key text NOT NULL, title text NOT NULL,message text NOT NULL,order_id text REFERENCES orders(id),read_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,event_key));
CREATE TABLE reviews(id text PRIMARY KEY,order_id text NOT NULL UNIQUE REFERENCES orders(id),restaurant_id text NOT NULL REFERENCES restaurants(id),user_id text NOT NULL REFERENCES users(id),rating int NOT NULL CHECK(rating BETWEEN 1 AND 5),comment text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE audit_logs(id text PRIMARY KEY,actor_id text REFERENCES users(id),action text NOT NULL,entity_type text NOT NULL,entity_id text NOT NULL,before_data jsonb,after_data jsonb,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE background_jobs(id text PRIMARY KEY,job_type text NOT NULL,payload jsonb NOT NULL,dedupe_key text NOT NULL UNIQUE,status text NOT NULL DEFAULT 'PENDING',attempts int NOT NULL DEFAULT 0,last_error text,available_at timestamptz NOT NULL DEFAULT now(),created_at timestamptz NOT NULL DEFAULT now(),completed_at timestamptz);
CREATE TABLE settings(id int PRIMARY KEY DEFAULT 1 CHECK(id=1),data jsonb NOT NULL);
INSERT INTO settings VALUES(1,'{"service_fee":2500,"delivery_base":8000,"delivery_per_km":1500,"tax_percent":0,"payment_minutes":15,"restaurant_minutes":10,"cancellation_minutes":10}');
CREATE INDEX idx_orders_customer ON orders(customer_id,created_at DESC);
CREATE INDEX idx_orders_restaurant ON orders(restaurant_id,status,created_at DESC);
CREATE INDEX idx_menu_restaurant ON menu_items(restaurant_id,archived);
CREATE INDEX idx_jobs_pending ON background_jobs(status,available_at);
CREATE INDEX idx_notifications_user ON notifications(user_id,created_at DESC);
CREATE INDEX idx_audit_time ON audit_logs(created_at DESC);
