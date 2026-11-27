package com.foodorder.common;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class RequestGuard extends OncePerRequestFilter {
  private final String origin;
  private final Map<String, long[]> attempts = new ConcurrentHashMap<>();

  public RequestGuard(@Value("${app.public-url}") String origin) {
    this.origin = origin;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws ServletException, IOException {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Request-Id", UUID.randomUUID().toString());
    res.setHeader("Cache-Control", "no-store");
    boolean mutating = !Set.of("GET", "HEAD", "OPTIONS").contains(req.getMethod());
    String o = req.getHeader("Origin");
    if (mutating
        && !req.getRequestURI().startsWith("/api/payments/webhook/")
        && ((o != null && !o.equals(origin))
            || "cross-site".equals(req.getHeader("Sec-Fetch-Site")))) {
      deny(res, 403, "Permintaan lintas situs ditolak.");
      return;
    }
    if (req.getRequestURI().startsWith("/api/auth/") && mutating) {
      if (attempts.size() > 10000) attempts.clear();
      String key = req.getRemoteAddr();
      long now = System.currentTimeMillis();
      long[] b =
          attempts.compute(
              key,
              (k, v) ->
                  v == null || now - v[0] > 60000
                      ? new long[] {now, 1}
                      : new long[] {v[0], v[1] + 1});
      if (b[1] > 40) {
        deny(res, 429, "Terlalu banyak permintaan. Coba satu menit lagi.");
        return;
      }
    }
    long started = System.nanoTime();
    try {
      chain.doFilter(req, res);
    } finally {
      org.slf4j.LoggerFactory.getLogger(RequestGuard.class)
          .info(
              "http_request method={} path={} status={} duration_ms={}",
              req.getMethod(),
              req.getRequestURI(),
              res.getStatus(),
              (System.nanoTime() - started) / 1000000);
    }
  }

  private void deny(HttpServletResponse r, int status, String message) throws IOException {
    r.setStatus(status);
    r.setContentType("application/json");
    r.getWriter()
        .write("{\"error\":{\"code\":\"REQUEST_BLOCKED\",\"message\":\"" + message + "\"}}");
  }
}
