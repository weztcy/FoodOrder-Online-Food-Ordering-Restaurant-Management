"""Verify the populated local database, API and browser routes without editing business records."""

import csv
import io
import json
import math
import re
import traceback
from urllib.parse import urlencode

from playwright.sync_api import TimeoutError as BrowserTimeout, expect, sync_playwright

from seed_operations import CHECKS, MARKER, ROOT, psql


BASE = "http://localhost:4280"
DEMO_CART_ACCOUNT = "nadira.larasati@kotakpos.test"


def api(context, path):
    response = context.request.get(BASE + "/api" + path)
    assert response.ok, (path, response.status, response.text()[:300])
    return response.json()


def open_page(page, path, anchor):
    response = page.goto(BASE + path, wait_until="domcontentloaded")
    assert response and response.ok, (path, response.status if response else None)
    expect(page.get_by_role("heading", name=anchor, exact=False).first).to_be_visible()


def login(page, email, password, target):
    open_page(page, "/login", "Senang kamu kembali")
    page.get_by_label("Email atau nomor telepon").fill(email)
    page.locator("input[type=password]").fill(password)
    page.get_by_role("button", name="Masuk ke FoodOrder").click()
    page.wait_for_url(BASE + target)
    assert api(page.context, "/me")["email"] == email


def assert_paginated(context, endpoint, minimum):
    separator = "&" if "?" in endpoint else "?"
    first = api(context, endpoint + separator + "page=1")
    second = api(context, endpoint + separator + "page=2")
    assert first["total"] >= minimum and second["items"], endpoint
    assert not ({row["id"] for row in first["items"]} & {row["id"] for row in second["items"]}), endpoint
    return first, second


def reconcile_report(context, endpoint, restaurant_id=None):
    dates = psql("SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date - 7) || '|' || "
                "(now() AT TIME ZONE 'Asia/Jakarta')::date;").split("|")
    params = urlencode(dict(zip(("from", "to"), dates)))
    data = api(context, endpoint + "?" + params)
    restaurant_filter = ("AND o.restaurant_id = 'r1' "
                         "AND o.payment_status IN ('PAID','REFUNDED','PARTIALLY_REFUNDED')"
                         if restaurant_id == "r1" else "")
    expected = json.loads(psql(f"""
        WITH selected AS (
          SELECT o.* FROM orders o
          WHERE (o.created_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN DATE '{dates[0]}' AND DATE '{dates[1]}'
          {restaurant_filter}
        ), paid AS (
          SELECT * FROM selected WHERE payment_status IN ('PAID','REFUNDED','PARTIALLY_REFUNDED')
        ), sums AS (
          SELECT coalesce(sum(total), 0) AS value,
                 coalesce(sum((totals->>'discount')::bigint), 0) AS discounts,
                 coalesce(sum((totals->>'subtotal')::bigint), 0) AS gross FROM paid
        )
        SELECT json_build_object(
          'orders', (SELECT count(*) FROM selected),
          'completed', (SELECT count(*) FROM selected WHERE status = 'COMPLETED'),
          'gross', sums.gross, 'discounts', sums.discounts, 'transaction_value', sums.value,
          'refunds', (SELECT coalesce(sum(r.amount), 0) FROM refunds r
                      JOIN payments p ON p.id = r.payment_id WHERE r.status = 'SUCCEEDED'
                      AND p.order_id IN (SELECT id FROM paid))
        ) FROM sums;
    """))
    expected["net"] = expected["transaction_value"] - expected["refunds"]
    assert all(data["summary"][key] == value for key, value in expected.items()), (endpoint, expected, data["summary"])
    assert expected["orders"] > 20 and len(data["daily"]) >= 3
    assert sum(x["orders"] for x in data["daily"]) == expected["orders"]
    assert sum(x["revenue"] for x in data["daily"]) == expected["transaction_value"]
    return params, data


def public_checks(page):
    open_page(page, "/", "Restoran yang kamu bakal suka")
    expect(page.locator(".restaurant-grid .restaurant-card").first).to_be_visible()
    expect(page.locator(".promo-card").first).to_be_visible()
    assert_paginated(page.context, "/restaurants?size=9", 30)
    expect(page.get_by_role("button", name="Halaman berikutnya")).to_be_visible()
    page.get_by_role("button", name="Halaman berikutnya").click()
    page.wait_for_url(re.compile(r"page=2"))
    expect(page.locator(".restaurant-grid .restaurant-card").first).to_be_visible()
    page.get_by_role("button", name="Tionghoa", exact=False).click()
    page.wait_for_url(re.compile(r"category=Tionghoa"))
    expect(page.locator(".restaurant-grid .restaurant-card").first).to_be_visible()
    page.get_by_role("button", name="Filter", exact=True).click()
    page.get_by_label("Rating minimum").select_option("4")
    expect(page.get_by_text("Dapur Lada Sichuan", exact=True)).to_be_visible()
    page.get_by_role("button", name="Hapus filter").click()
    page.get_by_placeholder("Cari restoran atau makanan favorit…").fill("Dapur Lada Sichuan")
    expect(page.locator(".restaurant-grid h3")).to_have_text(["Dapur Lada Sichuan"])

    catalog = api(page.context, "/restaurants?size=30")
    branches = catalog["items"] + api(page.context, "/restaurants?size=30&page=2")["items"]
    assert len(branches) == catalog["total"] and len({r["id"] for r in branches}) == catalog["total"]
    assets = set()
    fresh_branches = 0
    for restaurant in branches:
        rid = restaurant["id"]
        assets.add(restaurant["image"])
        menu = api(page.context, f"/restaurants/{rid}/menu")
        assert menu["items"] and menu["categories"]
        assets.update(item["image"] for item in menu["items"])
        if rid.startswith("ops26-"):
            fresh_branches += 1
            reviews = api(page.context, f"/restaurants/{rid}/reviews")
            assert reviews and restaurant["review_count"] >= len(reviews)
    assert fresh_branches == 24
    for asset in assets:
        response = page.context.request.get(BASE + asset)
        assert response.ok and response.headers["content-type"].startswith("image/"), asset

    open_page(page, "/restaurants/ops26-restaurant-1", "Rantang Kemang")
    page.get_by_placeholder("Cari menu…").fill("Ayam Bakar Bumbu Rujak")
    expect(page.locator(".menu-grid h3")).to_have_text(["Ayam Bakar Bumbu Rujak"])
    page.locator(".menu-card").first.click()
    expect(page.get_by_role("dialog", name="Pilihan enakmu")).to_be_visible()
    expect(page.get_by_text("Porsi reguler", exact=True)).to_be_visible()
    page.get_by_role("button", name="Tutup dialog").click()
    page.get_by_role("button", name="Ulasan pelanggan").click()
    expect(page.locator(".review-card").first).to_be_visible()
    page.get_by_role("button", name="Tentang restoran").click()
    expect(page.get_by_role("heading", name="Kenalan dengan Rantang Kemang")).to_be_visible()
    for route, title in [
        ("/register", "Mulai cerita enakmu"), ("/forgot-password", "Lupa kata sandi?"),
        ("/reset-password", "Buat kata sandi baru"), ("/halaman-yang-tidak-ada", "Halaman tidak ditemukan"),
    ]:
        open_page(page, route, title)
    print(f"PASS Public discovery, assets ({len(assets)}), catalog ({len(branches)}), public tabs and auth forms", flush=True)


def customer_checks(page, password):
    login(page, DEMO_CART_ACCOUNT, password, "/")
    open_page(page, "/cart", "Ringkasan pesanan")
    cart = api(page.context, "/cart")
    assert cart["subtotal"] == sum(item["line_total"] for item in cart["items"]) > 0
    assert all(item["valid"] for item in cart["items"])
    open_page(page, "/checkout", "Sedikit lagi, siap disantap")
    expect(page.get_by_label("Kode promo")).to_be_visible()
    expect(page.get_by_role("radio", name=re.compile("Rumah Utama Nadira Larasati"))).to_be_checked()
    addresses = api(page.context, "/addresses")
    default_address = next(address for address in addresses if address["is_default"])
    quote = page.context.request.post(BASE + "/api/checkout/preview",
                                      data={"address_id": default_address["id"], "promo_code": ""})
    assert quote.ok and quote.json()["totals"]["subtotal"] == cart["subtotal"]
    page.get_by_label("Kode promo").fill("LANGGANANNADIRA")
    page.get_by_role("button", name="Pakai", exact=True).click()
    expect(page.get_by_role("button", name="Hapus promo")).to_be_visible()
    promo_quote = page.context.request.post(
        BASE + "/api/checkout/preview",
        data={"address_id": default_address["id"], "promo_code": "LANGGANANNADIRA"})
    assert promo_quote.ok, promo_quote.text()
    discount = 12000
    assert promo_quote.json()["totals"]["total"] == quote.json()["totals"]["total"] - discount
    open_page(page, "/orders", "Pesanan saya")
    expect(page.locator(".order-card").first).to_be_visible()
    page.get_by_role("button", name="Riwayat", exact=True).click()
    expect(page.locator(".order-card").first).to_be_visible()
    assert_paginated(page.context, "/orders?scope=history", 100)
    page.get_by_role("button", name="Halaman berikutnya").click()
    expect(page.locator(".order-card").first).to_be_visible()
    page.locator(".order-card").first.click()
    expect(page.get_by_role("heading", name="Riwayat aktivitas")).to_be_visible()
    expect(page.get_by_role("heading", name="Rincian pembayaran")).to_be_visible()
    details = api(page.context, page.url.removeprefix(BASE))
    assert details["history"] and details["items"] and details["payment"]["amount"] == details["total"]
    open_page(page, "/profile", "Profil & alamat")
    expect(page.get_by_role("heading", name="Tempat favoritmu")).to_be_visible()
    assert len(addresses) == 3 and sum(x["is_default"] for x in addresses) == 1
    page.get_by_role("button", name="Ubah alamat Rumah").first.click()
    expect(page.get_by_role("dialog", name="Ubah alamat")).to_be_visible()
    page.get_by_role("button", name="Tutup dialog").click()
    open_page(page, "/notifications", "Notifikasimu")
    assert any(x["order_id"] for x in api(page.context, "/notifications"))
    expect(page.get_by_role("link", name="Lihat pesanan").first).to_be_visible()
    print("PASS Customer cart, quote math, address editor, history pagination, order timeline and notifications", flush=True)


def manager_checks(page, password):
    login(page, "manager@foodorder.test", password, "/restaurant")
    open_page(page, "/restaurant", "Hari yang enak dimulai di sini")
    expect(page.locator(".sales-chart svg.recharts-surface").first).to_be_visible()
    open_page(page, "/restaurant/orders", "Pesanan masuk")
    expect(page.locator("tbody tr").first).to_be_visible()
    assert_paginated(page.context, "/restaurant/orders", 40)
    completed = api(page.context, "/restaurant/orders?status=COMPLETED")
    assert completed["total"] > 30 and all(o["status"] == "COMPLETED" for o in completed["items"])
    page.get_by_label("Filter status pesanan").select_option("COMPLETED")
    expect(page.locator("tbody tr").first).to_be_visible()
    open_page(page, "/restaurant/menu", "Menu dari dapurmu")
    page.get_by_placeholder("Cari nama menu…").fill("Nasi Ayam Serundeng")
    expect(page.get_by_role("heading", name="Nasi Ayam Serundeng")).to_be_visible()
    page.get_by_role("button", name="Ubah Nasi Ayam Serundeng").click()
    expect(page.get_by_role("dialog", name="Ubah menu")).to_be_visible()
    expect(page.get_by_text("Pilihan porsi / varian", exact=True)).to_be_visible()
    page.get_by_role("button", name="Tutup dialog").click()
    open_page(page, "/restaurant/categories", "Kategori menumu")
    assert len(api(page.context, "/restaurant/categories")) >= 8
    open_page(page, "/restaurant/profile", "Cerita dari dapur")
    expect(page.get_by_role("heading", name="Nasi & Cerita")).to_be_visible()
    open_page(page, "/restaurant/staff", "Tim restoran")
    assert len(api(page.context, "/restaurant/staff")) >= 5
    expect(page.locator("tbody tr").first).to_be_visible()
    open_page(page, "/restaurant/reports", "Cerita di balik angka")
    expect(page.locator(".sales-chart svg.recharts-surface").first).to_be_visible()
    params, data = reconcile_report(page.context, "/restaurant/reports/sales", "r1")
    expect(page.get_by_role("link", name="Ekspor CSV")).to_be_visible()
    response = page.context.request.get(BASE + "/api/restaurant/reports/sales/export?" + params)
    exported = list(csv.reader(io.StringIO(response.text())))
    assert response.ok and len(exported) == len(data["daily"]) + 1
    for row, day in zip(exported[1:], data["daily"]):
        assert row == [day["day"], str(day["orders"]), str(day["revenue"])]
    print("PASS Manager dashboard and chart, orders, menus, categories, restaurant profile, team and CSV reconciliation", flush=True)


def admin_checks(page, password):
    login(page, "admin@foodorder.test", password, "/admin")
    open_page(page, "/admin", "Setiap pesanan, terpantau")
    expect(page.locator(".sales-chart svg.recharts-surface").first).to_be_visible()
    reconcile_report(page.context, "/admin/dashboard")
    open_page(page, "/admin/restaurants", "Restoran di FoodOrder")
    page.get_by_placeholder("Cari restoran atau kategori…").fill("Lemon Basil")
    page.get_by_label("Status restoran", exact=True).select_option("REJECTED")
    expect(page.locator("tbody tr")).to_have_count(1)
    expect(page.get_by_text("Lemon Basil Cilandak", exact=True)).to_be_visible()
    open_page(page, "/admin/users", "Pengguna platform")
    first, second = assert_paginated(page.context, "/admin/users", 750)
    paged_users = first["items"] + second["items"]
    for number in range(3, math.ceil(first["total"] / len(first["items"])) + 1):
        paged_users.extend(api(page.context, f"/admin/users?page={number}")["items"])
    assert len(paged_users) == len({user["id"] for user in paged_users}) == first["total"]
    page.get_by_placeholder("Cari nama atau email pengguna…").fill("Nadira Larasati")
    expect(page.get_by_text("Nadira Larasati", exact=True)).to_be_visible()
    open_page(page, "/admin/categories", "Kategori makanan")
    expect(page.get_by_role("cell", name=re.compile("Timur Tengah"))).to_be_visible()
    open_page(page, "/admin/promotions", "Promosi & diskon")
    assert len(api(page.context, "/admin/promotions")) >= 34
    customers = api(page.context, "/admin/promotions/customers")
    assert len(customers) >= 520 and {c["id"] for c in customers}.issubset(
        {u["id"] for u in paged_users if u["role"] == "CUSTOMER"})
    assert "ops26-customer-1" not in {u["id"] for u in first["items"]}
    page.get_by_role("button", name="Ubah promo LANGGANANNADIRA").click()
    expect(page.get_by_role("dialog", name="Ubah promosi")).to_be_visible()
    expect(page.get_by_label("Cakupan pelanggan")).to_have_value("ops26-customer-1")
    page.get_by_role("button", name="Tutup dialog").click()
    open_page(page, "/admin/transactions", "Semua transaksi, satu pandangan")
    assert_paginated(page.context, "/admin/transactions", 4300)
    refunded = api(page.context, "/admin/transactions?status=REFUNDED&restaurant_id=r1")
    assert refunded["items"] and all(
        o["restaurant_id"] == "r1" and o["payment_status"] == "REFUNDED" for o in refunded["items"])
    page.get_by_label("Filter status pesanan").select_option("REFUNDED")
    expect(page.locator("tbody tr").first).to_be_visible()
    open_page(page, "/admin/audit", "Audit aktivitas")
    assert_paginated(page.context, "/admin/audit-logs?q=ORDER_STATUS", 20000)
    expect(page.locator("tbody tr").first).to_be_visible()
    open_page(page, "/admin/jobs", "Worker & kesehatan sistem")
    expect(page.locator("tbody tr").first).to_be_visible()
    jobs = api(page.context, "/admin/jobs")
    assert len(jobs["items"]) == 100 and sum(x["count"] for x in jobs["metrics"]) >= 17000
    health = api(page.context, "/admin/health")
    assert health["database"] == health["redis"] == "UP"
    open_page(page, "/admin/settings", "Pengaturan operasional")
    settings = api(page.context, "/admin/settings")
    expect(page.locator("input[type=number]").first).to_have_value(str(settings["service_fee"]))
    print("PASS Admin dashboard, search and filters, accounts, categories, promos, transaction pagination, audit, worker and settings", flush=True)


def staff_checks(page, password):
    login(page, "staff@foodorder.test", password, "/restaurant")
    open_page(page, "/restaurant", "Hari yang enak dimulai di sini")
    expect(page.locator(".sales-chart svg.recharts-surface").first).to_be_visible()
    open_page(page, "/restaurant/orders", "Pesanan masuk")
    expect(page.locator("tbody tr").first).to_be_visible()
    open_page(page, "/restaurant/menu", "Menu dari dapurmu")
    assert api(page.context, "/restaurant/menu-items")
    open_page(page, "/restaurant/staff", "Halaman ini punya akses khusus")
    print("PASS Staff dashboard, orders, menu and manager-only route guard", flush=True)


def main():
    env = dict(line.split("=", 1) for line in (ROOT / ".env").read_text().splitlines()
               if "=" in line and not line.startswith("#"))
    password = env["DEMO_PASSWORD"]
    assert psql(f"SELECT count(*) FROM audit_logs WHERE id = '{MARKER}';") == "1"
    psql(CHECKS)
    print("PASS PostgreSQL orders, history, items, payments, refunds, promotions, reviews and cart reconciliation", flush=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        issues = []
        failed = []
        for checks in (public_checks, customer_checks, manager_checks, admin_checks, staff_checks):
            context = browser.new_context(viewport={"width": 1440, "height": 1000})
            page = context.new_page()
            page.set_default_timeout(12000)
            page.on("pageerror", lambda error: issues.append(str(error)))
            page.on("response", lambda response: issues.append(f"{response.status} {response.url}")
                    if response.url.startswith(BASE) and response.status >= 500 else None)
            try:
                checks(page) if checks is public_checks else checks(page, password)
            except (AssertionError, BrowserTimeout) as error:
                failed.append(checks.__name__)
                print(f"FAIL {checks.__name__}: {str(error).split('Aria snapshot:')[0].rstrip()}", flush=True)
                location = traceback.extract_tb(error.__traceback__)[-1]
                print(f"  {location.filename}:{location.lineno} {location.line}", flush=True)
            finally:
                if checks is not public_checks:
                    context.request.post(BASE + "/api/auth/logout")
                context.close()
        mobile = browser.new_context(**playwright.devices["iPhone 13"])
        page = mobile.new_page()
        open_page(page, "/", "Restoran yang kamu bakal suka")
        expect(page.locator(".restaurant-grid .restaurant-card").first).to_be_visible()
        open_page(page, "/restaurants/ops26-restaurant-1", "Rantang Kemang")
        expect(page.locator(".menu-card").first).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        mobile.close()
        browser.close()
    assert not issues, issues
    assert not failed, failed
    print("PASS Mobile catalog flow and no server 5xx or uncaught browser errors on tested routes")


if __name__ == "__main__":
    main()
