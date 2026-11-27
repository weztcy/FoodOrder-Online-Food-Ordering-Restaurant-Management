package com.foodorder.operations;

import static com.foodorder.common.Db.*;

import com.foodorder.catalog.CatalogService;
import com.foodorder.common.*;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ManagementService {
  private final Db db;
  private final CatalogService catalog;

  public ManagementService(Db d, CatalogService c) {
    db = d;
    catalog = c;
  }

  public void invalidate() {
    catalog.invalidate();
  }

  public List<Map<String, Object>> options(Map<String, Object> b, String field) {
    var opts = maps(b.getOrDefault(field, List.of()));
    ApiException.check(opts.size() <= 20, "Maksimal 20 pilihan.");
    Set<String> ids = new HashSet<>();
    for (var o : opts) {
      String id = text(o, "id", 1, 80);
      ApiException.check(ids.add(id), "ID pilihan harus unik.");
      text(o, "name", 1, 100);
      range(o, "price", 0, 1000000);
      if (o.containsKey("active")) bool(o, "active");
    }
    return opts;
  }

  @Transactional
  public Object menu(String actor, String rid, String mid, Map<String, Object> b, boolean update) {
    Map<String, Object> before =
        update ? db.one("SELECT * FROM menu_items WHERE id=? AND restaurant_id=?", mid, rid) : null;
    String category = text(b, "category_id", 1, 100);
    db.one(
        "SELECT id FROM menu_categories WHERE id=? AND restaurant_id=? AND active=true",
        category,
        rid);
    String name = text(b, "name", 2, 150),
        description = text(b, "description", 3, 1000),
        image = image(b);
    long price = range(b, "price", 1000, 10000000);
    boolean available = bool(b, "available"), popular = Boolean.TRUE.equals(b.get("popular"));
    var variants = options(b, "variants");
    var addons = options(b, "addons");
    db.exec(
        "INSERT INTO"
            + " menu_items(id,restaurant_id,category_id,name,description,price,image,available,popular,variants,addons)"
            + " VALUES(?,?,?,?,?,?,?,?,?,?::jsonb,?::jsonb) ON CONFLICT(id) DO UPDATE SET"
            + " category_id=excluded.category_id,name=excluded.name,description=excluded.description,price=excluded.price,image=excluded.image,available=excluded.available,popular=excluded.popular,variants=excluded.variants,addons=excluded.addons",
        mid,
        rid,
        category,
        name,
        description,
        price,
        image,
        available,
        popular,
        db.json(variants),
        db.json(addons));
    var after = db.one("SELECT * FROM menu_items WHERE id=?", mid);
    db.audit(actor, "MENU_SAVE", "menu_item", mid, before, after);
    invalidate();
    return after;
  }

  public static String image(Map<String, Object> b) {
    String image = text(b, "image", 1, 1000);
    ApiException.check(
        image.matches("^/images/[A-Za-z0-9_.-]+$")
            || image.startsWith("https://images.unsplash.com/"),
        "Gunakan gambar lokal /images/ atau URL images.unsplash.com.");
    return image;
  }

  @Transactional
  public Object restaurant(String actor, String rid, Map<String, Object> b, boolean create) {
    var before = create ? null : db.one("SELECT * FROM restaurants WHERE id=?", rid);
    String name = text(b, "name", 2, 150),
        desc = text(b, "description", 3, 1200),
        cat = text(b, "category", 2, 100);
    db.one("SELECT id FROM food_categories WHERE name=? AND active=true", cat);
    double lat, lon;
    try {
      lat = Double.parseDouble(str(b, "latitude"));
      lon = Double.parseDouble(str(b, "longitude"));
    } catch (Exception e) {
      throw ApiException.bad("Koordinat tidak valid.");
    }
    ApiException.check(
        Double.isFinite(lat)
            && Double.isFinite(lon)
            && lat >= -90
            && lat <= 90
            && lon >= -180
            && lon <= 180,
        "Koordinat tidak valid.");
    db.exec(
        "INSERT INTO"
            + " restaurants(id,name,description,category,address,area,image,price_level,eta,opening_hours,is_open,latitude,longitude,radius_km)"
            + " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET"
            + " name=excluded.name,description=excluded.description,category=excluded.category,address=excluded.address,area=excluded.area,image=excluded.image,price_level=excluded.price_level,eta=excluded.eta,opening_hours=excluded.opening_hours,is_open=excluded.is_open,latitude=excluded.latitude,longitude=excluded.longitude,radius_km=excluded.radius_km",
        rid,
        name,
        desc,
        cat,
        text(b, "address", 5, 500),
        text(b, "area", 2, 100),
        image(b),
        range(b, "price_level", 1, 3),
        range(b, "eta", 5, 180),
        text(b, "opening_hours", 3, 100),
        bool(b, "is_open"),
        lat,
        lon,
        range(b, "radius_km", 1, 50));
    var after = db.one("SELECT * FROM restaurants WHERE id=?", rid);
    db.audit(actor, "RESTAURANT_SAVE", "restaurant", rid, before, after);
    invalidate();
    return after;
  }

  public Map<String, Object> report(String rid, String from, String to) {
    LocalDate f, t;
    try {
      f =
          from == null
              ? LocalDate.now(ZoneId.of("Asia/Jakarta")).minusDays(29)
              : LocalDate.parse(from);
      t = to == null ? LocalDate.now(ZoneId.of("Asia/Jakarta")) : LocalDate.parse(to);
    } catch (Exception e) {
      throw ApiException.bad("Tanggal laporan tidak valid.");
    }
    ApiException.check(
        !f.isAfter(t) && java.time.temporal.ChronoUnit.DAYS.between(f, t) <= 366,
        "Rentang laporan maksimal 366 hari.");
    String start = f.atStartOfDay(ZoneId.of("Asia/Jakarta")).toInstant().toString(),
        end = t.plusDays(1).atStartOfDay(ZoneId.of("Asia/Jakarta")).toInstant().toString();
    List<Object> args = new ArrayList<>(List.of(start, end));
    String where = " WHERE o.created_at>=?::timestamptz AND o.created_at<?::timestamptz";
    if (rid != null) {
      where +=
          " AND o.restaurant_id=? AND o.payment_status IN ('PAID','REFUNDED','PARTIALLY_REFUNDED')";
      args.add(rid);
    }
    var summary =
        db.one(
            "SELECT count(*) orders,count(*) FILTER(WHERE status='COMPLETED') completed,count(*)"
                + " FILTER(WHERE status IN"
                + " ('PENDING_RESTAURANT','CONFIRMED','PREPARING','READY_FOR_PICKUP','ON_DELIVERY'))"
                + " active,coalesce(sum((totals->>'subtotal')::bigint) FILTER(WHERE payment_status"
                + " IN ('PAID','REFUNDED','PARTIALLY_REFUNDED')),0)"
                + " gross,coalesce(sum((totals->>'discount')::bigint) FILTER(WHERE payment_status"
                + " IN ('PAID','REFUNDED','PARTIALLY_REFUNDED')),0) discounts,coalesce(sum(total)"
                + " FILTER(WHERE payment_status IN ('PAID','REFUNDED','PARTIALLY_REFUNDED')),0)"
                + " transaction_value FROM orders o"
                + where,
            args.toArray());
    long refunds =
        db.count(
            "SELECT coalesce(sum(f.amount),0) FROM refunds f JOIN payments p ON p.id=f.payment_id"
                + " JOIN orders o ON o.id=p.order_id"
                + where
                + " AND f.status='SUCCEEDED'",
            args.toArray());
    summary.put("refunds", refunds);
    summary.put("net", num(summary, "transaction_value") - refunds);
    var daily =
        db.list(
            "SELECT to_char(o.created_at AT TIME ZONE 'Asia/Jakarta','YYYY-MM-DD') AS day,count(*)"
                + " orders,coalesce(sum(total) FILTER(WHERE payment_status IN"
                + " ('PAID','REFUNDED','PARTIALLY_REFUNDED')),0) revenue FROM orders o"
                + where
                + " GROUP BY 1 ORDER BY 1",
            args.toArray());
    var recent =
        db.list(
            "SELECT o.*,r.name restaurant_name,u.name customer_name FROM orders o JOIN restaurants"
                + " r ON r.id=o.restaurant_id JOIN users u ON u.id=o.customer_id"
                + where
                + " ORDER BY o.created_at DESC LIMIT 100",
            args.toArray());
    return new LinkedHashMap<>(
        Map.of(
            "summary",
            summary,
            "daily",
            daily,
            "orders",
            recent,
            "from",
            f.toString(),
            "to",
            t.toString()));
  }
}
