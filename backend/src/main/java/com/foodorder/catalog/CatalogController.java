package com.foodorder.catalog;

import static com.foodorder.common.Db.*;

import com.foodorder.auth.AuthService;
import com.foodorder.common.*;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class CatalogController {
  private final Db db;
  private final CatalogService catalog;
  private final AuthService auth;

  public CatalogController(Db db, CatalogService catalog, AuthService auth) {
    this.db = db;
    this.catalog = catalog;
    this.auth = auth;
  }

  @GetMapping("/categories")
  public Object categories() {
    return catalog.cached(
        "categories",
        () -> db.list("SELECT * FROM food_categories WHERE active=true ORDER BY sort_order,name"));
  }

  @GetMapping("/config")
  public Object config() {
    return db.one(
        "SELECT data->>'cancellation_minutes' cancellation_minutes,data->>'payment_minutes'"
            + " payment_minutes,data->>'delivery_base' delivery_base FROM settings WHERE id=1");
  }

  @GetMapping("/restaurants")
  public Object restaurants(@RequestParam Map<String, String> q) {
    return catalog.cached(
        "restaurants:" + hash(db.json(new TreeMap<>(q))), () -> catalog.discover(q));
  }

  @GetMapping("/restaurants/{id}")
  public Object restaurant(@PathVariable String id) {
    return catalog.cached("restaurant:" + id, () -> catalog.restaurant(id));
  }

  @GetMapping("/restaurants/{id}/menu")
  public Object menu(
      @PathVariable String id,
      @RequestParam(defaultValue = "1") int page,
      @RequestParam(defaultValue = "60") int size) {
    ApiException.check(
        page > 0 && page < 10000 && size > 0 && size <= 100, "Pagination tidak valid.");
    return catalog.cached(
        "menu:" + id + ":" + page + ":" + size,
        () -> {
          catalog.restaurant(id);
          return Map.of(
              "items",
              db.list(
                  "SELECT m.*,c.name category_name FROM menu_items m JOIN menu_categories c ON"
                      + " c.id=m.category_id WHERE m.restaurant_id=? AND m.archived=false AND"
                      + " c.active=true ORDER BY c.sort_order,m.popular DESC,m.name,m.id LIMIT ?"
                      + " OFFSET ?",
                  id,
                  size,
                  (page - 1) * size),
              "categories",
              db.list(
                  "SELECT * FROM menu_categories WHERE restaurant_id=? AND active=true ORDER BY"
                      + " sort_order",
                  id),
              "total",
              db.count(
                  "SELECT count(*) FROM menu_items m JOIN menu_categories c ON c.id=m.category_id"
                      + " WHERE m.restaurant_id=? AND m.archived=false AND c.active=true",
                  id));
        });
  }

  @GetMapping("/restaurants/{id}/reviews")
  public Object reviews(@PathVariable String id) {
    return db.list(
        "SELECT r.*,u.name FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.restaurant_id=?"
            + " ORDER BY r.created_at DESC LIMIT 50",
        id);
  }

  @GetMapping("/promotions")
  public Object promotions() {
    return db.list(
        "SELECT code,type,value,max_discount,minimum,ends_at,restaurant_id FROM promotions WHERE"
            + " active=true AND starts_at<=now() AND ends_at>now() AND used<quota AND customer_id"
            + " IS NULL ORDER BY value DESC");
  }

  @PostMapping("/orders/{id}/review")
  @Transactional
  public Object review(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    var u = auth.require(r, "CUSTOMER");
    var o =
        db.one(
            "SELECT * FROM orders WHERE id=? AND customer_id=? AND status='COMPLETED' FOR UPDATE",
            id,
            u.get("id"));
    long rating = range(b, "rating", 1, 5);
    db.exec(
        "INSERT INTO reviews(id,order_id,restaurant_id,user_id,rating,comment) VALUES(?,?,?,?,?,?)",
        Db.id(),
        id,
        o.get("restaurant_id"),
        u.get("id"),
        rating,
        text(b, "comment", 3, 1000));
    db.exec(
        "UPDATE restaurants SET rating=(SELECT round(avg(rating)::numeric,2) FROM reviews WHERE"
            + " restaurant_id=?),review_count=(SELECT count(*) FROM reviews WHERE restaurant_id=?)"
            + " WHERE id=?",
        o.get("restaurant_id"),
        o.get("restaurant_id"),
        o.get("restaurant_id"));
    catalog.invalidate();
    return Map.of("ok", true);
  }
}
