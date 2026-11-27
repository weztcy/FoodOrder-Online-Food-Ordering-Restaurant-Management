package com.foodorder.admin;

import static com.foodorder.common.Db.*;

import com.foodorder.auth.AuthService;
import com.foodorder.commerce.OrderService;
import com.foodorder.common.*;
import com.foodorder.operations.ManagementService;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.*;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
  private final Db db;
  private final AuthService auth;
  private final ManagementService management;
  private final OrderService orders;
  private final StringRedisTemplate redis;

  public AdminController(
      Db d, AuthService a, ManagementService m, OrderService o, StringRedisTemplate redis) {
    db = d;
    auth = a;
    management = m;
    orders = o;
    this.redis = redis;
  }

  private Map<String, Object> user(HttpServletRequest r) {
    return auth.require(r, "ADMIN");
  }

  @GetMapping("/dashboard")
  public Object dashboard(
      HttpServletRequest r,
      @RequestParam(required = false) String from,
      @RequestParam(required = false) String to) {
    user(r);
    var report = management.report(null, from, to);
    report.put(
        "platform",
        db.one(
            "SELECT (SELECT count(*) FROM users WHERE role='CUSTOMER') customers,(SELECT count(*)"
                + " FROM restaurants WHERE status='ACTIVE') restaurants,(SELECT count(*) FROM"
                + " restaurants WHERE status='PENDING') pending_restaurants,(SELECT count(*) FROM"
                + " background_jobs WHERE status='DEAD') failed_jobs"));
    return report;
  }

  @GetMapping("/users")
  public Object users(
      HttpServletRequest r,
      @RequestParam(defaultValue = "") String q,
      @RequestParam(defaultValue = "1") int page) {
    user(r);
    ApiException.check(page >= 1 && page <= 10000, "Pagination tidak valid.");
    return Map.of(
        "items",
        db.list(
            "SELECT id,name,email,phone,role,status,verified,restaurant_id,created_at FROM users"
                + " WHERE (name ILIKE ? OR email ILIKE ?) ORDER BY created_at DESC,id DESC LIMIT 30"
                + " OFFSET ?",
            "%" + q + "%",
            "%" + q + "%",
            (page - 1) * 30),
        "total",
        db.count(
            "SELECT count(*) FROM users WHERE name ILIKE ? OR email ILIKE ?",
            "%" + q + "%",
            "%" + q + "%"));
  }

  @PatchMapping("/users/{id}")
  @Transactional
  public Object userStatus(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    var u = user(r);
    var before = db.one("SELECT id,status,role FROM users WHERE id=?", id);
    ApiException.check(
        !str(before, "role").equals("ADMIN"),
        "Akun administrator tidak dapat dinonaktifkan melalui panel ini.");
    String status = text(b, "status", 3, 20);
    ApiException.check(Set.of("ACTIVE", "SUSPENDED").contains(status), "Status akun tidak valid.");
    db.exec("UPDATE users SET status=? WHERE id=?", status, id);
    if (status.equals("SUSPENDED")) db.exec("DELETE FROM sessions WHERE user_id=?", id);
    db.audit(str(u, "id"), "USER_STATUS", "user", id, before, b);
    return Map.of("ok", true);
  }

  @GetMapping("/restaurants")
  public Object restaurants(
      HttpServletRequest r,
      @RequestParam(defaultValue = "") String q,
      @RequestParam(defaultValue = "") String status) {
    user(r);
    return db.list(
        "SELECT * FROM restaurants WHERE (name ILIKE ? OR category ILIKE ?) AND (?='' OR status=?)"
            + " ORDER BY created_at DESC LIMIT 200",
        "%" + q + "%",
        "%" + q + "%",
        status,
        status);
  }

  @PostMapping("/restaurants")
  @Transactional
  public Object restaurant(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    var u = user(r);
    String rid = id();
    var result = management.restaurant(str(u, "id"), rid, b, true);
    String uid = id();
    var owner = obj(b.get("manager"));
    db.exec(
        "INSERT INTO users(id,name,email,phone,password_hash,role,restaurant_id)"
            + " VALUES(?,?,?,?,?,'MANAGER',?)",
        uid,
        text(owner, "name", 2, 100),
        AuthService.email(owner),
        AuthService.phone(owner),
        auth.password(owner),
        rid);
    db.exec(
        "INSERT INTO menu_categories(id,restaurant_id,name) VALUES(?,?,'Menu utama')", id(), rid);
    return result;
  }

  @PatchMapping("/restaurants/{id}")
  @Transactional
  public Object restaurantStatus(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    var u = user(r);
    var before = db.one("SELECT * FROM restaurants WHERE id=? FOR UPDATE", id);
    String status = text(b, "status", 3, 30);
    ApiException.check(
        Set.of("ACTIVE", "SUSPENDED", "REJECTED", "PENDING").contains(status),
        "Status restoran tidak valid.");
    String reason = text(b, "reason", 3, 300);
    db.exec("UPDATE restaurants SET status=? WHERE id=?", status, id);
    db.audit(
        str(u, "id"),
        "RESTAURANT_STATUS",
        "restaurant",
        id,
        Map.of("status", before.get("status")),
        Map.of("status", status, "reason", reason));
    management.invalidate();
    return Map.of("ok", true);
  }

  @GetMapping("/categories")
  public Object categories(HttpServletRequest r) {
    user(r);
    return db.list("SELECT * FROM food_categories ORDER BY sort_order,name");
  }

  @PostMapping("/categories")
  @Transactional
  public Object addCategory(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    return category(r, id(), b, false);
  }

  @PatchMapping("/categories/{id}")
  @Transactional
  public Object editCategory(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    return category(r, id, b, true);
  }

  private Object category(HttpServletRequest r, String id, Map<String, Object> b, boolean update) {
    var u = user(r);
    var old = update ? db.one("SELECT * FROM food_categories WHERE id=?", id) : null;
    String name = text(b, "name", 2, 100);
    if (old != null && !str(old, "name").equals(name))
      db.exec("UPDATE restaurants SET category=? WHERE category=?", name, old.get("name"));
    db.exec(
        "INSERT INTO food_categories(id,name,emoji,sort_order,active) VALUES(?,?,?,?,?) ON"
            + " CONFLICT(id) DO UPDATE SET"
            + " name=excluded.name,emoji=excluded.emoji,sort_order=excluded.sort_order,active=excluded.active",
        id,
        name,
        text(b, "emoji", 1, 20),
        range(b, "sort_order", 0, 1000),
        bool(b, "active"));
    db.audit(str(u, "id"), "CATEGORY_SAVE", "food_category", id, old, b);
    management.invalidate();
    return Map.of("ok", true);
  }

  @GetMapping("/promotions/customers")
  public Object promotionCustomers(HttpServletRequest r) {
    user(r);
    return db.list("SELECT id,name FROM users WHERE role='CUSTOMER' ORDER BY lower(name),id");
  }

  @GetMapping("/promotions")
  public Object promotions(HttpServletRequest r) {
    user(r);
    return db.list(
        "SELECT p.*,r.name restaurant_name FROM promotions p LEFT JOIN restaurants r ON"
            + " r.id=p.restaurant_id ORDER BY starts_at DESC");
  }

  @PostMapping("/promotions")
  @Transactional
  public Object addPromotion(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    return promotion(r, id(), b, false);
  }

  @PatchMapping("/promotions/{id}")
  @Transactional
  public Object editPromotion(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    return promotion(r, id, b, true);
  }

  private Object promotion(HttpServletRequest r, String id, Map<String, Object> b, boolean update) {
    var u = user(r);
    var old = update ? db.one("SELECT * FROM promotions WHERE id=? FOR UPDATE", id) : null;
    String code = text(b, "code", 3, 30).toUpperCase(), type = text(b, "type", 3, 20);
    ApiException.check(
        code.matches("[A-Z0-9_-]+") && Set.of("FIXED", "PERCENT").contains(type),
        "Kode/jenis promo tidak valid.");
    long value = range(b, "value", 1, type.equals("PERCENT") ? 100 : 10000000),
        quota = range(b, "quota", 0, 1000000);
    ApiException.check(
        old == null || quota >= num(old, "used"), "Kuota tidak boleh di bawah penggunaan.");
    Instant start, end;
    try {
      start = Instant.parse(str(b, "starts_at"));
      end = Instant.parse(str(b, "ends_at"));
    } catch (Exception e) {
      throw ApiException.bad("Tanggal promo tidak valid.");
    }
    ApiException.check(end.isAfter(start), "Tanggal akhir harus setelah tanggal mulai.");
    String rid = str(b, "restaurant_id"), cid = str(b, "customer_id");
    if (!rid.isBlank()) db.one("SELECT id FROM restaurants WHERE id=?", rid);
    if (!cid.isBlank()) db.one("SELECT id FROM users WHERE id=? AND role='CUSTOMER'", cid);
    db.exec(
        "INSERT INTO"
            + " promotions(id,code,type,value,max_discount,minimum,quota,per_user_limit,restaurant_id,customer_id,starts_at,ends_at,active)"
            + " VALUES(?,?,?,?,?,?,?,?,?,?,?::timestamptz,?::timestamptz,?) ON CONFLICT(id) DO"
            + " UPDATE SET"
            + " code=excluded.code,type=excluded.type,value=excluded.value,max_discount=excluded.max_discount,minimum=excluded.minimum,quota=excluded.quota,per_user_limit=excluded.per_user_limit,restaurant_id=excluded.restaurant_id,customer_id=excluded.customer_id,starts_at=excluded.starts_at,ends_at=excluded.ends_at,active=excluded.active",
        id,
        code,
        type,
        value,
        range(b, "max_discount", 1, 10000000),
        range(b, "minimum", 0, 10000000),
        quota,
        range(b, "per_user_limit", 1, 1000),
        rid.isBlank() ? null : rid,
        cid.isBlank() ? null : cid,
        start.toString(),
        end.toString(),
        bool(b, "active"));
    db.audit(str(u, "id"), "PROMOTION_SAVE", "promotion", id, old, b);
    return Map.of("ok", true);
  }

  @GetMapping({"/orders", "/transactions"})
  public Object transactions(HttpServletRequest r, @RequestParam Map<String, String> q) {
    user(r);
    int page = com.foodorder.catalog.CatalogService.parse(q.get("page"), 1, 1, 10000);
    String search = q.getOrDefault("q", ""),
        status = q.getOrDefault("status", ""),
        rid = q.getOrDefault("restaurant_id", "");
    String condition =
        " FROM orders o JOIN restaurants r ON r.id=o.restaurant_id JOIN users u ON"
            + " u.id=o.customer_id LEFT JOIN payments p ON p.order_id=o.id WHERE (o.order_number"
            + " ILIKE ? OR u.name ILIKE ? OR r.name ILIKE ?) AND (?='' OR o.status=? OR"
            + " o.payment_status=?) AND (?='' OR o.restaurant_id=?)";
    var a =
        new ArrayList<Object>(
            List.of(
                "%" + search + "%",
                "%" + search + "%",
                "%" + search + "%",
                status,
                status,
                status,
                rid,
                rid));
    if (q.containsKey("from") && !q.get("from").isBlank()) {
      try {
        java.time.LocalDate.parse(q.get("from"));
      } catch (Exception e) {
        throw ApiException.bad("Tanggal tidak valid.");
      }
      condition += " AND o.created_at>=?::date AT TIME ZONE 'Asia/Jakarta'";
      a.add(q.get("from"));
    }
    if (q.containsKey("to") && !q.get("to").isBlank()) {
      try {
        java.time.LocalDate.parse(q.get("to"));
      } catch (Exception e) {
        throw ApiException.bad("Tanggal tidak valid.");
      }
      condition += " AND o.created_at<(?::date+1) AT TIME ZONE 'Asia/Jakarta'";
      a.add(q.get("to"));
    }
    long total = db.count("SELECT count(*)" + condition, a.toArray());
    a.add(30);
    a.add((page - 1) * 30);
    return Map.of(
        "items",
        db.list(
            "SELECT o.*,r.name restaurant_name,u.name customer_name,p.provider_reference,p.method"
                + condition
                + " ORDER BY o.created_at DESC,o.id DESC LIMIT ? OFFSET ?",
            a.toArray()),
        "total",
        total);
  }

  @PostMapping("/orders/{id}/refund")
  public Object refund(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    return orders.adminRefund(
        user(r), id, text(b, "reason", 3, 300), range(b, "amount", 1, 1000000000));
  }

  @GetMapping("/audit-logs")
  public Object audit(
      HttpServletRequest r,
      @RequestParam(defaultValue = "") String q,
      @RequestParam(defaultValue = "1") int page) {
    user(r);
    ApiException.check(page > 0 && page < 10000, "Pagination tidak valid.");
    return Map.of(
        "items",
        db.list(
            "SELECT a.*,coalesce(u.name,'Sistem') actor_name FROM audit_logs a LEFT JOIN users u ON"
                + " u.id=a.actor_id WHERE a.action ILIKE ? OR a.entity_id ILIKE ? ORDER BY"
                + " a.created_at DESC,a.id DESC LIMIT 40 OFFSET ?",
            "%" + q + "%",
            "%" + q + "%",
            (page - 1) * 40),
        "total",
        db.count(
            "SELECT count(*) FROM audit_logs WHERE action ILIKE ? OR entity_id ILIKE ?",
            "%" + q + "%",
            "%" + q + "%"));
  }

  @GetMapping("/jobs")
  public Object jobs(HttpServletRequest r) {
    user(r);
    return Map.of(
        "items",
        db.list("SELECT * FROM background_jobs ORDER BY created_at DESC LIMIT 100"),
        "metrics",
        db.list(
            "SELECT status,count(*) count,max(attempts) max_attempts,coalesce(max(extract(epoch"
                + " FROM(now()-available_at))) FILTER(WHERE status='PENDING'),0) max_wait_seconds"
                + " FROM background_jobs GROUP BY status"));
  }

  @PostMapping("/jobs/{id}/retry")
  public Object retry(HttpServletRequest r, @PathVariable String id) {
    var u = user(r);
    db.one("SELECT id FROM background_jobs WHERE id=? AND status='DEAD'", id);
    db.exec(
        "UPDATE background_jobs SET status='PENDING',attempts=0,available_at=now(),last_error=null"
            + " WHERE id=?",
        id);
    db.audit(str(u, "id"), "JOB_RETRY", "job", id, null, null);
    return Map.of("ok", true);
  }

  @GetMapping("/health")
  public Object health(HttpServletRequest r) {
    user(r);
    boolean available;
    try {
      available = "PONG".equals(redis.getConnectionFactory().getConnection().ping());
    } catch (Exception e) {
      available = false;
    }
    return Map.of(
        "database",
        db.count("SELECT 1") == 1 ? "UP" : "DOWN",
        "redis",
        available ? "UP" : "DEGRADED",
        "queue_fallback",
        "PostgreSQL outbox",
        "payment_mode",
        orders.isSandbox() ? "SANDBOX" : "UNCONFIGURED",
        "cache_ttl_seconds",
        60);
  }

  @GetMapping("/settings")
  public Object settings(HttpServletRequest r) {
    user(r);
    return orders.settings();
  }

  @PatchMapping("/settings")
  @Transactional
  public Object settings(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    var u = user(r);
    Map<String, Object> settings = new LinkedHashMap<>();
    for (String key : List.of("service_fee", "delivery_base", "delivery_per_km"))
      settings.put(key, range(b, key, 0, 100000));
    settings.put("tax_percent", range(b, "tax_percent", 0, 30));
    for (String key : List.of("payment_minutes", "restaurant_minutes", "cancellation_minutes"))
      settings.put(key, range(b, key, 1, 120));
    var old = orders.settings();
    db.exec("UPDATE settings SET data=?::jsonb WHERE id=1", db.json(settings));
    db.audit(str(u, "id"), "SETTINGS_UPDATE", "settings", "1", old, settings);
    return settings;
  }
}
