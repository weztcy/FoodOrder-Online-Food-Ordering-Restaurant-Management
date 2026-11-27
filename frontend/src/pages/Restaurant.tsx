import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  Star,
  Clock,
  MapPin,
  Plus,
  Minus,
  ArrowLeft,
  ShoppingBag,
} from "lucide-react";
import { Data, money, date } from "../lib/api";
import { useData } from "../lib/useData";
import { useApp } from "../context/AppContext";
import {
  Loading,
  ErrorBox,
  Empty,
  Modal,
  Field,
  SearchInput,
} from "../components/UI";
export function Restaurant() {
  const { id } = useParams();
  const { data: r, loading, error } = useData("/restaurants/" + id);
  const { data: menu, refresh } = useData("/restaurants/" + id + "/menu");
  const { data: reviews } = useData("/restaurants/" + id + "/reviews");
  const [category, setCategory] = useState(""),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<Data | null>(null),
    [tab, setTab] = useState("menu");
  const { cart } = useApp();
  if (error)
    return (
      <div className="container-main page-space">
        <ErrorBox message={error} />
      </div>
    );
  if (loading || !r || !menu) return <Loading />;
  const items = menu.items.filter(
    (i: Data) =>
      (!category || i.category_id === category) &&
      i.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="container-main page-space">
      <Link to="/" className="back-link">
        <ArrowLeft size={16} /> Semua restoran
      </Link>
      <div className="restaurant-cover">
        <img src={r.image} alt={r.name} />
        <span className="cover-caption">DARI DAPUR LOKAL, UNTUKMU.</span>
      </div>
      <div className="restaurant-detail-heading">
        <div>
          <span className="eyebrow">
            {r.category} · {r.area}
          </span>
          <h1>
            {r.name}
            <span className="heading-dot">.</span>
          </h1>
          <p>{r.description}</p>
          <div className="detail-meta">
            <span>
              <Star size={16} fill="currentColor" />
              {Number(r.rating).toFixed(1)} ({r.review_count}+ ulasan)
            </span>
            <span>
              <Clock size={16} />
              {r.eta}–{r.eta + 10} menit
            </span>
            <span>
              <MapPin size={16} />
              {r.address}
            </span>
          </div>
        </div>
        <div className="open-hours">
          <span
            className={
              "status " + (r.is_open ? "status-active" : "status-suspended")
            }
          >
            {r.is_open ? "Buka sekarang" : "Sedang tutup"}
          </span>
          <small>{r.opening_hours}</small>
        </div>
      </div>
      <div className="tab-line">
        <button
          className={tab === "menu" ? "active" : ""}
          onClick={() => setTab("menu")}
        >
          Menu pilihan
        </button>
        <button
          className={tab === "reviews" ? "active" : ""}
          onClick={() => setTab("reviews")}
        >
          Ulasan pelanggan
        </button>
        <button
          className={tab === "about" ? "active" : ""}
          onClick={() => setTab("about")}
        >
          Tentang restoran
        </button>
      </div>
      {tab === "menu" ? (
        <div className="menu-layout">
          <aside className="menu-categories">
            <h4>Jelajahi menu</h4>
            <button
              className={!category ? "active" : ""}
              onClick={() => setCategory("")}
            >
              Semua menu <span>{menu.total}</span>
            </button>
            {menu.categories.map((c: Data) => (
              <button
                key={c.id}
                className={category === c.id ? "active" : ""}
                onClick={() => setCategory(c.id)}
              >
                {c.name}
              </button>
            ))}
            <div className="menu-note">
              <span>✳</span>
              <p>
                Dibuat segar.
                <br />
                Dinikmati dengan senang.
              </p>
            </div>
          </aside>
          <div className="menu-main">
            <div className="section-heading">
              <h2>
                {category
                  ? menu.categories.find((c: Data) => c.id === category)?.name
                  : "Sedap di setiap pilihan"}
              </h2>
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="Cari menu…"
              />
            </div>
            <div className="menu-grid">
              {items.map((i: Data) => (
                <button
                  key={i.id}
                  className={"menu-card " + (!i.available ? "unavailable" : "")}
                  disabled={!i.available || !r.is_open}
                  onClick={() => setSelected(i)}
                >
                  <div className="menu-card-copy">
                    {i.popular && (
                      <span className="popular-label">✦ FAVORIT PELANGGAN</span>
                    )}
                    <h3>{i.name}</h3>
                    <p>{i.description}</p>
                    <strong>{money(i.price)}</strong>
                    {!i.available && <small>Sedang habis</small>}
                  </div>
                  <div className="menu-item-photo">
                    <img src={i.image} alt={i.name} loading="lazy" />
                    <span className="add-menu">
                      <Plus size={19} />
                    </span>
                  </div>
                </button>
              ))}
            </div>
            {!items.length && <Empty title="Menu tidak ditemukan" />}
          </div>
        </div>
      ) : tab === "reviews" ? (
        <div className="reviews-grid">
          {reviews?.length ? (
            reviews.map((v: Data) => (
              <article className="panel review-card" key={v.id}>
                <div>
                  <span className="avatar">{v.name[0]}</span>
                  <strong>{v.name}</strong>
                  <small>{date(v.created_at)}</small>
                </div>
                <span className="stars">
                  {"★".repeat(v.rating)}
                  {"☆".repeat(5 - v.rating)}
                </span>
                <p>{v.comment}</p>
              </article>
            ))
          ) : (
            <Empty
              title="Jadi yang pertama bercerita"
              description="Ulasan dapat ditulis setelah pesanan selesai."
            />
          )}
        </div>
      ) : (
        <div className="panel about-panel">
          <h2>Kenalan dengan {r.name}</h2>
          <p>{r.description}</p>
          <p>
            <strong>Alamat:</strong> {r.address}
          </p>
          <p>
            <strong>Jam operasional:</strong> {r.opening_hours}
          </p>
          <p>
            <strong>Radius pengiriman:</strong> {r.radius_km} km
          </p>
        </div>
      )}
      {cart.restaurant_id === id && cart.items.length > 0 && (
        <Link className="floating-cart" to="/cart">
          <ShoppingBag size={20} />
          <span>
            Lihat keranjang ·{" "}
            {cart.items.reduce((s: number, i: Data) => s + i.quantity, 0)} item
          </span>
          <strong>{money(cart.subtotal)}</strong>
        </Link>
      )}
      {selected && (
        <ProductModal
          item={selected}
          restaurant={r}
          onClose={() => setSelected(null)}
          refresh={refresh}
        />
      )}
    </div>
  );
}
function ProductModal({
  item: i,
  restaurant: r,
  onClose,
  refresh,
}: {
  item: Data;
  restaurant: Data;
  onClose: () => void;
  refresh: () => Promise<void>;
}) {
  const [variant, setVariant] = useState(""),
    [addons, setAddons] = useState<string[]>([]),
    [quantity, setQuantity] = useState(1),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const { addItem } = useApp();
  const unit =
    i.price +
    (i.variants.find((v: Data) => v.id === variant)?.price || 0) +
    i.addons
      .filter((a: Data) => addons.includes(a.id))
      .reduce((s: number, a: Data) => s + a.price, 0);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await addItem({
        menu_item_id: i.id,
        restaurant_id: r.id,
        restaurant_name: r.name,
        name: i.name,
        image: i.image,
        quantity,
        note,
        variant,
        addons,
        unit_price: unit,
        option_labels: [
          ...i.variants
            .filter((v: Data) => v.id === variant)
            .map((v: Data) => v.name),
          ...i.addons
            .filter((a: Data) => addons.includes(a.id))
            .map((a: Data) => a.name),
        ],
      });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      void refresh();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Pilihan enakmu" onClose={onClose}>
      <img className="product-modal-image" src={i.image} alt={i.name} />
      <h2 className="product-title">{i.name}</h2>
      <p className="muted">{i.description}</p>
      <strong className="product-price">{money(i.price)}</strong>
      <form onSubmit={submit}>
        {i.variants.length > 0 && (
          <fieldset className="option-fieldset">
            <legend>
              Pilih porsi <span>Wajib pilih 1</span>
            </legend>
            {i.variants
              .filter((v: Data) => v.active !== false)
              .map((v: Data) => (
                <label key={v.id} className="option-row">
                  <input
                    type="radio"
                    name="variant"
                    required
                    value={v.id}
                    checked={variant === v.id}
                    onChange={() => setVariant(v.id)}
                  />
                  <span>{v.name}</span>
                  <small>{v.price ? "+" + money(v.price) : "Termasuk"}</small>
                </label>
              ))}
          </fieldset>
        )}
        {i.addons.length > 0 && (
          <fieldset className="option-fieldset">
            <legend>
              Bikin lebih spesial <span>Opsional</span>
            </legend>
            {i.addons
              .filter((a: Data) => a.active !== false)
              .map((a: Data) => (
                <label key={a.id} className="option-row">
                  <input
                    type="checkbox"
                    checked={addons.includes(a.id)}
                    onChange={() =>
                      setAddons(
                        addons.includes(a.id)
                          ? addons.filter((id) => id !== a.id)
                          : [...addons, a.id],
                      )
                    }
                  />
                  <span>{a.name}</span>
                  <small>+{money(a.price)}</small>
                </label>
              ))}
          </fieldset>
        )}
        <Field label="Catatan untuk dapur">
          <textarea
            placeholder="Contoh: tidak pedas, tanpa bawang"
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {error && <ErrorBox message={error} />}
        <div className="product-modal-bottom">
          <div className="quantity">
            <button
              type="button"
              aria-label="Kurangi jumlah"
              disabled={quantity <= 1}
              onClick={() => setQuantity(quantity - 1)}
            >
              <Minus size={16} />
            </button>
            <span>{quantity}</span>
            <button
              type="button"
              aria-label="Tambah jumlah"
              disabled={quantity >= 50}
              onClick={() => setQuantity(quantity + 1)}
            >
              <Plus size={16} />
            </button>
          </div>
          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy ? "Menambahkan…" : `Tambah · ${money(unit * quantity)}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
