package com.foodorder.infrastructure;

import static com.foodorder.common.Db.*;

import com.foodorder.commerce.OrderService;
import com.foodorder.common.*;
import java.time.Duration;
import java.util.*;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
@ConditionalOnProperty(name = "app.worker", havingValue = "true")
public class Worker {
  private final Db db;
  private final StringRedisTemplate redis;
  private final TransactionTemplate tx;
  private final OrderService orders;

  public Worker(Db db, StringRedisTemplate redis, TransactionTemplate tx, OrderService orders) {
    this.db = db;
    this.redis = redis;
    this.tx = tx;
    this.orders = orders;
  }

  @Scheduled(fixedDelay = 2000, initialDelay = 3000)
  public void run() {
    try {
      var pending =
          db.list(
              "SELECT id FROM background_jobs WHERE status='PENDING' AND available_at<=now() ORDER"
                  + " BY available_at LIMIT 100");
      boolean available = true;
      try {
        for (var job : pending) {
          String id = str(job, "id");
          if (Boolean.TRUE.equals(
              redis
                  .opsForValue()
                  .setIfAbsent("foodorder:queued:" + id, "1", Duration.ofSeconds(30))))
            redis.opsForList().rightPush("foodorder:queue", id);
        }
      } catch (Exception e) {
        available = false;
      }
      if (available) {
        for (int i = 0; i < 100; i++) {
          String id = redis.opsForList().leftPop("foodorder:queue");
          if (id == null) break;
          process(id);
          redis.delete("foodorder:queued:" + id);
        }
      } else for (var job : pending) process(str(job, "id"));
    } catch (Exception e) {
      LoggerFactory.getLogger(Worker.class)
          .warn("worker_cycle_failed type={}", e.getClass().getSimpleName());
    }
  }

  public void process(String jobId) {
    try {
      tx.executeWithoutResult(
          s -> {
            var j =
                db.optional(
                    "SELECT * FROM background_jobs WHERE id=? AND status='PENDING' AND"
                        + " available_at<=now() FOR UPDATE SKIP LOCKED",
                    jobId);
            if (j == null) return;
            var p = obj(j.get("payload"));
            switch (str(j, "job_type")) {
              case "NOTIFICATION" ->
                  db.exec(
                      "INSERT INTO notifications(id,user_id,event_key,title,message,order_id)"
                          + " VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,event_key) DO NOTHING",
                      id(),
                      p.get("user_id"),
                      p.get("event_key"),
                      p.get("title"),
                      p.get("message"),
                      p.get("order_id"));
              case "REFUND" -> {
                var refund =
                    db.one("SELECT * FROM refunds WHERE id=? FOR UPDATE", p.get("refund_id"));
                if (!str(refund, "status").equals("SUCCEEDED")) {
                  var payment =
                      db.one(
                          "SELECT * FROM payments WHERE id=? FOR UPDATE", refund.get("payment_id"));
                  if (!orders.isSandbox())
                    throw new IllegalStateException("Refund provider unavailable");
                  db.exec(
                      "UPDATE refunds SET status='SUCCEEDED',provider_reference=? WHERE id=?",
                      "SBX-RF-" + refund.get("id"),
                      refund.get("id"));
                  long sum =
                      db.count(
                          "SELECT coalesce(sum(amount),0) FROM refunds WHERE payment_id=? AND"
                              + " status='SUCCEEDED'",
                          payment.get("id"));
                  String state = sum >= num(payment, "amount") ? "REFUNDED" : "PARTIALLY_REFUNDED";
                  db.exec("UPDATE payments SET status=? WHERE id=?", state, payment.get("id"));
                  db.exec(
                      "UPDATE orders SET payment_status=?,updated_at=now() WHERE id=?",
                      state,
                      payment.get("order_id"));
                  var order =
                      db.one("SELECT customer_id FROM orders WHERE id=?", payment.get("order_id"));
                  db.exec(
                      "INSERT INTO notifications(id,user_id,event_key,title,message,order_id)"
                          + " VALUES(?,?,?,'Refund berhasil',?,?) ON CONFLICT(user_id,event_key) DO"
                          + " NOTHING",
                      id(),
                      order.get("customer_id"),
                      "refund:" + refund.get("id"),
                      "Pengembalian dana Rp " + refund.get("amount") + " diproses melalui sandbox.",
                      payment.get("order_id"));
                  db.audit(
                      null,
                      "REFUND_SUCCEEDED",
                      "refund",
                      str(refund, "id"),
                      null,
                      Map.of("amount", refund.get("amount"), "payment_status", state));
                }
              }
              default -> throw new IllegalArgumentException("Unknown job type");
            }
            db.exec(
                "UPDATE background_jobs SET"
                    + " status='COMPLETED',attempts=attempts+1,last_error=null,completed_at=now()"
                    + " WHERE id=?",
                jobId);
          });
    } catch (Exception e) {
      tx.executeWithoutResult(
          s ->
              db.exec(
                  "UPDATE background_jobs SET attempts=attempts+1,status=CASE WHEN attempts+1>=5"
                      + " THEN 'DEAD' ELSE 'PENDING'"
                      + " END,last_error=?,available_at=now()+(power(2,least(attempts+1,8))*interval"
                      + " '1 second') WHERE id=? AND status='PENDING'",
                  e.getClass().getSimpleName(),
                  jobId));
      LoggerFactory.getLogger(Worker.class)
          .warn("job_failed id={} type={}", jobId, e.getClass().getSimpleName());
    }
  }

  @Scheduled(fixedDelay = 15000, initialDelay = 10000)
  public void expire() {
    try {
      orders.expire();
      db.exec("DELETE FROM sessions WHERE expires_at<now()");
      db.exec("DELETE FROM auth_tokens WHERE expires_at<now()-interval '1 day'");
    } catch (Exception e) {
      LoggerFactory.getLogger(Worker.class)
          .warn("expiry_failed type={}", e.getClass().getSimpleName());
    }
  }
}
