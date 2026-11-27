package com.foodorder.common;

public class ApiException extends RuntimeException {
  public final int status;
  public final String code;

  public ApiException(int status, String code, String message) {
    super(message);
    this.status = status;
    this.code = code;
  }

  public static ApiException bad(String message) {
    return new ApiException(400, "VALIDATION_ERROR", message);
  }

  public static void check(boolean condition, String message) {
    if (!condition) throw bad(message);
  }
}
