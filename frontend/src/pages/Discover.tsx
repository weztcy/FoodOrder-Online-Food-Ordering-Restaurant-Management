import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Star,
  Clock,
  SlidersHorizontal,
  MapPin,
  ChevronDown,
  Truck,
  Leaf,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { Data, money } from "../lib/api";
import { useData } from "../lib/useData";
import { useApp } from "../context/AppContext";
import { Empty, ErrorBox, Loading, Pager, SearchInput } from "../components/UI";
export function RestaurantCard({ restaurant: r }: { restaurant: Data }) {
  return (
    <Link
      to={"/restaurants/" + r.id}
      className={"restaurant-card " + (!r.is_open ? "closed" : "")}
    >
      <div className="restaurant-photo">
        <img src={r.image} alt={r.name} loading="lazy" />
        {r.is_open ? (
          <span className="photo-tag">
            <Truck size={13} /> Ongkir mulai 8rb
          </span>
        ) : (
          <span className="photo-tag">Sedang tutup</span>
        )}
        <span className="photo-arrow">
          <ArrowUpRight size={20} />
        </span>
      </div>
      <div className="restaurant-info">
        <div className="restaurant-name">
          <h3>{r.name}</h3>
          <span className="rating">
            <Star size={14} fill="currentColor" />
            {Number(r.rating).toFixed(1)}
          </span>
        </div>
        <p>
          {r.category}
          <span>•</span>
          {["", "Rp 15–35rb", "Rp 35–65rb", "Rp 65rb+"][r.price_level]}
        </p>
        <div className="restaurant-meta">
          <span>
            <Clock size={14} />
            {r.eta}–{r.eta + 10} menit
          </span>
          <span className="meta-separator" />
          <span>{r.area}</span>
        </div>
      </div>
    </Link>
  );
}
export function Discover() {
  const { user, toast } = useApp();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || "");
  const [filterOpen, setFilterOpen] = useState(false);
  const { data: cats } = useData("/categories");
  const { data: promos } = useData("/promotions");
  const { data: addresses } = useData(
    user?.role === "CUSTOMER" ? "/addresses" : null,
  );
  const [selected, setSelected] = useState("");
  const category = params.get("category") || "";
  const page = Number(params.get("page") || 1);
  const change = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    v ? next.set(k, v) : next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { replace: true });
  };
  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== (params.get("q") || "")) change("q", search);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);
  const query = new URLSearchParams(params);
  query.set("size", "9");
  if (selected) {
    const a = addresses?.find((a: Data) => a.id === selected);
    if (a) {
      query.set("latitude", a.latitude);
      query.set("longitude", a.longitude);
    }
  }
  const { data, loading, error, refresh } = useData(
    "/restaurants?" + query.toString(),
  );
  return (
    <div className="container-main discover">
      <div className="discovery-top">
        <span>
          <span className="live-dot" /> Rasa lokal, pilihan istimewa
        </span>
        <label className="location-selector">
          <MapPin size={15} />
          <select
            aria-label="Lokasi pengiriman"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Jakarta Selatan</option>
            {addresses?.map((a: Data) => (
              <option key={a.id} value={a.id}>
                {a.label} · {a.area}
              </option>
            ))}
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <span className="tiny-star">✳</span> SELALU ADA YANG ENAK
          </span>
          <h1>
            Dari dapur terbaik,
            <br />
            untuk <em>harimu.</em>
          </h1>
          <p>
            Mau makan apa hari ini? Temukan rasa favorit
            <br className="desktop-break" /> dari restoran pilihan di sekitarmu.
          </p>
          <a className="btn btn-primary hero-button" href="#restaurants">
            Temukan makananmu <ArrowUpRight size={19} />
          </a>
          <div className="hero-proof">
            <div className="proof-avatars">
              <span>👨🏽</span>
              <span>👩🏻</span>
              <span>👨🏻</span>
            </div>
            <div>
              <div className="stars">★★★★★</div>
              <span>Rasa yang bikin balik lagi.</span>
            </div>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-circle" />
          <img
            className="hero-food"
            src="/images/bowl.jpg"
            alt="Semangkuk makanan segar penuh warna"
          />
          <div className="hero-stamp">
            FRESHLY MADE
            <br />
            <span>✳</span>
            <br />
            HAPPILY DELIVERED
          </div>
          <div className="floating-food-label">
            <span className="food-label-icon">
              <Leaf size={21} />
            </span>
            <div>
              <strong>Fresh. Lokal. Lezat.</strong>
              <span>Dibuat saat kamu pesan.</span>
            </div>
          </div>
          <span className="hero-sparkle one">✳</span>
          <span className="hero-sparkle two">✧</span>
        </div>
      </section>
      <div className="benefit-line">
        <span>
          <UtensilsCrossed size={17} /> Restoran pilihan, rasa terjamin
        </span>
        <span>
          <Truck size={18} /> Diantar dengan sepenuh hati
        </span>
        <span>
          <Leaf size={18} /> Segar dari dapur lokal
        </span>
      </div>
      <section className="category-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">IKUTI SELERAMU</span>
            <h2>Lagi ingin apa?</h2>
          </div>
          <button
            className="text-button"
            onClick={() => {
              setParams({});
              setSearch("");
              setSelected("");
            }}
          >
            Lihat semua <ArrowRight size={17} />
          </button>
        </div>
        <div className="category-row">
          <button
            className={"category-pill " + (!category ? "active" : "")}
            onClick={() => change("category", "")}
          >
            <span>🍽️</span>Semua rasa
          </button>
          {cats?.map((c: Data) => (
            <button
              key={c.id}
              className={
                "category-pill " + (category === c.name ? "active" : "")
              }
              onClick={() => change("category", c.name)}
            >
              <span>{c.emoji}</span>
              {c.name}
            </button>
          ))}
        </div>
      </section>
      <section id="restaurants" className="restaurants-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">PILIHAN DI SEKITARMU</span>
            <h2>
              {category || "Restoran yang kamu bakal suka"}
              <span className="heading-dot">.</span>
            </h2>
            <p>{data?.total ?? "…"} restoran, banyak cerita enak.</p>
          </div>
          <span className="curated-label">
            <Sparkles size={15} /> Dikurasi untukmu
          </span>
        </div>
        <div className="discovery-toolbar">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari restoran atau makanan favorit…"
          />
          <button
            className={
              "btn btn-outline filter-button " + (filterOpen ? "selected" : "")
            }
            onClick={() => setFilterOpen(!filterOpen)}
          >
            <SlidersHorizontal size={17} /> Filter{" "}
            {(params.has("rating") || params.has("price")) && (
              <span className="live-dot" />
            )}
          </button>
          <label className="sort-control">
            <span>Urutkan:</span>
            <select
              aria-label="Urutan restoran"
              value={params.get("sort") || "relevance"}
              onChange={(e) => change("sort", e.target.value)}
            >
              <option value="relevance">Rekomendasi</option>
              <option value="rating">Rating tertinggi</option>
              <option value="price">Harga terjangkau</option>
            </select>
          </label>
        </div>
        {filterOpen && (
          <div className="filter-panel">
            <label>
              Rating minimum{" "}
              <select
                value={params.get("rating") || ""}
                onChange={(e) => change("rating", e.target.value)}
              >
                <option value="">Semua rating</option>
                <option value="4">4.0+</option>
                <option value="4.5">4.5+</option>
                <option value="5">5.0</option>
              </select>
            </label>
            <label>
              Kisaran harga{" "}
              <select
                value={params.get("price") || ""}
                onChange={(e) => change("price", e.target.value)}
              >
                <option value="">Semua harga</option>
                <option value="1">Rp 15–35rb</option>
                <option value="2">Rp 35–65rb</option>
                <option value="3">Rp 65rb+</option>
              </select>
            </label>
            <button
              className="text-button"
              onClick={() => {
                const n = new URLSearchParams(params);
                n.delete("rating");
                n.delete("price");
                setParams(n);
              }}
            >
              Hapus filter
            </button>
          </div>
        )}
        {error ? (
          <ErrorBox message={error} retry={() => void refresh()} />
        ) : loading ? (
          <Loading />
        ) : data?.items.length ? (
          <>
            <div className="restaurant-grid">
              {data.items.map((r: Data) => (
                <RestaurantCard key={r.id} restaurant={r} />
              ))}
            </div>
            <Pager
              page={page}
              total={data.total}
              size={9}
              setPage={(p) => change("page", String(p))}
            />
          </>
        ) : (
          <Empty
            title="Belum ketemu yang cocok"
            description="Coba kata kunci lain atau hapus filter pencarian."
          />
        )}
      </section>
      <section id="promos" className="promo-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">LEBIH ENAK, LEBIH HEMAT</span>
            <h2>Ada kabar baik buat dompetmu.</h2>
          </div>
          <span className="tiny-star large-star">✳</span>
        </div>
        <div className="promo-grid">
          {promos?.slice(0, 3).map((p: Data, i: number) => (
            <button
              className={"promo-card promo-" + i}
              key={p.code}
              onClick={() => {
                void navigator.clipboard?.writeText(p.code).catch(() => {});
                toast("Kode " + p.code + " siap digunakan saat checkout.");
              }}
            >
              <span className="promo-overline">
                {i === 0
                  ? "MAKAN ENAK, HARGA BERSAHABAT"
                  : i === 1
                    ? "JEDA KECIL YANG MENYENANGKAN"
                    : "BUAT HARI YANG LEBIH SEGAR"}
              </span>
              <h3>
                {p.type === "PERCENT"
                  ? "Diskon " + p.value + "%"
                  : "Potongan " + money(p.value)}
              </h3>
              <p>
                Hemat sampai {money(p.max_discount)}
                <br />
                Min. belanja {money(p.minimum)}
              </p>
              <div>
                <span className="promo-code">{p.code}</span>
                <span className="circle-arrow">
                  <ArrowUpRight size={19} />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
      <section className="closing-banner">
        <div>
          <span className="eyebrow">SEDIKIT LAPAR, BANYAK PILIHAN</span>
          <h2>Makanan enak memperbaiki hari.</h2>
          <p>Dan kami senang jadi bagian kecilnya.</p>
        </div>
        <span>
          Bon appétit! <span>↗</span>
        </span>
      </section>
    </div>
  );
}
