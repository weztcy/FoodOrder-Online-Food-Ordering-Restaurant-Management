package com.foodorder.common;

import java.util.Map;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestControllerAdvice
public class Errors {
  @ExceptionHandler(ApiException.class)
  public ResponseEntity<?> api(ApiException e) {
    return ResponseEntity.status(e.status)
        .body(Map.of("error", Map.of("code", e.code, "message", e.getMessage())));
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  public ResponseEntity<?> conflict(Exception e) {
    return ResponseEntity.status(409)
        .body(
            Map.of(
                "error",
                Map.of(
                    "code",
                    "DATA_CONFLICT",
                    "message",
                    "Data sudah digunakan atau masih terhubung. Periksa kembali input Anda.")));
  }

  @ExceptionHandler({
    org.springframework.http.converter.HttpMessageNotReadableException.class,
    org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class
  })
  public ResponseEntity<?> input(Exception e) {
    return ResponseEntity.badRequest()
        .body(
            Map.of(
                "error", Map.of("code", "INVALID_INPUT", "message", "Format input tidak valid.")));
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<?> other(Exception e) {
    LoggerFactory.getLogger(Errors.class)
        .error("request_failed type={}", e.getClass().getSimpleName());
    return ResponseEntity.status(500)
        .body(
            Map.of(
                "error",
                Map.of(
                    "code",
                    "INTERNAL_ERROR",
                    "message",
                    "Permintaan belum berhasil. Silakan coba kembali.")));
  }
}
