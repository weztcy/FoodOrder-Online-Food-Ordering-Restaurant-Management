package com.foodorder.auth;

import static com.foodorder.common.Db.*;

import com.foodorder.common.*;
import jakarta.servlet.http.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AuthController {
  private final Db db;
  private final AuthService auth;
  private final boolean sandbox;

  public AuthController(Db db, AuthService auth, @Value("${app.sandbox}") boolean sandbox) {
    this.db = db;
    this.auth = auth;
    this.sandbox = sandbox;
  }

  @PostMapping("/auth/login")
  public Object login(@RequestBody Map<String, Object> b, HttpServletResponse res) {
    String login = text(b, "email", 3, 200).toLowerCase();
    String pw = text(b, "password", 1, 72);
    var u = db.optional("SELECT * FROM users WHERE email=? OR phone=?", login, login);
    if (u == null
        || !auth.passwords.matches(pw, str(u, "password_hash"))
        || !str(u, "status").equals("ACTIVE"))
      throw new ApiException(
          401, "INVALID_CREDENTIALS", "Email/telepon atau kata sandi tidak cocok.");
    auth.session(str(u, "id"), res);
    u.remove("password_hash");
    return u;
  }

  @PostMapping("/auth/register")
  @Transactional
  public Object register(@RequestBody Map<String, Object> b, HttpServletResponse res) {
    String uid = id();
    db.exec(
        "INSERT INTO users(id,name,email,phone,password_hash,role) VALUES(?,?,?,?,?,'CUSTOMER')",
        uid,
        text(b, "name", 2, 100),
        AuthService.email(b),
        AuthService.phone(b),
        auth.password(b));
    auth.session(uid, res);
    return db.one(
        "SELECT id,name,email,phone,role,restaurant_id,verified FROM users WHERE id=?", uid);
  }

  @PostMapping("/auth/logout")
  public Object logout(HttpServletRequest r, HttpServletResponse res) {
    auth.logout(r, res);
    return Map.of("ok", true);
  }

  @PostMapping("/auth/refresh")
  @Transactional
  public Object refresh(HttpServletRequest r, HttpServletResponse res) {
    var u = auth.require(r);
    auth.logout(r, res);
    auth.session(str(u, "id"), res);
    return u;
  }

  @GetMapping("/me")
  public Object me(HttpServletRequest r) {
    return auth.require(r);
  }

  @PatchMapping("/me")
  public Object profile(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    var u = auth.require(r);
    db.exec(
        "UPDATE users SET name=?,phone=? WHERE id=?",
        text(b, "name", 2, 100),
        AuthService.phone(b),
        u.get("id"));
    return auth.require(r);
  }

  @PostMapping("/auth/forgot-password")
  @Transactional
  public Object forgot(@RequestBody Map<String, Object> b) {
    var u = db.optional("SELECT id FROM users WHERE email=?", AuthService.email(b));
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("message", "Jika akun terdaftar, instruksi pemulihan akan disiapkan.");
    if (u != null) {
      String t = id() + id();
      db.exec(
          "UPDATE auth_tokens SET used_at=now() WHERE user_id=? AND kind='RESET' AND used_at IS"
              + " NULL",
          u.get("id"));
      db.exec(
          "INSERT INTO auth_tokens(id,user_id,token_hash,kind,expires_at)"
              + " VALUES(?,?,?,'RESET',now()+interval '15 minutes')",
          id(),
          u.get("id"),
          hash(t));
      if (sandbox) out.put("demo_token", t);
      else
        throw new ApiException(
            503, "PROVIDER_REQUIRED", "Provider email pemulihan belum dikonfigurasi.");
    }
    return out;
  }

  @PostMapping("/auth/reset-password")
  @Transactional
  public Object reset(@RequestBody Map<String, Object> b) {
    String t = text(b, "token", 10, 200);
    var v =
        db.optional(
            "SELECT * FROM auth_tokens WHERE token_hash=? AND kind='RESET' AND used_at IS NULL AND"
                + " expires_at>now() FOR UPDATE",
            hash(t));
    if (v == null) throw ApiException.bad("Token tidak valid atau kedaluwarsa.");
    db.exec("UPDATE users SET password_hash=? WHERE id=?", auth.password(b), v.get("user_id"));
    db.exec("UPDATE auth_tokens SET used_at=now() WHERE id=?", v.get("id"));
    db.exec("DELETE FROM sessions WHERE user_id=?", v.get("user_id"));
    return Map.of("ok", true);
  }

  @PostMapping("/auth/verification")
  public Object verifyToken(HttpServletRequest r) {
    var u = auth.require(r);
    if (!sandbox)
      throw new ApiException(503, "PROVIDER_REQUIRED", "Provider verifikasi belum dikonfigurasi.");
    String t = id();
    db.exec(
        "INSERT INTO auth_tokens(id,user_id,token_hash,kind,expires_at)"
            + " VALUES(?,?,?,'VERIFY',now()+interval '15 minutes')",
        id(),
        u.get("id"),
        hash(t));
    return Map.of("demo_token", t);
  }

  @PostMapping("/auth/verify")
  @Transactional
  public Object verify(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    var u = auth.require(r);
    var v =
        db.optional(
            "SELECT * FROM auth_tokens WHERE token_hash=? AND user_id=? AND kind='VERIFY' AND"
                + " used_at IS NULL AND expires_at>now() FOR UPDATE",
            hash(text(b, "token", 10, 200)),
            u.get("id"));
    ApiException.check(v != null, "Token verifikasi tidak valid.");
    db.exec("UPDATE users SET verified=true WHERE id=?", u.get("id"));
    db.exec("UPDATE auth_tokens SET used_at=now() WHERE id=?", v.get("id"));
    return Map.of("ok", true);
  }

  @GetMapping("/addresses")
  public Object addresses(HttpServletRequest r) {
    var u = auth.require(r, "CUSTOMER");
    return db.list(
        "SELECT * FROM addresses WHERE user_id=? ORDER BY is_default DESC,label", u.get("id"));
  }

  @PostMapping("/addresses")
  @Transactional
  public Object address(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    return saveAddress(r, id(), b, false);
  }

  @PatchMapping("/addresses/{id}")
  @Transactional
  public Object updateAddress(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    return saveAddress(r, id, b, true);
  }

  private Object saveAddress(
      HttpServletRequest r, String aid, Map<String, Object> b, boolean update) {
    var u = auth.require(r, "CUSTOMER");
    if (update) db.one("SELECT id FROM addresses WHERE id=? AND user_id=?", aid, u.get("id"));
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
    boolean def = Boolean.TRUE.equals(b.get("is_default"));
    db.one("SELECT id FROM users WHERE id=? FOR UPDATE", u.get("id"));
    if (def) db.exec("UPDATE addresses SET is_default=false WHERE user_id=?", u.get("id"));
    db.exec(
        "INSERT INTO"
            + " addresses(id,user_id,label,recipient,phone,address,notes,area,latitude,longitude,is_default)"
            + " VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET"
            + " label=excluded.label,recipient=excluded.recipient,phone=excluded.phone,address=excluded.address,notes=excluded.notes,area=excluded.area,latitude=excluded.latitude,longitude=excluded.longitude,is_default=excluded.is_default",
        aid,
        u.get("id"),
        text(b, "label", 2, 50),
        text(b, "recipient", 2, 100),
        AuthService.phone(b),
        text(b, "address", 8, 500),
        text(b, "notes", 0, 300),
        text(b, "area", 2, 100),
        lat,
        lon,
        def);
    return db.one("SELECT * FROM addresses WHERE id=?", aid);
  }

  @DeleteMapping("/addresses/{id}")
  public Object deleteAddress(HttpServletRequest r, @PathVariable String id) {
    var u = auth.require(r, "CUSTOMER");
    db.exec("DELETE FROM addresses WHERE id=? AND user_id=?", id, u.get("id"));
    return Map.of("ok", true);
  }

  @GetMapping("/notifications")
  public Object notifications(HttpServletRequest r) {
    var u = auth.require(r);
    return db.list(
        "SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100",
        u.get("id"));
  }

  @PatchMapping("/notifications/{id}/read")
  public Object read(HttpServletRequest r, @PathVariable String id) {
    var u = auth.require(r);
    if (id.equals("all"))
      db.exec(
          "UPDATE notifications SET read_at=now() WHERE user_id=? AND read_at IS NULL",
          u.get("id"));
    else
      db.exec("UPDATE notifications SET read_at=now() WHERE id=? AND user_id=?", id, u.get("id"));
    return Map.of("ok", true);
  }
}
