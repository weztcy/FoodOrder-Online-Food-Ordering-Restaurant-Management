package com.foodorder.infrastructure;

import static com.foodorder.common.Db.*;

import com.foodorder.common.Db;
import org.springframework.stereotype.Service;

@Service
public class Jobs {
  private final Db db;

  public Jobs(Db db) {
    this.db = db;
  }

  public void enqueue(String type, Object payload, String key) {
    db.exec(
        "INSERT INTO background_jobs(id,job_type,payload,dedupe_key) VALUES(?,?,?::jsonb,?) ON"
            + " CONFLICT(dedupe_key) DO NOTHING",
        id(),
        type,
        db.json(payload),
        key);
  }
}
