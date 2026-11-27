package com.foodorder.commerce;

import static com.foodorder.common.Db.*;

import com.foodorder.catalog.CatalogService;
import com.foodorder.common.*;
import com.foodorder.infrastructure.Jobs;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {
  private final Db db;
  private final CartService cart;
  private final Jobs jobs;
  private final String secret;
  private final boolean sandbox;

  public boolean isSandbox() {
    return sandbox;
  }

  public OrderService(
      Db d,
      CartService c,
      Jobs j,
      @Value("${app.webhook-secret}") String secret,
      @Value("${app.sandbox}") boolean sandbox) {
    db = d;
    cart = c;
    jobs = j;
    this.secret = secret;
    this.sandbox = sandbox;
    ApiException.check(secret.length() >= 24, "PAYMENT_WEBHOOK_SECRET minimal 24 karakter.");
  }

  public Map<String, Object> settings() {
    return obj(db.one("SELECT data FROM settings WHERE id=1").get("data"));
  }

  @Transactional
  public Map<String, Object> preview(String uid, Map<String, Object> b) {
    cart.lock(uid);
    return quote(uid, b, false);
  }

  private Map<String, Object> quote(String uid, Map<String, Object> b, boolean locks) {
    var c = db.one("SELECT * FROM carts WHERE user_id=?", uid);
    var lines = db.list("SELECT * FROM cart_items WHERE user_id=? ORDER BY id", uid);
    ApiException.check(!lines.isEmpty(), "Keranjang masih kosong.");
    var restaurant =
        db.one(
            "SELECT * FROM restaurants WHERE id=?" + (locks ? " FOR SHARE" : ""),
            c.get("restaurant_id"));
    ApiException.check(
        str(restaurant, "status").equals("ACTIVE")
            && Boolean.TRUE.equals(restaurant.get("is_open")),
        "Restoran sedang tutup atau tidak aktif.");
    var address =
        db.one(
            "SELECT * FROM addresses WHERE id=? AND user_id=?" + (locks ? " FOR SHARE" : ""),
            text(b, "address_id", 1, 100),
            uid);
    double km = CatalogService.distance(restaurant, address);
    ApiException.check(
        km <= num(restaurant, "radius_km"),
        "Alamat di luar radius pengiriman restoran (" + restaurant.get("radius_km") + " km).");
    List<Map<String, Object>> items = new ArrayList<>();
    long subtotal = 0;
    for (var line : lines) {
      var item = cart.price(line, locks);
      ApiException.check(
          item.get("restaurant_id").equals(restaurant.get("id")), "Keranjang tidak konsisten.");
      item.put("quantity", line.get("quantity"));
      item.put("note", line.get("note"));
      item.put("line_total", num(item, "unit_price") * num(line, "quantity"));
      items.add(item);
      subtotal += num(item, "line_total");
    }
    long discount = 0;
    Map<String, Object> promo = null;
    String code = str(b, "promo_code").strip().toUpperCase();
    if (!code.isBlank()) {
      promo =
          db.optional("SELECT * FROM promotions WHERE code=?" + (locks ? " FOR UPDATE" : ""), code);
      ApiException.check(promo != null, "Kode promo tidak ditemukan.");
      Instant now = Instant.now();
      ApiException.check(
          Boolean.TRUE.equals(promo.get("active"))
              && !now.isBefore(Instant.parse(str(promo, "starts_at")))
              && now.isBefore(Instant.parse(str(promo, "ends_at"))),
          "Promo sudah berakhir atau belum aktif.");
      ApiException.check(num(promo, "used") < num(promo, "quota"), "Kuota promo sudah habis.");
      ApiException.check(
          subtotal >= num(promo, "minimum"),
          "Belanja minimum promo Rp " + promo.get("minimum") + ".");
      ApiException.check(
          promo.get("restaurant_id") == null
              || promo.get("restaurant_id").equals(restaurant.get("id")),
          "Promo tidak berlaku untuk restoran ini.");
      ApiException.check(
          promo.get("customer_id") == null || promo.get("customer_id").equals(uid),
          "Promo tidak berlaku untuk akun ini.");
      ApiException.check(
          db.count(
                  "SELECT count(*) FROM promotion_usage WHERE promotion_id=? AND user_id=?",
                  promo.get("id"),
                  uid)
              < num(promo, "per_user_limit"),
          "Batas penggunaan promo Anda sudah tercapai.");
      discount =
          Math.min(
              subtotal,
              Math.min(
                  num(promo, "max_discount"),
                  str(promo, "type").equals("PERCENT")
                      ? subtotal * num(promo, "value") / 100
                      : num(promo, "value")));
    }
    var cfg = settings();
    long service = num(cfg, "service_fee"),
        delivery = num(cfg, "delivery_base") + (long) Math.ceil(km) * num(cfg, "delivery_per_km"),
        tax = (subtotal - discount) * num(cfg, "tax_percent") / 100,
        total = subtotal - discount + service + delivery + tax;
    Map<String, Object> totals = new LinkedHashMap<>();
    totals.put("subtotal", subtotal);
    totals.put("discount", discount);
    totals.put("service", service);
    totals.put("delivery", delivery);
    totals.put("tax", tax);
    totals.put("total", total);
    totals.put("distance_km", Math.round(km * 10) / 10.0);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("restaurant_id", restaurant.get("id"));
    out.put("restaurant_name", restaurant.get("name"));
    out.put("items", items);
    out.put("address", address);
    out.put("totals", totals);
    out.put("promo", promo);
    out.put(
        "fingerprint", hash(db.json(List.of(items, address, totals, promo == null ? "" : promo))));
    return out;
  }

  @Transactional
  public Map<String, Object> create(String uid, Map<String, Object> b, String key) {
    ApiException.check(
        key != null && key.matches("[A-Za-z0-9_-]{8,100}"),
        "Idempotency-Key wajib diisi (8–100 karakter).");
    cart.lock(uid);
    var existing =
        db.optional("SELECT id FROM orders WHERE customer_id=? AND idempotency_key=?", uid, key);
    if (existing != null) return detail(str(existing, "id"));
    if (!sandbox)
      throw new ApiException(
          503,
          "PROVIDER_REQUIRED",
          "Gateway produksi belum dikonfigurasi. Aktifkan sandbox untuk pengujian lokal.");
    var q = quote(uid, b, true);
    if (!str(q, "fingerprint").equals(str(b, "fingerprint")))
      throw new ApiException(
          409,
          "QUOTE_CHANGED",
          "Harga atau rincian pesanan berubah. Tinjau ringkasan terbaru lalu konfirmasi kembali.");
    String oid = id(),
        number =
            "FO-"
                + LocalDate.now(ZoneOffset.UTC).toString().replace("-", "")
                + "-"
                + oid.substring(0, 8).toUpperCase();
    var cfg = settings();
    db.exec(
        "INSERT INTO"
            + " orders(id,order_number,customer_id,restaurant_id,status,payment_status,items,address_snapshot,totals,promo_snapshot,total,idempotency_key,expires_at)"
            + " VALUES(?,?,?,?,'PENDING_PAYMENT','PENDING',?::jsonb,?::jsonb,?::jsonb,?::jsonb,?,?,now()+(?*interval"
            + " '1 minute'))",
        oid,
        number,
        uid,
        q.get("restaurant_id"),
        db.json(q.get("items")),
        db.json(q.get("address")),
        db.json(q.get("totals")),
        db.json(q.get("promo")),
        num(obj(q.get("totals")), "total"),
        key,
        num(cfg, "payment_minutes"));
    var p = q.get("promo");
    if (p != null) {
      var promo = obj(p);
      db.exec("UPDATE promotions SET used=used+1 WHERE id=?", promo.get("id"));
      db.exec(
          "INSERT INTO promotion_usage VALUES(?,?,?,?,?)",
          id(),
          promo.get("id"),
          uid,
          oid,
          num(obj(q.get("totals")), "discount"));
    }
    String method = str(b, "payment_method");
    ApiException.check(
        Set.of("QRIS", "VIRTUAL_ACCOUNT", "EWALLET").contains(method),
        "Metode pembayaran tidak didukung.");
    db.exec(
        "INSERT INTO payments(id,order_id,provider_reference,amount,method) VALUES(?,?,?,?,?)",
        id(),
        oid,
        "SBX-" + oid,
        num(obj(q.get("totals")), "total"),
        method);
    db.exec(
        "INSERT INTO order_history(id,order_id,to_status,actor_id,note)"
            + " VALUES(?,?,'PENDING_PAYMENT',?,'Pesanan dibuat')",
        id(),
        oid,
        uid);
    db.audit(uid, "ORDER_CREATED", "order", oid, null, Map.of("total", q.get("totals")));
    db.exec("DELETE FROM cart_items WHERE user_id=?", uid);
    db.exec("UPDATE carts SET restaurant_id=null WHERE user_id=?", uid);
    notify(
        uid,
        oid,
        "PENDING_PAYMENT",
        "Pesanan dibuat",
        "Selesaikan pembayaran sebelum batas waktu.");
    return detail(oid);
  }

  public Map<String, Object> detail(String oid) {
    var o =
        db.one(
            "SELECT o.*,r.name restaurant_name,r.image restaurant_image,u.name customer_name FROM"
                + " orders o JOIN restaurants r ON r.id=o.restaurant_id JOIN users u ON"
                + " u.id=o.customer_id WHERE o.id=?",
            oid);
    o.put(
        "history",
        db.list(
            "SELECT h.*,coalesce(u.name,'Sistem') actor_name FROM order_history h LEFT JOIN users u"
                + " ON u.id=h.actor_id WHERE order_id=? ORDER BY h.created_at",
            oid));
    o.put("payment", db.optional("SELECT * FROM payments WHERE order_id=?", oid));
    o.put(
        "refunds",
        db.list(
            "SELECT f.* FROM refunds f JOIN payments p ON p.id=f.payment_id WHERE p.order_id=?"
                + " ORDER BY f.created_at",
            oid));
    o.put("review", db.optional("SELECT * FROM reviews WHERE order_id=?", oid));
    o.put("sandbox", sandbox);
    return o;
  }

  public void authorize(Map<String, Object> u, Map<String, Object> o) {
    String role = str(u, "role");
    boolean allowed =
        role.equals("ADMIN")
            || role.equals("CUSTOMER") && u.get("id").equals(o.get("customer_id"))
            || Set.of("MANAGER", "STAFF").contains(role)
                && Objects.equals(u.get("restaurant_id"), o.get("restaurant_id"));
    if (!allowed) throw new ApiException(404, "NOT_FOUND", "Pesanan tidak ditemukan.");
    if (Set.of("MANAGER", "STAFF").contains(role)
        && (!Set.of("PAID", "REFUNDED", "PARTIALLY_REFUNDED").contains(str(o, "payment_status"))
            || Set.of("PENDING_PAYMENT", "PAYMENT_EXPIRED").contains(str(o, "status"))))
      throw new ApiException(404, "NOT_FOUND", "Pesanan belum diteruskan ke restoran.");
  }

  private void notify(String uid, String oid, String status, String title, String message) {
    jobs.enqueue(
        "NOTIFICATION",
        Map.of(
            "user_id",
            uid,
            "order_id",
            oid,
            "title",
            title,
            "message",
            message,
            "event_key",
            oid + ":" + status),
        uid + ":" + oid + ":" + status);
  }

  private void change(Map<String, Object> o, String status, String actor, String note) {
    String old = str(o, "status"), oid = str(o, "id");
    db.exec("UPDATE orders SET status=?,updated_at=now() WHERE id=?", status, oid);
    db.exec(
        "INSERT INTO order_history(id,order_id,from_status,to_status,actor_id,note)"
            + " VALUES(?,?,?,?,?,?)",
        id(),
        oid,
        old,
        status,
        actor,
        note);
    db.audit(
        actor,
        "ORDER_STATUS",
        "order",
        oid,
        Map.of("status", old),
        Map.of("status", status, "note", note));
    notify(
        str(o, "customer_id"),
        oid,
        status,
        "Status pesanan diperbarui",
        status + (note.isBlank() ? "" : " · " + note));
  }

  private void releasePromo(String oid) {
    var usage = db.optional("SELECT * FROM promotion_usage WHERE order_id=?", oid);
    if (usage != null) {
      db.exec(
          "UPDATE promotions SET used=greatest(0,used-1) WHERE id=?", usage.get("promotion_id"));
      db.exec("DELETE FROM promotion_usage WHERE order_id=?", oid);
    }
  }

  private void refund(Map<String, Object> o, String reason) {
    var p = db.one("SELECT * FROM payments WHERE order_id=?", o.get("id"));
    if (!str(p, "status").equals("PAID")) return;
    if (db.count("SELECT count(*) FROM refunds WHERE payment_id=?", p.get("id")) > 0) return;
    String fid = id();
    db.exec(
        "INSERT INTO refunds(id,payment_id,amount,reason) VALUES(?,?,?,?)",
        fid,
        p.get("id"),
        p.get("amount"),
        reason);
    jobs.enqueue("REFUND", Map.of("refund_id", fid), "refund:" + fid);
  }

  @Transactional
  public Object cancel(Map<String, Object> u, String oid, String reason) {
    var o =
        db.one("SELECT * FROM orders WHERE id=? AND customer_id=? FOR UPDATE", oid, u.get("id"));
    ApiException.check(
        Set.of("PENDING_PAYMENT", "PENDING_RESTAURANT").contains(str(o, "status")),
        "Pesanan sudah diproses dan tidak dapat dibatalkan.");
    ApiException.check(
        Instant.now()
            .isBefore(
                Instant.parse(str(o, "created_at"))
                    .plusSeconds(num(settings(), "cancellation_minutes") * 60)),
        "Batas waktu pembatalan sudah lewat.");
    ApiException.check(
        reason.length() >= 3 && reason.length() <= 300, "Alasan pembatalan wajib diisi.");
    change(o, "CANCELLED", str(u, "id"), reason);
    refund(o, reason);
    releasePromo(oid);
    return detail(oid);
  }

  @Transactional
  public Object transition(Map<String, Object> u, String oid, String target, String reason) {
    var o = db.one("SELECT * FROM orders WHERE id=? FOR UPDATE", oid);
    authorize(u, o);
    Map<String, List<String>> flow =
        Map.of(
            "PENDING_RESTAURANT",
            List.of("CONFIRMED", "REJECTED"),
            "CONFIRMED",
            List.of("PREPARING"),
            "PREPARING",
            List.of("READY_FOR_PICKUP"),
            "READY_FOR_PICKUP",
            List.of("ON_DELIVERY"),
            "ON_DELIVERY",
            List.of("COMPLETED"));
    ApiException.check(
        flow.getOrDefault(str(o, "status"), List.of()).contains(target),
        "Transisi status tidak diizinkan.");
    ApiException.check(str(o, "payment_status").equals("PAID"), "Pembayaran belum berhasil.");
    if (target.equals("COMPLETED") && str(u, "role").equals("STAFF"))
      throw new ApiException(
          403,
          "FORBIDDEN",
          "Penyelesaian pengiriman hanya dapat dilakukan manajer atau administrator.");
    if (target.equals("REJECTED")) {
      ApiException.check(
          reason.strip().length() >= 3 && reason.length() <= 300, "Alasan penolakan wajib diisi.");
      refund(o, reason);
      releasePromo(oid);
    }
    change(o, target, str(u, "id"), reason);
    return detail(oid);
  }

  public String signature(String body) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
      return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  @Transactional
  public Object webhook(String raw, String sig) {
    ApiException.check(raw.length() < 10000, "Payload terlalu besar.");
    if (sig == null
        || !MessageDigest.isEqual(
            signature(raw).getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8)))
      throw new ApiException(401, "INVALID_SIGNATURE", "Signature pembayaran tidak valid.");
    Map<String, Object> b;
    try {
      b = obj(db.parse(raw));
    } catch (Exception e) {
      throw ApiException.bad("Payload tidak valid.");
    }
    String event = text(b, "event_id", 5, 200),
        reference = text(b, "reference", 5, 200),
        status = text(b, "status", 3, 30);
    ApiException.check(
        Set.of("PAID", "FAILED", "EXPIRED").contains(status), "Status gateway tidak valid.");
    var p = db.one("SELECT * FROM payments WHERE provider_reference=?", reference);
    var lockedOrder = db.one("SELECT id FROM orders WHERE id=? FOR UPDATE", p.get("order_id"));
    p = db.one("SELECT * FROM payments WHERE id=? FOR UPDATE", p.get("id"));
    ApiException.check(num(b, "amount") == num(p, "amount"), "Nominal pembayaran tidak cocok.");
    var duplicate = db.optional("SELECT * FROM payment_events WHERE event_id=?", event);
    if (duplicate != null) {
      ApiException.check(
          duplicate.get("payment_id").equals(p.get("id"))
              && str(duplicate, "status").equals(status),
          "Event ID sudah dipakai dengan payload berbeda.");
      return Map.of("ok", true, "duplicate", true);
    }
    var o = db.one("SELECT * FROM orders WHERE id=? FOR UPDATE", p.get("order_id"));
    String prev = str(p, "status");
    if (!prev.equals("PENDING") && !prev.equals(status))
      throw new ApiException(409, "PAYMENT_FINAL", "Pembayaran sudah memiliki status final.");
    db.exec(
        "INSERT INTO payment_events(id,payment_id,event_id,status,payload)"
            + " VALUES(?,?,?,?,?::jsonb)",
        id(),
        p.get("id"),
        event,
        status,
        raw);
    if (prev.equals(status)) return Map.of("ok", true, "duplicate", true);
    db.exec(
        "UPDATE payments SET status=?,paid_at=CASE WHEN ?='PAID' THEN now() ELSE paid_at END WHERE"
            + " id=?",
        status,
        status,
        p.get("id"));
    db.exec("UPDATE orders SET payment_status=?,updated_at=now() WHERE id=?", status, o.get("id"));
    db.audit(
        null,
        "PAYMENT_WEBHOOK",
        "payment",
        str(p, "id"),
        Map.of("status", prev),
        Map.of("status", status, "event", event));
    if (status.equals("PAID")) {
      if (str(o, "status").equals("PENDING_PAYMENT")
          && Instant.now().isBefore(Instant.parse(str(o, "expires_at")))) {
        db.exec(
            "UPDATE orders SET restaurant_deadline=now()+(?*interval '1 minute') WHERE id=?",
            num(settings(), "restaurant_minutes"),
            o.get("id"));
        change(o, "PENDING_RESTAURANT", null, "Pembayaran terverifikasi");
        for (var staff :
            db.list(
                "SELECT id FROM users WHERE restaurant_id=? AND status='ACTIVE'",
                o.get("restaurant_id")))
          notify(
              str(staff, "id"),
              str(o, "id"),
              "NEW_ORDER",
              "Pesanan baru",
              str(o, "order_number") + " telah dibayar.");
      } else {
        if (str(o, "status").equals("PENDING_PAYMENT"))
          change(o, "PAYMENT_EXPIRED", null, "Pembayaran diterima setelah batas waktu");
        refund(o, "Pembayaran terlambat atau pesanan sudah dibatalkan");
        releasePromo(str(o, "id"));
      }
    } else if (str(o, "status").equals("PENDING_PAYMENT")) {
      change(
          o,
          "PAYMENT_EXPIRED",
          null,
          status.equals("FAILED") ? "Pembayaran gagal" : "Pembayaran kedaluwarsa");
      releasePromo(str(o, "id"));
    }
    return Map.of("ok", true, "duplicate", false);
  }

  @Transactional
  public void expire() {
    for (var o :
        db.list(
            "SELECT * FROM orders WHERE (status='PENDING_PAYMENT' AND expires_at<now()) OR"
                + " (status='PENDING_RESTAURANT' AND restaurant_deadline<now()) ORDER BY created_at"
                + " LIMIT 50 FOR UPDATE SKIP LOCKED")) {
      if (str(o, "status").equals("PENDING_PAYMENT")) {
        db.exec(
            "UPDATE payments SET status='EXPIRED' WHERE order_id=? AND status='PENDING'",
            o.get("id"));
        db.exec("UPDATE orders SET payment_status='EXPIRED' WHERE id=?", o.get("id"));
        change(o, "PAYMENT_EXPIRED", null, "Batas waktu pembayaran habis");
      } else {
        change(o, "REJECTED", null, "Restoran tidak merespons sampai batas waktu");
        refund(o, "Konfirmasi restoran kedaluwarsa");
      }
      releasePromo(str(o, "id"));
    }
  }

  @Transactional
  public Object adminRefund(Map<String, Object> u, String oid, String reason, long amount) {
    var o = db.one("SELECT * FROM orders WHERE id=? FOR UPDATE", oid);
    ApiException.check(
        str(o, "payment_status").equals("PAID")
            || str(o, "payment_status").equals("PARTIALLY_REFUNDED"),
        "Pembayaran tidak dapat direfund.");
    ApiException.check(
        Set.of("COMPLETED", "CANCELLED", "REJECTED", "PAYMENT_EXPIRED").contains(str(o, "status")),
        "Refund administratif hanya untuk pesanan terminal.");
    var p = db.one("SELECT * FROM payments WHERE order_id=?", oid);
    long reserved =
        db.count(
            "SELECT coalesce(sum(amount),0) FROM refunds WHERE payment_id=? AND status IN"
                + " ('PENDING','SUCCEEDED')",
            p.get("id"));
    ApiException.check(
        amount > 0 && amount <= num(p, "amount") - reserved,
        "Nominal refund melebihi sisa pembayaran.");
    String fid = id();
    db.exec(
        "INSERT INTO refunds(id,payment_id,amount,reason) VALUES(?,?,?,?)",
        fid,
        p.get("id"),
        amount,
        reason);
    jobs.enqueue("REFUND", Map.of("refund_id", fid), "refund:" + fid);
    db.audit(
        str(u, "id"),
        "REFUND_REQUEST",
        "refund",
        fid,
        null,
        Map.of("amount", amount, "reason", reason));
    return detail(oid);
  }
}
