package com.foodorder.commerce;

import static com.foodorder.common.Db.*;

import com.foodorder.common.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CartService {
  private final Db db;

  public CartService(Db db) {
    this.db = db;
  }

  public void lock(String uid) {
    db.exec("INSERT INTO carts(user_id) VALUES(?) ON CONFLICT DO NOTHING", uid);
    db.one("SELECT * FROM carts WHERE user_id=? FOR UPDATE", uid);
  }

  public Map<String, Object> get(String uid) {
    var c = db.optional("SELECT * FROM carts WHERE user_id=?", uid);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("restaurant_id", c == null ? null : c.get("restaurant_id"));
    out.put(
        "restaurant",
        c == null || c.get("restaurant_id") == null
            ? null
            : db.optional(
                "SELECT id,name,is_open,status FROM restaurants WHERE id=?",
                c.get("restaurant_id")));
    var items =
        db.list(
            "SELECT c.*,m.name,m.price,m.image,m.available,m.archived,m.variants,m.addons AS"
                + " addon_options FROM cart_items c JOIN menu_items m ON m.id=c.menu_item_id WHERE"
                + " user_id=? ORDER BY c.id",
            uid);
    long total = 0;
    for (var i : items) {
      try {
        var priced = price(i, false);
        i.put("unit_price", priced.get("unit_price"));
        i.put("line_total", num(priced, "unit_price") * num(i, "quantity"));
        i.put("option_labels", priced.get("option_labels"));
        i.put("valid", true);
        total += num(i, "line_total");
      } catch (ApiException e) {
        i.put("unit_price", num(i, "price"));
        i.put("line_total", num(i, "price") * num(i, "quantity"));
        i.put("valid", false);
        i.put("error", e.getMessage());
      }
    }
    out.put("items", items);
    out.put("subtotal", total);
    return out;
  }

  public Map<String, Object> price(Map<String, Object> line, boolean lock) {
    var m =
        db.one(
            "SELECT m.* FROM menu_items m JOIN menu_categories c ON c.id=m.category_id WHERE m.id=?"
                + " AND c.active=true"
                + (lock ? " FOR SHARE OF m,c" : ""),
            line.get("menu_item_id"));
    ApiException.check(
        Boolean.TRUE.equals(m.get("available")) && !Boolean.TRUE.equals(m.get("archived")),
        str(m, "name") + " sedang tidak tersedia.");
    long unit = num(m, "price");
    List<String> labels = new ArrayList<>();
    String selected = str(line, "variant");
    var variants = maps(m.get("variants"));
    if (!variants.isEmpty()) {
      var option =
          variants.stream()
              .filter(v -> str(v, "id").equals(selected) && !Boolean.FALSE.equals(v.get("active")))
              .findFirst()
              .orElseThrow(
                  () -> ApiException.bad("Pilih varian yang tersedia untuk " + str(m, "name")));
      unit += num(option, "price");
      labels.add(str(option, "name"));
    } else ApiException.check(selected.isBlank(), "Varian tidak valid.");
    var addons = strings(line.getOrDefault("addons", List.of()));
    ApiException.check(new HashSet<>(addons).size() == addons.size(), "Add-on duplikat.");
    for (String a : addons) {
      var option =
          maps(m.get("addons")).stream()
              .filter(v -> str(v, "id").equals(a) && !Boolean.FALSE.equals(v.get("active")))
              .findFirst()
              .orElseThrow(() -> ApiException.bad("Add-on sudah tidak tersedia."));
      unit += num(option, "price");
      labels.add(str(option, "name"));
    }
    return new LinkedHashMap<>(
        Map.of(
            "menu_item_id",
            m.get("id"),
            "name",
            m.get("name"),
            "image",
            m.get("image"),
            "base_price",
            m.get("price"),
            "unit_price",
            unit,
            "variant",
            selected,
            "addons",
            addons,
            "option_labels",
            labels,
            "restaurant_id",
            m.get("restaurant_id")));
  }

  @Transactional
  public Object add(String uid, Map<String, Object> b) {
    lock(uid);
    String mid = text(b, "menu_item_id", 1, 100);
    long qty = range(b, "quantity", 1, 50);
    String note = text(b, "note", 0, 300);
    var line = new LinkedHashMap<>(b);
    line.put("menu_item_id", mid);
    line.put("variant", str(b, "variant"));
    line.put("addons", strings(b.getOrDefault("addons", List.of())));
    var priced = price(line, true);
    var restaurant =
        db.one(
            "SELECT * FROM restaurants WHERE id=? AND status='ACTIVE' AND is_open=true FOR SHARE",
            priced.get("restaurant_id"));
    var c = db.one("SELECT * FROM carts WHERE user_id=?", uid);
    if (c.get("restaurant_id") != null && !c.get("restaurant_id").equals(restaurant.get("id"))) {
      if (!Boolean.TRUE.equals(b.get("replace")))
        throw new ApiException(
            409,
            "CART_RESTAURANT_CONFLICT",
            "Keranjang berisi menu restoran lain. Kosongkan untuk mengganti restoran.");
      db.exec("DELETE FROM cart_items WHERE user_id=?", uid);
    }
    ApiException.check(
        db.count("SELECT count(*) FROM cart_items WHERE user_id=?", uid) < 50,
        "Keranjang maksimal 50 item.");
    db.exec(
        "UPDATE carts SET restaurant_id=?,updated_at=now() WHERE user_id=?",
        restaurant.get("id"),
        uid);
    db.exec(
        "INSERT INTO cart_items(id,user_id,menu_item_id,quantity,note,variant,addons)"
            + " VALUES(?,?,?,?,?,?,?::jsonb)",
        id(),
        uid,
        mid,
        qty,
        note,
        line.get("variant"),
        db.json(line.get("addons")));
    return get(uid);
  }

  @Transactional
  public Object update(String uid, String item, Map<String, Object> b) {
    lock(uid);
    db.one("SELECT id FROM cart_items WHERE id=? AND user_id=?", item, uid);
    db.exec(
        "UPDATE cart_items SET quantity=?,note=? WHERE id=? AND user_id=?",
        range(b, "quantity", 1, 50),
        text(b, "note", 0, 300),
        item,
        uid);
    return get(uid);
  }

  @Transactional
  public Object delete(String uid, String item) {
    lock(uid);
    if (item.equals("all")) db.exec("DELETE FROM cart_items WHERE user_id=?", uid);
    else db.exec("DELETE FROM cart_items WHERE id=? AND user_id=?", item, uid);
    if (db.count("SELECT count(*) FROM cart_items WHERE user_id=?", uid) == 0)
      db.exec("UPDATE carts SET restaurant_id=null WHERE user_id=?", uid);
    return get(uid);
  }
}
