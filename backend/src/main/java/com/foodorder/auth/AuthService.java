package com.foodorder.auth;

import static com.foodorder.common.Db.*;

import com.foodorder.common.*;
import jakarta.servlet.http.*;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {
  public final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(10);
  private final Db db;
  private final boolean secure;

  public AuthService(Db db, @Value("${app.secure-cookie}") boolean secure) {
    this.db = db;
    this.secure = secure;
  }

  public String token(HttpServletRequest req) {
    if (req.getCookies() != null)
      for (Cookie c : req.getCookies())
        if (c.getName().equals("foodorder_session")) return c.getValue();
    return "";
  }

  public Map<String, Object> optional(HttpServletRequest req) {
    String t = token(req);
    if (t.isBlank()) return null;
    return db.optional(
        "SELECT u.id,u.name,u.email,u.phone,u.role,u.restaurant_id,u.status,u.verified FROM"
            + " sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND"
            + " s.expires_at>now() AND u.status='ACTIVE'",
        hash(t));
  }

  public Map<String, Object> require(HttpServletRequest req, String... roles) {
    var u = optional(req);
    if (u == null)
      throw new ApiException(401, "UNAUTHENTICATED", "Silakan masuk untuk melanjutkan.");
    if (roles.length > 0 && !Arrays.asList(roles).contains(str(u, "role")))
      throw new ApiException(403, "FORBIDDEN", "Anda tidak memiliki izin untuk tindakan ini.");
    return u;
  }

  public void session(String uid, HttpServletResponse res) {
    String t = id() + id();
    db.exec("INSERT INTO sessions VALUES(?,?,now()+interval '7 days')", hash(t), uid);
    cookie(res, t, Duration.ofDays(7));
  }

  public void logout(HttpServletRequest req, HttpServletResponse res) {
    db.exec("DELETE FROM sessions WHERE token_hash=?", hash(token(req)));
    cookie(res, "", Duration.ZERO);
  }

  private void cookie(HttpServletResponse res, String value, Duration ttl) {
    res.addHeader(
        "Set-Cookie",
        ResponseCookie.from("foodorder_session", value)
            .httpOnly(true)
            .secure(secure)
            .sameSite("Lax")
            .path("/")
            .maxAge(ttl)
            .build()
            .toString());
  }

  public static String email(Map<String, Object> b) {
    String s = text(b, "email", 5, 200).toLowerCase(Locale.ROOT);
    ApiException.check(s.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"), "Email tidak valid.");
    return s;
  }

  public static String phone(Map<String, Object> b) {
    String s = text(b, "phone", 9, 20);
    ApiException.check(s.matches("\\+?[0-9 -]{9,20}"), "Nomor telepon tidak valid.");
    return s;
  }

  public String password(Map<String, Object> b) {
    String s = text(b, "password", 8, 72);
    ApiException.check(
        s.getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 72,
        "Kata sandi terlalu panjang.");
    return passwords.encode(s);
  }
}
