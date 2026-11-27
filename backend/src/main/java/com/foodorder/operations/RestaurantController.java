package com.foodorder.operations;

import static com.foodorder.common.Db.*;

import com.foodorder.auth.AuthService;
import com.foodorder.commerce.OrderService;
import com.foodorder.common.*;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/restaurant")
public class RestaurantController {
  private final Db db;
  private final AuthService auth;
  private final OrderService orders;
  private final ManagementService management;

  public RestaurantController(Db d, AuthService a, OrderService o, ManagementService m) {
    db = d;
    auth = a;
    orders = o;
    management = m;
  }

  private Map<String, Object> user(HttpServletRequest r, boolean manager) {
    return manager ? auth.require(r, "MANAGER") : auth.require(r, "MANAGER", "STAFF");
  }

  @GetMapping("/dashboard")
  public Object dashboard(
      HttpServletRequest r,
      @RequestParam(required = false) String from,
      @RequestParam(required = false) String to) {
    var u = user(r, false);
    var report = management.report(str(u, "restaurant_id"), from, to);
    report.put(
        "today",
        db.one(
            "SELECT count(*) orders,count(*) FILTER(WHERE status='COMPLETED') completed FROM orders"
                + " WHERE restaurant_id=? AND payment_status IN"
                + " ('PAID','REFUNDED','PARTIALLY_REFUNDED') AND (created_at AT TIME ZONE"
                + " 'Asia/Jakarta')::date=(now() AT TIME ZONE 'Asia/Jakarta')::date",
            u.get("restaurant_id")));
    return report;
  }

  @GetMapping("/profile")
  public Object profile(HttpServletRequest r) {
    return db.one("SELECT * FROM restaurants WHERE id=?", user(r, false).get("restaurant_id"));
  }

  @PatchMapping("/profile")
  public Object saveProfile(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    var u = user(r, true);
    return management.restaurant(str(u, "id"), str(u, "restaurant_id"), b, false);
  }

  @GetMapping("/orders")
  public Object list(
      HttpServletRequest r,
      @RequestParam(defaultValue = "") String status,
      @RequestParam(defaultValue = "") String q,
      @RequestParam(defaultValue = "1") int page,
      @RequestParam(defaultValue = "30") int size) {
    var u = user(r, false);
    ApiException.check(
        page >= 1 && page < 10000 && size >= 1 && size <= 100, "Pagination tidak valid.");
    String condition =
        " FROM orders o JOIN users u ON u.id=o.customer_id WHERE o.restaurant_id=? AND o.status NOT"
            + " IN ('PENDING_PAYMENT','PAYMENT_EXPIRED') AND o.payment_status IN"
            + " ('PAID','REFUNDED','PARTIALLY_REFUNDED') AND (?='' OR o.status=?) AND"
            + " (o.order_number ILIKE ? OR u.name ILIKE ?)";
    Object[] args = {u.get("restaurant_id"), status, status, "%" + q + "%", "%" + q + "%"};
    var a = new ArrayList<>(Arrays.asList(args));
    a.add(size);
    a.add((page - 1) * size);
    return Map.of(
        "items",
        db.list(
            "SELECT o.*,u.name customer_name"
                + condition
                + " ORDER BY o.created_at DESC,o.id DESC LIMIT ? OFFSET ?",
            a.toArray()),
        "total",
        db.count("SELECT count(*)" + condition, args));
  }

  @PatchMapping("/orders/{id}/status")
  public Object status(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    return orders.transition(
        user(r, false), id, text(b, "status", 3, 40), text(b, "reason", 0, 300));
  }

  @GetMapping("/menu-items")
  public Object menu(HttpServletRequest r) {
    return db.list(
        "SELECT m.*,c.name category_name FROM menu_items m JOIN menu_categories c ON"
            + " c.id=m.category_id WHERE m.restaurant_id=? AND m.archived=false ORDER BY m.name",
        user(r, false).get("restaurant_id"));
  }

  @PostMapping("/menu-items")
  public Object addMenu(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    var u = user(r, true);
    return management.menu(str(u, "id"), str(u, "restaurant_id"), id(), b, false);
  }

  @PatchMapping("/menu-items/{id}")
  public Object updateMenu(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    var u = user(r, true);
    return management.menu(str(u, "id"), str(u, "restaurant_id"), id, b, true);
  }

  @PatchMapping("/menu-items/{id}/availability")
  @Transactional
  public Object availability(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    var u = user(r, false);
    var before =
        db.one(
            "SELECT * FROM menu_items WHERE id=? AND restaurant_id=? AND archived=false",
            id,
            u.get("restaurant_id"));
    db.exec("UPDATE menu_items SET available=? WHERE id=?", bool(b, "available"), id);
    db.audit(
        str(u, "id"),
        "MENU_AVAILABILITY",
        "menu_item",
        id,
        Map.of("available", before.get("available")),
        b);
    management.invalidate();
    return Map.of("ok", true);
  }

  @DeleteMapping("/menu-items/{id}")
  @Transactional
  public Object archive(HttpServletRequest r, @PathVariable String id) {
    var u = user(r, true);
    db.one("SELECT id FROM menu_items WHERE id=? AND restaurant_id=?", id, u.get("restaurant_id"));
    db.exec("UPDATE menu_items SET archived=true,available=false WHERE id=?", id);
    db.audit(str(u, "id"), "MENU_ARCHIVE", "menu_item", id, null, null);
    management.invalidate();
    return Map.of("ok", true);
  }

  @GetMapping("/categories")
  public Object categories(HttpServletRequest r) {
    return db.list(
        "SELECT * FROM menu_categories WHERE restaurant_id=? ORDER BY sort_order,name",
        user(r, false).get("restaurant_id"));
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
    var u = user(r, true);
    if (update)
      db.one(
          "SELECT id FROM menu_categories WHERE id=? AND restaurant_id=?",
          id,
          u.get("restaurant_id"));
    db.exec(
        "INSERT INTO menu_categories(id,restaurant_id,name,sort_order,active) VALUES(?,?,?,?,?) ON"
            + " CONFLICT(id) DO UPDATE SET"
            + " name=excluded.name,sort_order=excluded.sort_order,active=excluded.active",
        id,
        u.get("restaurant_id"),
        text(b, "name", 2, 100),
        range(b, "sort_order", 0, 1000),
        bool(b, "active"));
    db.audit(str(u, "id"), "MENU_CATEGORY_SAVE", "menu_category", id, null, b);
    management.invalidate();
    return Map.of("ok", true);
  }

  @DeleteMapping("/categories/{id}")
  @Transactional
  public Object deleteCategory(HttpServletRequest r, @PathVariable String id) {
    var u = user(r, true);
    db.exec(
        "UPDATE menu_categories SET active=false WHERE id=? AND restaurant_id=?",
        id,
        u.get("restaurant_id"));
    management.invalidate();
    return Map.of("ok", true);
  }

  @GetMapping("/staff")
  public Object staff(HttpServletRequest r) {
    return db.list(
        "SELECT id,name,email,phone,role,status,created_at FROM users WHERE restaurant_id=? ORDER"
            + " BY name",
        user(r, true).get("restaurant_id"));
  }

  @PostMapping("/staff")
  @Transactional
  public Object invite(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    var u = user(r, true);
    String role = text(b, "role", 3, 20);
    ApiException.check(Set.of("STAFF", "MANAGER").contains(role), "Peran tidak valid.");
    String uid = id();
    db.exec(
        "INSERT INTO users(id,name,email,phone,password_hash,role,restaurant_id)"
            + " VALUES(?,?,?,?,?,?,?)",
        uid,
        text(b, "name", 2, 100),
        AuthService.email(b),
        AuthService.phone(b),
        auth.password(b),
        role,
        u.get("restaurant_id"));
    db.audit(str(u, "id"), "STAFF_INVITE", "user", uid, null, Map.of("role", role));
    return Map.of("ok", true);
  }

  @PatchMapping("/staff/{id}")
  @Transactional
  public Object editStaff(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    var u = user(r, true);
    ApiException.check(!id.equals(str(u, "id")), "Anda tidak dapat mengubah izin akun sendiri.");
    db.one("SELECT id FROM users WHERE id=? AND restaurant_id=?", id, u.get("restaurant_id"));
    String status = text(b, "status", 3, 20), role = text(b, "role", 3, 20);
    ApiException.check(
        Set.of("ACTIVE", "SUSPENDED").contains(status) && Set.of("STAFF", "MANAGER").contains(role),
        "Status/peran tidak valid.");
    db.exec("UPDATE users SET status=?,role=? WHERE id=?", status, role, id);
    db.exec("DELETE FROM sessions WHERE user_id=?", id);
    db.audit(str(u, "id"), "STAFF_UPDATE", "user", id, null, b);
    return Map.of("ok", true);
  }

  @GetMapping("/reports/sales")
  public Object report(
      HttpServletRequest r,
      @RequestParam(required = false) String from,
      @RequestParam(required = false) String to) {
    return management.report(str(user(r, true), "restaurant_id"), from, to);
  }

  @GetMapping(value = "/reports/sales/export", produces = "text/csv")
  public ResponseEntity<String> export(
      HttpServletRequest r,
      @RequestParam(required = false) String from,
      @RequestParam(required = false) String to) {
    var report = management.report(str(user(r, true), "restaurant_id"), from, to);
    StringBuilder csv = new StringBuilder("Tanggal,Pesanan,Nilai transaksi IDR\r\n");
    for (var row : maps(report.get("daily")))
      csv.append(row.get("day"))
          .append(',')
          .append(row.get("orders"))
          .append(',')
          .append(row.get("revenue"))
          .append("\r\n");
    return ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=foodorder-sales.csv")
        .body(csv.toString());
  }
}
