package com.foodorder.commerce;

import static com.foodorder.common.Db.*;

import com.foodorder.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/cart")
public class CartController {
  private final AuthService auth;
  private final CartService cart;

  public CartController(AuthService a, CartService c) {
    auth = a;
    cart = c;
  }

  private String uid(HttpServletRequest r) {
    return str(auth.require(r, "CUSTOMER"), "id");
  }

  @GetMapping
  public Object get(HttpServletRequest r) {
    return cart.get(uid(r));
  }

  @PostMapping("/items")
  public Object add(HttpServletRequest r, @RequestBody Map<String, Object> b) {
    return cart.add(uid(r), b);
  }

  @PatchMapping("/items/{id}")
  public Object update(
      HttpServletRequest r, @PathVariable String id, @RequestBody Map<String, Object> b) {
    return cart.update(uid(r), id, b);
  }

  @DeleteMapping("/items/{id}")
  public Object delete(HttpServletRequest r, @PathVariable String id) {
    return cart.delete(uid(r), id);
  }
}
