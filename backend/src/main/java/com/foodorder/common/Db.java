package com.foodorder.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class Db {
  public final JdbcTemplate jdbc;
  public final ObjectMapper mapper;

  public Db(JdbcTemplate jdbc, ObjectMapper mapper) {
    this.jdbc = jdbc;
    this.mapper = mapper;
  }

  public List<Map<String, Object>> list(String sql, Object... args) {
    return jdbc.query(
        sql,
        (rs, n) -> {
          Map<String, Object> m = new LinkedHashMap<>();
          var meta = rs.getMetaData();
          for (int i = 1; i <= meta.getColumnCount(); i++) {
            Object v = rs.getObject(i);
            String type = meta.getColumnTypeName(i);
            if (v != null && (type.equals("jsonb") || type.equals("json"))) v = parse(v.toString());
            if (v instanceof java.sql.Timestamp t) v = t.toInstant().toString();
            m.put(meta.getColumnLabel(i), v);
          }
          return m;
        },
        args);
  }

  public Map<String, Object> one(String sql, Object... args) {
    var rows = list(sql, args);
    if (rows.isEmpty()) throw new ApiException(404, "NOT_FOUND", "Data tidak ditemukan.");
    return rows.getFirst();
  }

  public Map<String, Object> optional(String sql, Object... args) {
    var rows = list(sql, args);
    return rows.isEmpty() ? null : rows.getFirst();
  }

  public int exec(String sql, Object... args) {
    return jdbc.update(sql, args);
  }

  public long count(String sql, Object... args) {
    return jdbc.queryForObject(sql, Long.class, args);
  }

  public String json(Object x) {
    try {
      return mapper.writeValueAsString(x);
    } catch (Exception e) {
      throw new IllegalArgumentException("Invalid JSON", e);
    }
  }

  public Object parse(String s) {
    try {
      return mapper.readValue(s, Object.class);
    } catch (Exception e) {
      throw new IllegalArgumentException("Invalid JSON", e);
    }
  }

  public static String id() {
    return UUID.randomUUID().toString();
  }

  public static String hash(String s) {
    try {
      return HexFormat.of()
          .formatHex(
              MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  public static String str(Map<String, Object> m, String k) {
    return Objects.toString(m.get(k), "");
  }

  public static String text(Map<String, Object> m, String k, int min, int max) {
    String s = str(m, k).strip();
    ApiException.check(
        s.length() >= min && s.length() <= max,
        "Field " + k + " harus " + min + "–" + max + " karakter.");
    return s;
  }

  public static long num(Map<String, Object> m, String k) {
    try {
      Object n = m.get(k);
      return new java.math.BigDecimal(n.toString()).longValueExact();
    } catch (Exception e) {
      throw ApiException.bad("Field " + k + " harus bilangan bulat.");
    }
  }

  public static long range(Map<String, Object> m, String k, long min, long max) {
    long n = num(m, k);
    ApiException.check(n >= min && n <= max, "Nilai " + k + " di luar batas.");
    return n;
  }

  public static boolean bool(Map<String, Object> m, String k) {
    ApiException.check(m.get(k) instanceof Boolean, "Field " + k + " harus boolean.");
    return Boolean.TRUE.equals(m.get(k));
  }

  @SuppressWarnings("unchecked")
  public static Map<String, Object> obj(Object x) {
    return (Map<String, Object>) x;
  }

  @SuppressWarnings("unchecked")
  public static List<Map<String, Object>> maps(Object x) {
    return x == null ? List.of() : (List<Map<String, Object>>) x;
  }

  @SuppressWarnings("unchecked")
  public static List<String> strings(Object x) {
    if (!(x instanceof List<?> a)
        || a.size() > 20
        || a.stream().anyMatch(v -> !(v instanceof String)))
      throw ApiException.bad("Pilihan add-on tidak valid.");
    return (List<String>) a;
  }

  public void audit(
      String actor, String action, String type, String entity, Object before, Object after) {
    exec(
        "INSERT INTO audit_logs(id,actor_id,action,entity_type,entity_id,before_data,after_data)"
            + " VALUES(?,?,?,?,?,?::jsonb,?::jsonb)",
        id(),
        actor,
        action,
        type,
        entity,
        json(before),
        json(after));
  }
}
