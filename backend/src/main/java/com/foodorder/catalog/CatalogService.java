package com.foodorder.catalog;

import static com.foodorder.common.Db.*;

import com.foodorder.common.*;
import java.time.Duration;
import java.util.*;
import java.util.function.Supplier;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
public class CatalogService {
  private final Db db;
  private final StringRedisTemplate redis;

  public CatalogService(Db db, StringRedisTemplate redis) {
    this.db = db;
    this.redis = redis;
  }

  public Object cached(String key, Supplier<Object> query) {
    try {
      String value = redis.opsForValue().get("foodorder:cache:" + key);
      if (value != null) return db.parse(value);
    } catch (Exception ignored) {
    }
    Object result = query.get();
    try {
      redis.opsForValue().set("foodorder:cache:" + key, db.json(result), Duration.ofSeconds(60));
    } catch (Exception ignored) {
    }
    return result;
  }

  public void invalidate() {
    if (org.springframework.transaction.support.TransactionSynchronizationManager
        .isSynchronizationActive()) {
      org.springframework.transaction.support.TransactionSynchronizationManager
          .registerSynchronization(
              new org.springframework.transaction.support.TransactionSynchronization() {
                @Override
                public void afterCommit() {
                  invalidateNow();
                }
              });
    } else invalidateNow();
  }

  private void invalidateNow() {
    try {
      Set<String> keys = redis.keys("foodorder:cache:*");
      if (keys != null && !keys.isEmpty()) redis.delete(keys);
    } catch (Exception ignored) {
    }
  }

  public Map<String, Object> restaurant(String id) {
    return db.one("SELECT * FROM restaurants WHERE id=? AND status='ACTIVE'", id);
  }

  public static double distance(Map<String, Object> a, Map<String, Object> b) {
    double lat1 = Double.parseDouble(a.get("latitude").toString()),
        lat2 = Double.parseDouble(b.get("latitude").toString());
    double lon1 = Double.parseDouble(a.get("longitude").toString()),
        lon2 = Double.parseDouble(b.get("longitude").toString());
    double x =
        Math.pow(Math.sin(Math.toRadians(lat2 - lat1) / 2), 2)
            + Math.cos(Math.toRadians(lat1))
                * Math.cos(Math.toRadians(lat2))
                * Math.pow(Math.sin(Math.toRadians(lon2 - lon1) / 2), 2);
    return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, x)));
  }

  public Object discover(Map<String, String> q) {
    String name = q.getOrDefault("q", "").toLowerCase(), cat = q.getOrDefault("category", "");
    int level = parse(q.get("price"), 0, 0, 3),
        page = parse(q.get("page"), 1, 1, 10000),
        size = parse(q.get("size"), 12, 1, 60);
    double rating;
    try {
      rating = Double.parseDouble(q.getOrDefault("rating", "0"));
    } catch (Exception e) {
      throw ApiException.bad("Rating tidak valid.");
    }
    ApiException.check(
        Double.isFinite(rating) && rating >= 0 && rating <= 5, "Rating tidak valid.");
    List<Map<String, Object>> rows =
        db.list(
            "SELECT r.* FROM restaurants r WHERE status='ACTIVE' AND EXISTS(SELECT 1 FROM"
                + " food_categories c WHERE c.name=r.category AND c.active=true) AND (lower(r.name)"
                + " LIKE ? OR lower(r.description) LIKE ?) AND (?='' OR category=?) AND rating>=?"
                + " AND (?=0 OR price_level=?) ORDER BY name,id",
            "%" + name + "%",
            "%" + name + "%",
            cat,
            cat,
            rating,
            level,
            level);
    String area = q.getOrDefault("area", "");
    if (!area.isBlank()) rows.removeIf(r -> !str(r, "area").equalsIgnoreCase(area));
    if (q.containsKey("latitude") && q.containsKey("longitude")) {
      try {
        var loc =
            Map.<String, Object>of(
                "latitude",
                Double.parseDouble(q.get("latitude")),
                "longitude",
                Double.parseDouble(q.get("longitude")));
        rows.removeIf(r -> distance(r, loc) > num(r, "radius_km"));
      } catch (Exception e) {
        throw ApiException.bad("Lokasi pencarian tidak valid.");
      }
    }
    String sort = q.getOrDefault("sort", "relevance");
    if (sort.equals("rating"))
      rows.sort(
          Comparator.comparingDouble(
                  (Map<String, Object> r) -> Double.parseDouble(r.get("rating").toString()))
              .reversed());
    else if (sort.equals("price")) rows.sort(Comparator.comparingLong(r -> num(r, "price_level")));
    else
      rows.sort(
          Comparator.comparing((Map<String, Object> r) -> Boolean.TRUE.equals(r.get("is_open")))
              .reversed()
              .thenComparing(
                  Comparator.comparingDouble(
                          (Map<String, Object> r) -> Double.parseDouble(r.get("rating").toString()))
                      .reversed()));
    int from = Math.min(rows.size(), (page - 1) * size);
    return Map.of(
        "items",
        rows.subList(from, Math.min(rows.size(), from + size)),
        "total",
        rows.size(),
        "page",
        page,
        "size",
        size);
  }

  public static int parse(String s, int def, int min, int max) {
    try {
      int n = s == null ? def : Integer.parseInt(s);
      ApiException.check(n >= min && n <= max, "Filter di luar batas.");
      return n;
    } catch (NumberFormatException e) {
      throw ApiException.bad("Filter tidak valid.");
    }
  }
}
