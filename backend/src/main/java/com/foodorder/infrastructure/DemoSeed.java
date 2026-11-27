package com.foodorder.infrastructure;

import static com.foodorder.common.Db.*;

import com.foodorder.auth.AuthService;
import com.foodorder.common.*;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class DemoSeed implements ApplicationRunner {
  private final Db db;
  private final AuthService auth;
  private final boolean enabled;
  private final String password;

  public DemoSeed(
      Db d,
      AuthService a,
      @Value("${app.seed}") boolean enabled,
      @Value("${app.demo-password}") String password) {
    db = d;
    auth = a;
    this.enabled = enabled;
    this.password = password;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    if (!enabled) return;
    db.jdbc.execute("SELECT pg_advisory_xact_lock(724701)");
    if (db.count("SELECT count(*) FROM users") > 0) return;
    ApiException.check(password.length() >= 8, "DEMO_PASSWORD minimal 8 karakter.");
    String hash = auth.passwords.encode(password);
    String[][] categories = {
      {"Nusantara", "🍲"},
      {"Korea", "🍜"},
      {"Jepang", "🍣"},
      {"Western", "🍔"},
      {"Italia", "🍕"},
      {"Sehat", "🥗"},
      {"Kopi & Roti", "☕"},
      {"Dessert", "🍰"}
    };
    for (int i = 0; i < categories.length; i++)
      db.exec(
          "INSERT INTO food_categories VALUES(?,?,?,?,true)",
          "fc" + i,
          categories[i][0],
          categories[i][1],
          i);
    String[][] restaurants = {
      {"Nasi & Cerita", "Masakan rumahan, selalu bikin pulang.", "Nusantara", "nasi", "1"},
      {"Seoul Kitchen", "Comfort food Korea dengan cita rasa autentik.", "Korea", "korean", "2"},
      {"Greens & Grains", "Makanan segar untuk hari yang lebih baik.", "Sehat", "salad", "2"},
      {"Burger District", "Smash burger juicy, dibuat saat kamu pesan.", "Western", "burger", "2"},
      {"Mamma Mia Trattoria", "Sepotong Italia di tengah Jakarta.", "Italia", "pizza", "3"},
      {"Kopi, Roti, Kita", "Seduh perlahan. Nikmati setiap cerita.", "Kopi & Roti", "coffee", "1"},
      {"Sushi Senja", "Bahan segar, sentuhan Jepang yang sederhana.", "Jepang", "sushi", "3"},
      {"Sate Pak Haji", "Bumbu warisan keluarga sejak 1988.", "Nusantara", "satay", "2"},
      {
        "Sweet Little Things",
        "Ada alasan manis untuk merayakan hari ini.",
        "Dessert",
        "dessert",
        "2"
      },
      {"Ayam Bakar Madu", "Dibakar perlahan dengan madu pilihan.", "Nusantara", "chicken", "1"},
      {"Udon House", "Semangkuk hangat, sejuta rasa.", "Jepang", "noodle", "2"},
      {"Bumi Bowl", "Dari bahan lokal untuk energi maksimal.", "Sehat", "bowl", "2"},
      {"Dapur Pagi", "Sarapan hangat untuk tetangga.", "Nusantara", "nasi", "1"},
      {"Pasta & Co.", "Pasta segar racikan chef setiap hari.", "Italia", "pasta", "2"}
    };
    String[][][] menus = {
      {
        {
          "Nasi Ayam Sambal Matah",
          "Ayam panggang, nasi hangat, sambal matah dan telur.",
          "32000",
          "nasi"
        },
        {
          "Nasi Goreng Kampung",
          "Nasi goreng dengan telur, ayam suwir dan kerupuk.",
          "28000",
          "nasi"
        },
        {"Rendang Sapi Minang", "Daging sapi empuk dengan bumbu rempah pilihan.", "42000", "beef"},
        {"Soto Ayam Kuning", "Kuah gurih kunyit dengan ayam dan soun.", "26000", "noodle"},
        {"Gado-Gado Jakarta", "Sayuran segar, tahu dan saus kacang.", "24000", "salad"}
      },
      {
        {"Bibimbap Bowl", "Nasi dengan sayuran, telur dan saus gochujang.", "48000", "bowl"},
        {"Korean Fried Chicken", "Ayam renyah dalam saus manis pedas Korea.", "45000", "korean"},
        {"Beef Bulgogi", "Daging sapi marinasi dengan nasi dan kimchi.", "58000", "beef"},
        {"Tteokbokki", "Rice cake kenyal dengan saus pedas gurih.", "32000", "korean"},
        {"Kimchi Fried Rice", "Nasi goreng kimchi dengan telur mata sapi.", "38000", "nasi"}
      },
      {
        {
          "Harvest Chicken Bowl",
          "Ayam panggang, quinoa, alpukat dan sayur segar.",
          "45000",
          "salad"
        },
        {"Green Goddess Salad", "Sayuran hijau, edamame dan dressing herbal.", "38000", "salad"},
        {"Salmon Poke Bowl", "Salmon, nasi, edamame dan saus sesame.", "62000", "bowl"},
        {"Avocado Toast", "Roti sourdough, alpukat dan telur poached.", "42000", "toast"},
        {"Mushroom Grain Bowl", "Beras merah, jamur panggang dan hummus.", "40000", "bowl"}
      },
      {
        {"Classic Smash Burger", "Beef patty, cheddar, acar dan saus spesial.", "45000", "burger"},
        {"Double Cheese Burger", "Dua patty juicy dengan double cheddar.", "62000", "burger"},
        {"Crispy Chicken Burger", "Ayam crispy, selada dan mayo pedas.", "38000", "burger"},
        {"Truffle Fries", "Kentang renyah dengan truffle dan parmesan.", "28000", "fries"},
        {"Beef Hot Dog", "Sosis sapi panggang dengan saus mustard.", "35000", "burger"}
      },
      {
        {"Margherita Pizza", "Tomat San Marzano, mozzarella dan basil.", "78000", "pizza"},
        {"Spaghetti Carbonara", "Pasta creamy dengan smoked beef.", "62000", "pasta"},
        {"Pepperoni Pizza", "Pizza dengan pepperoni sapi pilihan.", "88000", "pizza"},
        {"Mushroom Risotto", "Arborio dengan jamur dan parmesan.", "68000", "pasta"},
        {"Lasagna Classica", "Lapisan pasta, ragu sapi dan bechamel.", "72000", "pasta"}
      }
    };
    for (int i = 0; i < restaurants.length; i++) {
      String rid = "r" + (i + 1);
      var r = restaurants[i];
      String status = i == 12 ? "PENDING" : i == 13 ? "SUSPENDED" : "ACTIVE";
      db.exec(
          "INSERT INTO"
              + " restaurants(id,name,description,category,address,area,image,rating,review_count,price_level,eta,is_open,status,latitude,longitude,radius_km)"
              + " VALUES(?,?,?,?,?,'Jakarta Selatan',?,?,?,?,?,?,?,?,?,?)",
          rid,
          r[0],
          r[1],
          r[2],
          "Jl. Kemang Raya No. " + (i * 3 + 12) + ", Jakarta Selatan",
          "/images/" + r[3] + ".jpg",
          4.5 + (i % 5) * 0.1,
          120 + i * 47,
          Integer.parseInt(r[4]),
          18 + i * 2,
          i != 10,
          status,
          -6.24 + (i % 3) * 0.008,
          106.81 + (i % 4) * 0.007,
          15);
      for (int c = 0; c < 3; c++)
        db.exec(
            "INSERT INTO menu_categories VALUES(?,?,?,?,true)",
            rid + "c" + c,
            rid,
            new String[] {"Menu favorit", "Paket & pendamping", "Minuman"}[c],
            c);
      int set =
          switch (r[2]) {
            case "Korea" -> 1;
            case "Sehat" -> 2;
            case "Western" -> 3;
            case "Italia" -> 4;
            default -> 0;
          };
      for (int m = 0; m < 10; m++) {
        String name, description, image;
        long price;
        int cat = m >= 8 ? 2 : m >= 5 ? 1 : 0;
        if (m < 5) {
          var x = menus[set][m];
          name = x[0];
          description = x[1];
          price = Long.parseLong(x[2]);
          image = x[3];
          if (r[2].equals("Kopi & Roti")) {
            name =
                new String[] {
                      "Iced Kopi Susu Gula Aren",
                      "Butter Croissant",
                      "Cappuccino",
                      "Pain au Chocolat",
                      "Sourdough Toast"
                    }
                    [m];
            price = 22000 + m * 3000;
            image = m % 2 == 0 ? "coffee" : "toast";
            description =
                new String[] {
                      "Espresso, susu segar dan gula aren lokal.",
                      "Croissant berlapis dengan mentega premium.",
                      "Espresso dengan susu hangat dan foam lembut.",
                      "Pastry renyah berisi cokelat pekat.",
                      "Roti sourdough panggang dengan butter dan selai."
                    }
                    [m];
          }
          if (r[2].equals("Dessert")) {
            name =
                new String[] {
                      "Strawberry Cheesecake",
                      "Chocolate Fudge Cake",
                      "Tiramisu",
                      "Matcha Cream Cake",
                      "Classic Brownie"
                    }
                    [m];
            image = "dessert";
            price = 32000 + m * 4000;
            description =
                new String[] {
                      "Cheesecake lembut dengan stroberi segar.",
                      "Kue cokelat lembap dengan ganache pekat.",
                      "Lapisan mascarpone, ladyfinger dan kopi.",
                      "Sponge matcha dengan krim ringan.",
                      "Brownie cokelat dengan permukaan renyah."
                    }
                    [m];
          }
          if (r[2].equals("Jepang")) {
            name =
                new String[] {
                      "Salmon Maki Roll",
                      "Chicken Teriyaki Don",
                      "Beef Yakiniku",
                      "Udon Tempura",
                      "Spicy Tuna Roll"
                    }
                    [m];
            image = m % 2 == 0 ? "sushi" : "noodle";
            price = 42000 + m * 4000;
            description =
                new String[] {
                      "Gulungan nori, nasi sushi dan salmon segar.",
                      "Ayam teriyaki dengan nasi dan sayuran.",
                      "Daging sapi panggang dengan saus yakiniku.",
                      "Udon kuah hangat dengan tempura renyah.",
                      "Gulungan tuna dengan mayo pedas."
                    }
                    [m];
          }
        } else if (m < 8) {
          name = new String[] {"Paket Berdua", "Paket Komplit", "Kentang & Saus"}[m - 5];
          description = "Pilihan lengkap favorit, disiapkan segar untukmu.";
          price = 35000 + (m - 5) * 12000;
          image = m == 7 ? "fries" : r[3];
        } else {
          name = m == 8 ? "Es Teh Lemon" : "Iced Lychee Tea";
          description = "Teh segar dengan buah dan es batu.";
          price = m == 8 ? 12000 : 18000;
          image = "drink";
        }
        var variants =
            m < 5
                ? List.of(
                    Map.of("id", "regular", "name", "Reguler", "price", 0, "active", true),
                    Map.of("id", "large", "name", "Porsi besar", "price", 10000, "active", true))
                : List.of();
        List<Map<String, Object>> addons =
            m < 8
                ? List.of(
                    Map.of("id", "egg", "name", "Telur", "price", 6000, "active", true),
                    Map.of("id", "cheese", "name", "Keju", "price", 7000, "active", true),
                    Map.of("id", "rice", "name", "Nasi ekstra", "price", 5000, "active", true))
                : List.of();
        if (m < 8 && r[2].equals("Kopi & Roti"))
          addons =
              List.of(
                  Map.of("id", "espresso", "name", "Extra espresso", "price", 6000, "active", true),
                  Map.of("id", "oat", "name", "Susu oat", "price", 7000, "active", true));
        if (m < 8 && r[2].equals("Dessert"))
          addons =
              List.of(
                  Map.of(
                      "id", "vanilla", "name", "Es krim vanilla", "price", 10000, "active", true),
                  Map.of("id", "berry", "name", "Saus berry", "price", 7000, "active", true));
        db.exec(
            "INSERT INTO"
                + " menu_items(id,restaurant_id,category_id,name,description,price,image,available,popular,variants,addons)"
                + " VALUES(?,?,?,?,?,?,?,?,?,?::jsonb,?::jsonb)",
            rid + "m" + m,
            rid,
            rid + "c" + cat,
            name,
            description,
            price,
            "/images/" + image + ".jpg",
            m != 7,
            m < 2,
            db.json(variants),
            db.json(addons));
      }
    }
    addUser(
        "customer",
        "Dimas Pratama",
        "customer@foodorder.test",
        "081234567890",
        hash,
        "CUSTOMER",
        null);
    addUser("admin", "Nadia Admin", "admin@foodorder.test", "081234567891", hash, "ADMIN", null);
    addUser(
        "manager",
        "Raka Prasetyo",
        "manager@foodorder.test",
        "081234567892",
        hash,
        "MANAGER",
        "r1");
    addUser("staff", "Sari Putri", "staff@foodorder.test", "081234567893", hash, "STAFF", "r1");
    addUser(
        "manager2", "Jiho Park", "manager2@foodorder.test", "081234567894", hash, "MANAGER", "r2");
    String[] names = {
      "Alya", "Bima", "Citra", "Dewi", "Eko", "Farah", "Gilang", "Hana", "Indra", "Jihan", "Kevin",
      "Laras", "Maya", "Nanda", "Oscar", "Putri", "Rafi", "Sinta", "Tara", "Umar", "Vina", "Wahyu",
      "Yasmin", "Zaki", "Anisa", "Bagas", "Clara", "Danu", "Elisa", "Fajar"
    };
    for (int i = 0; i < 30; i++)
      addUser(
          "customer" + i,
          names[i] + " Wijaya",
          names[i].toLowerCase() + "@example.test",
          "08200000" + String.format("%04d", i),
          hash,
          "CUSTOMER",
          null);
    for (int i = 0; i < 31; i++) {
      String uid = i == 0 ? "customer" : "customer" + (i - 1);
      db.exec(
          "INSERT INTO addresses VALUES(?,?,?,?,?,?,?,?,?,?,true)",
          uid + "home",
          uid,
          "Rumah",
          i == 0 ? "Dimas Pratama" : names[i - 1] + " Wijaya",
          "081234567890",
          "Jl. Kemang Selatan VIII No. 14, Bangka, Mampang Prapatan",
          "Pagar putih, titip di resepsionis jika tidak ada.",
          "Jakarta Selatan",
          -6.257,
          106.811);
    }
    db.exec(
        "INSERT INTO addresses VALUES('customerwork','customer','Kantor','Dimas"
            + " Pratama','081234567890','Jl. Jenderal Sudirman Kav. 52, Jakarta Selatan','Lobby"
            + " utama, lantai dasar.','Jakarta Selatan',-6.225,106.808,false)");
    for (int i = 0; i < 5; i++)
      db.exec(
          "INSERT INTO"
              + " promotions(id,code,type,value,max_discount,minimum,quota,per_user_limit,restaurant_id,starts_at,ends_at)"
              + " VALUES(?,?,?,?,?,?,?,?,?,now()-interval '7 days',now()+interval '90 days')",
          "promo" + i,
          new String[] {"MAKANHEMAT", "COBAFOOD", "SEHAT20", "KOPIDULU", "BERDUA"}[i],
          i == 1 ? "FIXED" : "PERCENT",
          i == 1 ? 15000 : 20 + i * 5,
          25000 + i * 5000,
          30000 + i * 10000,
          500 + i * 100,
          5,
          i == 2 ? "r3" : i == 3 ? "r6" : null);
    String[] active = {
      "PENDING_RESTAURANT", "CONFIRMED", "PREPARING", "READY_FOR_PICKUP", "ON_DELIVERY"
    };
    for (int i = 0; i < 168; i++) {
      String rid = "r" + (i % 12 + 1),
          uid = i % 4 == 0 ? "customer" : "customer" + (i % 30),
          oid = "seed-order-" + i,
          status =
              i >= 158
                  ? active[i % 5]
                  : i % 17 == 0 ? "REJECTED" : i % 13 == 0 ? "CANCELLED" : "COMPLETED";
      boolean refunded = Set.of("REJECTED", "CANCELLED").contains(status);
      var item = db.one("SELECT * FROM menu_items WHERE id=?", rid + "m" + (i % 5));
      long subtotal = num(item, "price") * (i % 3 + 1),
          discount = i % 3 == 0 ? 5000 : 0,
          total = subtotal - discount + 2500 + 11000;
      var snapshot =
          new LinkedHashMap<>(
              Map.of(
                  "menu_item_id",
                  item.get("id"),
                  "name",
                  item.get("name"),
                  "image",
                  item.get("image"),
                  "base_price",
                  item.get("price"),
                  "unit_price",
                  item.get("price"),
                  "quantity",
                  i % 3 + 1,
                  "variant",
                  "regular",
                  "addons",
                  List.of(),
                  "option_labels",
                  List.of("Reguler"),
                  "note",
                  i % 2 == 0 ? "Tidak terlalu pedas" : ""));
      snapshot.put("line_total", subtotal);
      Instant time =
          i >= 158
              ? Instant.now().minusSeconds((168 - i) * 30)
              : Instant.now().minusSeconds((i % 28) * 86400L + (i % 12) * 3600L);
      var totals =
          Map.of(
              "subtotal",
              subtotal,
              "discount",
              discount,
              "service",
              2500,
              "delivery",
              11000,
              "tax",
              0,
              "total",
              total,
              "distance_km",
              2.0);
      var address = db.one("SELECT * FROM addresses WHERE user_id=? LIMIT 1", uid);
      db.exec(
          "INSERT INTO"
              + " orders(id,order_number,customer_id,restaurant_id,status,payment_status,items,address_snapshot,totals,total,idempotency_key,created_at,updated_at,expires_at,restaurant_deadline)"
              + " VALUES(?,?,?,?,?,?,?::jsonb,?::jsonb,?::jsonb,?,?,?::timestamptz,?::timestamptz,now()+interval"
              + " '15 minutes',now()+interval '10 minutes')",
          oid,
          "FO-DEMO-" + String.format("%04d", i + 1),
          uid,
          rid,
          status,
          refunded ? "REFUNDED" : "PAID",
          db.json(List.of(snapshot)),
          db.json(address),
          db.json(totals),
          total,
          "seed-" + i,
          time.toString(),
          time.plusSeconds(60).toString());
      db.exec(
          "INSERT INTO"
              + " payments(id,order_id,provider_reference,amount,status,method,paid_at,created_at)"
              + " VALUES(?,?,?,?,?,?,?::timestamptz,?::timestamptz)",
          "seed-pay-" + i,
          oid,
          "SBX-DEMO-" + i,
          total,
          refunded ? "REFUNDED" : "PAID",
          i % 2 == 0 ? "QRIS" : "VIRTUAL_ACCOUNT",
          time.toString(),
          time.toString());
      List<String> history = new ArrayList<>(List.of("PENDING_PAYMENT", "PENDING_RESTAURANT"));
      if (!refunded) {
        for (String s :
            List.of("CONFIRMED", "PREPARING", "READY_FOR_PICKUP", "ON_DELIVERY", "COMPLETED")) {
          if (status.equals(history.getLast())) break;
          history.add(s);
        }
      } else history.add(status);
      String prev = null;
      int n = 0;
      for (String s : history) {
        db.exec(
            "INSERT INTO order_history(id,order_id,from_status,to_status,actor_id,note,created_at)"
                + " VALUES(?,?,?,?,?,?,?::timestamptz)",
            id(),
            oid,
            prev,
            s,
            s.equals("PENDING_PAYMENT") ? uid : null,
            "Data contoh operasional",
            time.plusSeconds(n * 5L).toString());
        prev = s;
        n++;
      }
      if (refunded)
        db.exec(
            "INSERT INTO refunds(id,payment_id,amount,reason,status,provider_reference,created_at)"
                + " VALUES(?,?,?,'Pembatalan data contoh','SUCCEEDED',?,?::timestamptz)",
            id(),
            "seed-pay-" + i,
            total,
            "SBX-RF-DEMO-" + i,
            time.toString());
      if (status.equals("COMPLETED") && i < 60)
        db.exec(
            "INSERT INTO reviews(id,order_id,restaurant_id,user_id,rating,comment,created_at)"
                + " VALUES(?,?,?,?,?,?,?::timestamptz)",
            id(),
            oid,
            rid,
            uid,
            i % 5 == 0 ? 4 : 5,
            new String[] {
                  "Enak, porsinya pas dan sampai masih hangat!",
                  "Selalu jadi andalan untuk makan siang.",
                  "Pengemasan rapi dan rasa konsisten.",
                  "Bakal pesan lagi. Terima kasih!"
                }
                [i % 4],
            time.toString());
      if (uid.equals("customer") && i < 30)
        db.exec(
            "INSERT INTO notifications(id,user_id,event_key,title,message,order_id,created_at)"
                + " VALUES(?,'customer',?,'Pesanan selesai',?,?,?::timestamptz)",
            id(),
            oid + ":COMPLETED",
            "Terima kasih sudah memesan. Bagaimana makanannya?",
            oid,
            time.toString());
    }
    db.audit(
        "admin",
        "DEMO_SEEDED",
        "platform",
        "foodorder",
        null,
        Map.of("restaurants", 14, "menu_items", 140, "orders", 168, "customers", 31));
  }

  private void addUser(
      String id, String name, String email, String phone, String hash, String role, String rid) {
    db.exec(
        "INSERT INTO users(id,name,email,phone,password_hash,role,restaurant_id,verified)"
            + " VALUES(?,?,?,?,?,?,?,true)",
        id,
        name,
        email,
        phone,
        hash,
        role,
        rid);
  }
}
