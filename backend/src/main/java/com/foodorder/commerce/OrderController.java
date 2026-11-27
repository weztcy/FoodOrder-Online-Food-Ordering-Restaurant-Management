package com.foodorder.commerce;

import static com.foodorder.common.Db.*;

import com.foodorder.auth.AuthService;
import com.foodorder.common.*;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class OrderController {
  private final Db db;
  private final AuthService auth;
  private final OrderService orders;
  private final CartService cart;

  public OrderController(Db d, AuthService a, OrderService o, CartService c) {
    db = d;
    auth = a;
    orders = o;
    cart = c;
  }

  @PostMapping("/checkout/preview")
  public Object preview(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    return orders.preview(str(auth.require(r, "CUSTOMER"), "id"), b);
  }

  @PostMapping("/orders")
  public Object create(
      HttpServletRequest r,
      @RequestBody Map<String, Object> b,
      @RequestHeader(value = "Idempotency-Key", required = false) String key) {
    return orders.create(str(auth.require(r, "CUSTOMER"), "id"), b, key);
  }

  @GetMapping("/orders")
  public Object list(
      HttpServletRequest r,
      @RequestParam(defaultValue = "1") int page,
      @RequestParam(defaultValue = "20") int size,
      @RequestParam(defaultValue = "all") String scope) {
    var u = auth.require(r, "CUSTOMER");
    ApiException.check(
        page >= 1 && page <= 10000 && size >= 1 && size <= 100, "Pagination tidak valid.");
    ApiException.check(
        Set.of("all", "active", "history").contains(scope), "Filter pesanan tidak valid.");
    String active =
        "('PENDING_PAYMENT','PENDING_RESTAURANT','CONFIRMED','PREPARING','READY_FOR_PICKUP','ON_DELIVERY')";
    String condition =
        scope.equals("all")
            ? ""
            : scope.equals("active")
                ? " AND o.status IN " + active
                : " AND o.status NOT IN " + active;
    return Map.of(
        "items",
        db.list(
            "SELECT o.*,r.name restaurant_name,r.image restaurant_image FROM orders o JOIN"
                + " restaurants r ON r.id=o.restaurant_id WHERE o.customer_id=?"
                + condition
                + " ORDER BY"
                + " o.created_at DESC,o.id DESC LIMIT ? OFFSET ?",
            u.get("id"),
            size,
            (page - 1) * size),
        "total",
        db.count("SELECT count(*) FROM orders o WHERE o.customer_id=?" + condition, u.get("id")));
  }

  @GetMapping("/orders/{id}")
  public Object detail(HttpServletRequest r, @PathVariable String id) {
    var u = auth.require(r);
    var o = orders.detail(id);
    orders.authorize(u, o);
    return o;
  }

  @PostMapping("/orders/{id}/cancel")
  public Object cancel(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    return orders.cancel(auth.require(r, "CUSTOMER"), id, text(b, "reason", 3, 300));
  }

  @PostMapping("/orders/{id}/reorder")
  public Object reorder(HttpServletRequest r, @PathVariable String id) {
    var u = auth.require(r, "CUSTOMER");
    var o = orders.detail(id);
    orders.authorize(u, o);
    ApiException.check(
        cart.get(str(u, "id")).get("restaurant_id") == null,
        "Kosongkan keranjang sebelum memesan ulang.");
    List<String> skipped = new ArrayList<>();
    for (var i : maps(o.get("items"))) {
      try {
        cart.add(str(u, "id"), i);
      } catch (ApiException e) {
        skipped.add(str(i, "name") + ": " + e.getMessage());
      }
    }
    return Map.of("cart", cart.get(str(u, "id")), "skipped", skipped);
  }

  @PostMapping("/payments")
  public Object payment(
      HttpServletRequest r,
      @RequestBody Map<String, Object> b,
      @RequestHeader("Idempotency-Key") String key) {
    ApiException.check(key.matches("[A-Za-z0-9_-]{8,100}"), "Idempotency-Key tidak valid.");
    var u = auth.require(r, "CUSTOMER");
    var o = orders.detail(text(b, "order_id", 1, 100));
    orders.authorize(u, o);
    return o.get("payment");
  }

  @PostMapping("/payments/{id}/simulate")
  public Object simulate(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    if (!orders.isSandbox()) throw new ApiException(404, "NOT_FOUND", "Simulator tidak aktif.");
    var u = auth.require(r, "CUSTOMER");
    var p = db.one("SELECT * FROM payments WHERE id=?", id);
    var o = orders.detail(str(p, "order_id"));
    orders.authorize(u, o);
    String raw =
        db.json(
            Map.of(
                "event_id",
                str(b, "event_id").isBlank() ? "demo-" + Db.id() : text(b, "event_id", 5, 200),
                "reference",
                p.get("provider_reference"),
                "amount",
                p.get("amount"),
                "status",
                text(b, "status", 3, 30)));
    orders.webhook(raw, orders.signature(raw));
    return orders.detail(str(p, "order_id"));
  }

  @PostMapping(value = "/payments/webhook/sandbox", consumes = "application/json")
  public Object webhook(
      @RequestBody String raw,
      @RequestHeader(value = "X-Payment-Signature", required = false) String sig) {
    return orders.webhook(raw, sig);
  }
}
