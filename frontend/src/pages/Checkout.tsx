import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Trash2,
  Plus,
  Minus,
  MapPin,
  ShieldCheck,
  Ticket,
  ShoppingBag,
  Check,
  Wallet,
} from "lucide-react";
import { Data, money, api } from "../lib/api";
import { useApp } from "../context/AppContext";
import { useData } from "../lib/useData";
import { PageTitle, Empty, ErrorBox, Field, Loading } from "../components/UI";
export function Cart() {
  const { cart, user, updateItem, removeItem, run } = useApp();
  return (
    <div className="container-main page-space narrow-page">
      <Link to="/" className="back-link">
        <ArrowLeft size={16} /> Lanjut jelajahi
      </Link>
      <PageTitle
        eyebrow="SELANGKAH LAGI MENUJU ENAK"
        title="Keranjangmu."
        description="Pastikan semua favoritmu sudah masuk."
      />
      {!cart.items.length ? (
        <Empty
          title="Ada ruang untuk yang enak"
          description="Keranjangmu masih kosong. Yuk, cari makanan favorit."
        >
          <Link className="btn btn-primary" to="/">
            Jelajahi restoran <ArrowRight size={17} />
          </Link>
        </Empty>
      ) : (
        <div className="checkout-layout">
          <section className="panel cart-panel">
            <div className="panel-title">
              <div>
                <small>DARI DAPUR</small>
                <h3>{cart.restaurant?.name}</h3>
              </div>
              <button
                className="text-button danger"
                onClick={() => {
                  if (confirm("Kosongkan keranjang?"))
                    void run(() => removeItem("all"));
                }}
              >
                Kosongkan
              </button>
            </div>
            {cart.items.map((i: Data) => (
              <CartRow
                key={i.id}
                item={i}
                update={(b) => void run(() => updateItem(i.id, b))}
                remove={() => void run(() => removeItem(i.id))}
              />
            ))}
            <Link
              className="text-button add-more"
              to={"/restaurants/" + cart.restaurant_id}
            >
              <Plus size={16} /> Tambah menu lainnya
            </Link>
          </section>
          <aside>
            <div className="panel summary-panel">
              <h3>Ringkasan pesanan</h3>
              <div className="total-row">
                <span>Subtotal menu</span>
                <strong>{money(cart.subtotal)}</strong>
              </div>
              <p className="muted small">
                Ongkir, biaya layanan, dan promo dihitung saat checkout.
              </p>
              <Link
                className="btn btn-primary w-100"
                to={user ? "/checkout" : "/login?next=/checkout"}
              >
                Lanjut checkout <ArrowRight size={17} />
              </Link>
              <div className="secure-note">
                <ShieldCheck size={16} /> Pembayaran aman, perut nyaman.
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
function CartRow({
  item: i,
  update,
  remove,
}: {
  item: Data;
  update: (b: Data) => void;
  remove: () => void;
}) {
  const [note, setNote] = useState(i.note);
  return (
    <article className="cart-row">
      <img src={i.image} alt={i.name} />
      <div className="cart-row-main">
        <div className="d-flex justify-content-between gap-2">
          <h4>{i.name}</h4>
          <strong>{money(i.line_total)}</strong>
        </div>
        <p>{i.option_labels?.join(" · ") || i.variant}</p>
        {i.valid === false && (
          <span className="inline-error">
            {i.error || "Item tidak tersedia"}
          </span>
        )}
        <input
          className="item-note"
          aria-label={"Catatan " + i.name}
          value={note}
          maxLength={300}
          placeholder="Tambahkan catatan…"
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => {
            if (note !== i.note) update({ quantity: i.quantity, note });
          }}
        />
        <div className="cart-row-actions">
          <button
            className="icon-btn danger"
            aria-label={"Hapus " + i.name}
            onClick={remove}
          >
            <Trash2 size={17} />
          </button>
          <div className="quantity">
            <button
              aria-label="Kurangi jumlah"
              disabled={i.quantity <= 1}
              onClick={() => update({ quantity: i.quantity - 1, note })}
            >
              <Minus size={15} />
            </button>
            <span>{i.quantity}</span>
            <button
              aria-label="Tambah jumlah"
              disabled={i.quantity >= 50}
              onClick={() => update({ quantity: i.quantity + 1, note })}
            >
              <Plus size={15} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
export function Totals({ totals: t }: { totals: Data }) {
  return (
    <div className="totals">
      <div>
        <span>Subtotal menu</span>
        <span>{money(t.subtotal)}</span>
      </div>
      {t.discount > 0 && (
        <div className="green">
          <span>Diskon promo</span>
          <span>−{money(t.discount)}</span>
        </div>
      )}
      <div>
        <span>
          Ongkos kirim{" "}
          {t.distance_km !== undefined ? "(" + t.distance_km + " km)" : ""}
        </span>
        <span>{money(t.delivery)}</span>
      </div>
      <div>
        <span>Biaya layanan</span>
        <span>{money(t.service)}</span>
      </div>
      <div>
        <span>Pajak</span>
        <span>{money(t.tax)}</span>
      </div>
      <div className="grand-total">
        <strong>Total pembayaran</strong>
        <strong>{money(t.total)}</strong>
      </div>
    </div>
  );
}
export function Checkout() {
  const { cart, refreshCart } = useApp();
  const nav = useNavigate();
  const { data: addresses, loading, refresh } = useData("/addresses");
  const { data: config } = useData("/config");
  const [address, setAddress] = useState(""),
    [promo, setPromo] = useState(""),
    [applied, setApplied] = useState(""),
    [method, setMethod] = useState("QRIS"),
    [quote, setQuote] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reviewed, setReviewed] = useState(false);
  const key = useRef(crypto.randomUUID());
  const generation = useRef(0);
  useEffect(() => {
    if (addresses?.length && !address)
      setAddress(
        addresses.find((a: Data) => a.is_default)?.id || addresses[0].id,
      );
  }, [addresses]);
  const preview = async (code = applied) => {
    const n = ++generation.current;
    setQuote(null);
    setReviewed(false);
    setError("");
    if (!address) return;
    try {
      const q = await api("/checkout/preview", "POST", {
        address_id: address,
        promo_code: code,
      });
      if (n === generation.current) setQuote(q);
    } catch (e) {
      if (n === generation.current) setError((e as Error).message);
    }
  };
  useEffect(() => {
    void preview();
  }, [address, applied]);
  const submit = async () => {
    if (!quote || !reviewed) return;
    setBusy(true);
    setError("");
    try {
      const o = await api(
        "/orders",
        "POST",
        {
          address_id: address,
          promo_code: applied,
          payment_method: method,
          fingerprint: quote.fingerprint,
        },
        { "Idempotency-Key": key.current },
      );
      await refreshCart();
      nav("/orders/" + o.id);
    } catch (e) {
      setError((e as Error).message);
      setReviewed(false);
      try {
        setQuote(
          await api("/checkout/preview", "POST", {
            address_id: address,
            promo_code: applied,
          }),
        );
      } catch {
        setQuote(null);
      }
    } finally {
      setBusy(false);
    }
  };
  if (loading) return <Loading />;
  if (!cart.items.length)
    return (
      <div className="container-main page-space">
        <Empty title="Keranjang masih kosong">
          <Link className="btn btn-primary" to="/">
            Cari makanan
          </Link>
        </Empty>
      </div>
    );
  return (
    <div className="container-main page-space">
      <Link className="back-link" to="/cart">
        <ArrowLeft size={16} /> Kembali ke keranjang
      </Link>
      <PageTitle
        eyebrow="HAMPIR SAMPAI DI MEJAMU"
        title="Sedikit lagi, siap disantap."
        description="Periksa alamat dan pesanan, lalu pilih cara bayarmu."
      />
      <div className="checkout-layout">
        <div className="checkout-sections">
          <section className="panel">
            <div className="panel-title">
              <h3>
                <MapPin size={20} /> Alamat pengiriman
              </h3>
              <Link className="text-button" to="/profile">
                Kelola alamat <ArrowRight size={15} />
              </Link>
            </div>
            {addresses?.length ? (
              <div className="address-choices">
                {addresses.map((a: Data) => (
                  <label
                    key={a.id}
                    className={
                      "address-choice " + (address === a.id ? "selected" : "")
                    }
                  >
                    <input
                      type="radio"
                      name="address"
                      value={a.id}
                      checked={address === a.id}
                      onChange={() => setAddress(a.id)}
                    />
                    <div>
                      <strong>
                        {a.label}{" "}
                        {a.is_default && (
                          <span className="subtle-tag">Utama</span>
                        )}
                      </strong>
                      <p>
                        {a.recipient} · {a.phone}
                      </p>
                      <p>{a.address}</p>
                      <small>{a.notes}</small>
                    </div>
                    {address === a.id && <Check size={19} />}
                  </label>
                ))}
              </div>
            ) : (
              <Empty
                title="Ke mana kami mengantar?"
                description="Tambahkan alamat sebelum melanjutkan."
              >
                <Link className="btn btn-primary" to="/profile">
                  Tambah alamat
                </Link>
                <button className="text-button" onClick={() => void refresh()}>
                  Muat ulang alamat
                </button>
              </Empty>
            )}
          </section>
          <section className="panel">
            <div className="panel-title">
              <h3>
                <ShoppingBag size={20} /> {cart.restaurant?.name}
              </h3>
              <Link className="text-button" to="/cart">
                Ubah pesanan
              </Link>
            </div>
            {cart.items.map((i: Data) => (
              <div className="checkout-item" key={i.id}>
                <img src={i.image} alt="" />
                <div>
                  <strong>
                    {i.quantity}× {i.name}
                  </strong>
                  <p>{i.option_labels?.join(" · ")}</p>
                  {i.note && <small>Catatan: {i.note}</small>}
                </div>
                <strong>{money(i.line_total)}</strong>
              </div>
            ))}
          </section>
          <section className="panel">
            <h3 className="icon-heading">
              <Wallet size={20} /> Metode pembayaran
            </h3>
            <p className="muted small">
              Mode sandbox lokal — tidak ada uang yang ditagihkan.
            </p>
            <div className="payment-methods">
              {[
                ["QRIS", "QRIS", "Scan, bayar, beres."],
                [
                  "VIRTUAL_ACCOUNT",
                  "Virtual account",
                  "Transfer dari bank pilihanmu.",
                ],
                ["EWALLET", "E-wallet", "Praktis dari dompet digital."],
              ].map(([id, title, desc]) => (
                <label
                  key={id}
                  className={
                    "payment-method " + (method === id ? "selected" : "")
                  }
                >
                  <input
                    type="radio"
                    name="method"
                    checked={method === id}
                    onChange={() => setMethod(id)}
                  />
                  <div>
                    <strong>{title}</strong>
                    <small>{desc}</small>
                  </div>
                </label>
              ))}
            </div>
          </section>
        </div>
        <aside>
          <div className="panel summary-panel sticky-panel">
            <h3>Satu pesanan, banyak senang.</h3>
            <form
              className="promo-input"
              onSubmit={(e) => {
                e.preventDefault();
                if (applied === promo.trim().toUpperCase()) void preview();
                else setApplied(promo.trim().toUpperCase());
              }}
            >
              <Ticket size={18} />
              <input
                aria-label="Kode promo"
                placeholder="Punya kode promo?"
                value={promo}
                onChange={(e) => setPromo(e.target.value)}
                maxLength={30}
              />
              <button className="text-button" type="submit">
                Pakai
              </button>
            </form>
            {applied && (
              <div className="applied-promo">
                {applied}
                <button
                  onClick={() => {
                    setApplied("");
                    setPromo("");
                  }}
                  aria-label="Hapus promo"
                >
                  ×
                </button>
              </div>
            )}
            {error && <ErrorBox message={error} />}
            {quote ? (
              <Totals totals={quote.totals} />
            ) : (
              !error && (
                <p className="muted">Pilih alamat untuk menghitung total.</p>
              )
            )}
            <label className="review-consent">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(e) => setReviewed(e.target.checked)}
                disabled={!quote}
              />
              <span>Saya sudah memeriksa item, alamat, dan total terbaru.</span>
            </label>
            <button
              className="btn btn-primary w-100"
              onClick={() => void submit()}
              disabled={!quote || !reviewed || busy}
            >
              {busy ? "Membuat pesanan…" : "Pesan & lanjut bayar"}
              <ArrowRight size={17} />
            </button>
            <div className="secure-note">
              <ShieldCheck size={16} /> Rincian transparan, tanpa biaya
              tersembunyi.
            </div>
            <p className="policy-note">
              Pembatalan tersedia sebelum restoran menerima pesanan, maksimal{" "}
              {config?.cancellation_minutes || 10} menit sejak dibuat.
              Pembayaran berlaku {config?.payment_minutes || 15} menit.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
