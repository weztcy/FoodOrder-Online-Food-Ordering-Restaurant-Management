import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  MapPin,
  Check,
  RefreshCw,
  Star,
  ShieldCheck,
} from "lucide-react";
import { api, Data, money, date, labels, orderSteps } from "../lib/api";
import { useData } from "../lib/useData";
import { useApp } from "../context/AppContext";
import {
  PageTitle,
  Loading,
  ErrorBox,
  Empty,
  Status,
  Pager,
  Modal,
  Field,
  SaveButton,
  useForm,
} from "../components/UI";
import { Totals } from "./Checkout";
export function Orders() {
  const [page, setPage] = useState(1),
    [tab, setTab] = useState("all");
  const { data, loading, error, refresh } = useData(
    "/orders?page=" + page + "&scope=" + tab,
    10000,
  );
  const items = data?.items;
  return (
    <div className="container-main page-space">
      <PageTitle
        eyebrow="SETIAP PESANAN PUNYA CERITA"
        title="Pesanan saya."
        description="Pantau yang sedang disiapkan, atau temukan lagi favoritmu."
        action={
          <Link to="/" className="btn btn-outline">
            Pesan lagi <ArrowRight size={16} />
          </Link>
        }
      />
      <div className="tab-line">
        {[
          ["all", "Semua pesanan"],
          ["active", "Sedang berjalan"],
          ["history", "Riwayat"],
        ].map(([id, label]) => (
          <button
            key={id}
            className={tab === id ? "active" : ""}
            onClick={() => {
              setTab(id);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {error ? (
        <ErrorBox message={error} retry={() => void refresh()} />
      ) : loading ? (
        <Loading />
      ) : items?.length ? (
        <>
          <div className="orders-grid">
            {items.map((o: Data) => (
              <Link
                className="panel order-card"
                key={o.id}
                to={"/orders/" + o.id}
              >
                <div className="order-card-head">
                  <span>{o.order_number}</span>
                  <Status value={o.status} />
                </div>
                <div className="order-card-body">
                  <img src={o.restaurant_image} alt={o.restaurant_name} />
                  <div>
                    <h3>{o.restaurant_name}</h3>
                    <p>
                      {o.items
                        .map((i: Data) => `${i.quantity}× ${i.name}`)
                        .join(", ")}
                    </p>
                    <small>
                      <Clock size={13} /> {date(o.created_at, true)}
                    </small>
                  </div>
                </div>
                <div className="order-card-foot">
                  <strong>{money(o.total)}</strong>
                  <span>
                    Lihat pesanan <ArrowRight size={15} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <Pager page={page} total={data.total} size={20} setPage={setPage} />
        </>
      ) : (
        <Empty
          title="Belum ada cerita di sini"
          description="Pesananmu akan tampil setelah checkout."
        >
          <Link className="btn btn-primary" to="/">
            Jelajahi restoran
          </Link>
        </Empty>
      )}
    </div>
  );
}
export function OrderDetail() {
  const { id } = useParams();
  const { data: o, loading, error, refresh } = useData("/orders/" + id, 4000);
  const { user, run, toast, refreshCart } = useApp();
  const [busy, setBusy] = useState(false),
    [review, setReview] = useState(false);
  const action = async (status: string) => {
    if (!o) return;
    setBusy(true);
    await run(async () => {
      await api("/payments/" + o.payment.id + "/simulate", "POST", { status });
      await refresh();
    }, "Status pembayaran diperbarui.");
    setBusy(false);
  };
  if (error)
    return (
      <div className="container-main page-space">
        <ErrorBox message={error} />
      </div>
    );
  if (loading || !o) return <Loading />;
  const customer = user?.role === "CUSTOMER",
    active = orderSteps.includes(o.status),
    step = orderSteps.indexOf(o.status);
  return (
    <div className="container-main page-space">
      <Link
        to={
          customer
            ? "/orders"
            : user?.role === "ADMIN"
              ? "/admin/transactions"
              : "/restaurant/orders"
        }
        className="back-link"
      >
        <ArrowLeft size={16} /> Kembali ke pesanan
      </Link>
      <PageTitle
        eyebrow={o.order_number}
        title={
          o.status === "COMPLETED"
            ? "Semoga harimu lebih enak."
            : labels[o.status] + "."
        }
        description={"Dipesan " + date(o.created_at, true)}
        action={<Status value={o.payment_status} />}
      />
      {o.status === "PENDING_PAYMENT" && customer && (
        <section className="payment-banner">
          <div>
            <span className="eyebrow">SIMULATOR PEMBAYARAN LOKAL</span>
            <h2>Selesaikan pembayaranmu.</h2>
            <p>
              {o.payment.method} · Referensi {o.payment.provider_reference}
            </p>
            <strong>{money(o.total)}</strong>
            <p>
              Berlaku sampai {date(o.expires_at, true)} WIB. Tidak ada uang
              sungguhan yang dipindahkan.
            </p>
          </div>
          <div className="payment-demo-actions">
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void action("PAID")}
            >
              Simulasikan berhasil <Check size={17} />
            </button>
            <button
              className="btn btn-outline"
              disabled={busy}
              onClick={() => void action("FAILED")}
            >
              Simulasikan gagal
            </button>
            <button
              className="text-button"
              disabled={busy}
              onClick={() => void action("EXPIRED")}
            >
              Simulasikan kedaluwarsa
            </button>
          </div>
        </section>
      )}
      <div className="checkout-layout">
        <div className="checkout-sections">
          {active && (
            <section className="panel">
              <h3>Perjalanan pesananmu</h3>
              <div className="order-tracker">
                {orderSteps.map((s, i) => (
                  <div
                    className={
                      "tracking-step " +
                      (i <= step ? "reached" : "") +
                      (i === step ? " current" : "")
                    }
                    key={s}
                  >
                    <span>{i < step ? <Check size={16} /> : i + 1}</span>
                    <div>
                      <strong>{labels[s]}</strong>
                      <small>
                        {o.history.find((h: Data) => h.to_status === s)
                          ? date(
                              o.history.find((h: Data) => h.to_status === s)
                                .created_at,
                              true,
                            )
                          : "Menunggu tahap sebelumnya"}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
          <section className="panel">
            <div className="panel-title">
              <h3>{o.restaurant_name}</h3>
              <Link
                className="text-button"
                to={"/restaurants/" + o.restaurant_id}
              >
                Lihat restoran
              </Link>
            </div>
            {o.items.map((i: Data, index: number) => (
              <div className="checkout-item" key={index}>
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
              <MapPin size={19} /> Diantar ke {o.address_snapshot.label}
            </h3>
            <strong>
              {o.address_snapshot.recipient} · {o.address_snapshot.phone}
            </strong>
            <p>{o.address_snapshot.address}</p>
            <small className="muted">{o.address_snapshot.notes}</small>
          </section>
          <section className="panel">
            <h3>Riwayat aktivitas</h3>
            <div className="history-list">
              {o.history.map((h: Data) => (
                <div key={h.id}>
                  <span className="live-dot" />
                  <div>
                    <strong>{labels[h.to_status]}</strong>
                    <p>{h.note}</p>
                    <small>
                      {date(h.created_at, true)} · {h.actor_name}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
        <aside>
          <section className="panel summary-panel sticky-panel">
            <h3>Rincian pembayaran</h3>
            <Totals totals={o.totals} />
            <div className="total-row">
              <span>{o.payment.method}</span>
              <Status value={o.payment_status} />
            </div>
            {o.promo_snapshot && (
              <p className="green small">Promo {o.promo_snapshot.code}</p>
            )}
            {o.refunds.length > 0 && (
              <div className="refund-box">
                <strong>Pengembalian dana</strong>
                {o.refunds.map((f: Data) => (
                  <div key={f.id}>
                    <span>
                      {money(f.amount)} · <Status value={f.status} />
                    </span>
                    <p>{f.reason}</p>
                  </div>
                ))}
              </div>
            )}
            {customer && o.status === "COMPLETED" && !o.review && (
              <button
                className="btn btn-primary w-100"
                onClick={() => setReview(true)}
              >
                <Star size={17} /> Ceritakan rasanya
              </button>
            )}
            {o.review && (
              <p className="green">
                {"★".repeat(o.review.rating)} Terima kasih atas ulasanmu.
              </p>
            )}
            {customer &&
              [
                "COMPLETED",
                "CANCELLED",
                "REJECTED",
                "PAYMENT_EXPIRED",
              ].includes(o.status) && (
                <button
                  className="btn btn-outline w-100 mt-3"
                  onClick={() =>
                    void run(async () => {
                      const result = await api(
                        "/orders/" + o.id + "/reorder",
                        "POST",
                        {},
                      );
                      await refreshCart();
                      toast(
                        result.skipped.length
                          ? "Beberapa menu dilewati: " +
                              result.skipped.join(", ")
                          : "Menu ditambahkan dengan harga terkini.",
                      );
                    })
                  }
                >
                  <RefreshCw size={16} /> Pesan lagi
                </button>
              )}
            {customer &&
              ["PENDING_PAYMENT", "PENDING_RESTAURANT"].includes(o.status) && (
                <button
                  className="text-button danger mt-3 w-100"
                  onClick={() => {
                    const reason = prompt(
                      "Alasan pembatalan (minimal 3 karakter):",
                    );
                    if (reason)
                      void run(async () => {
                        await api("/orders/" + o.id + "/cancel", "POST", {
                          reason,
                        });
                        await refresh();
                      }, "Pesanan dibatalkan. Refund diproses jika sudah dibayar.");
                  }}
                >
                  Batalkan pesanan
                </button>
              )}
            <div className="secure-note">
              <ShieldCheck size={16} /> Riwayat harga dan alamat tersimpan.
            </div>
          </section>
        </aside>
      </div>
      {review && (
        <ReviewModal
          order={o}
          onClose={() => setReview(false)}
          done={async () => {
            setReview(false);
            await refresh();
          }}
        />
      )}
    </div>
  );
}
function ReviewModal({
  order,
  onClose,
  done,
}: {
  order: Data;
  onClose: () => void;
  done: () => Promise<void>;
}) {
  const f = useForm({ rating: 5, comment: "" }, async (b) => {
    await api("/orders/" + order.id + "/review", "POST", b);
    await done();
  });
  return (
    <Modal title="Bagaimana rasanya?" onClose={onClose}>
      <form onSubmit={f.submit}>
        <p>Ceritakan pengalamanmu di {order.restaurant_name}.</p>
        <div className="rating-select">
          {[1, 2, 3, 4, 5].map((v) => (
            <button
              type="button"
              key={v}
              aria-label={v + " bintang"}
              onClick={() => f.set("rating", v)}
            >
              <Star
                fill={f.form.rating >= v ? "currentColor" : "none"}
                size={35}
              />
            </button>
          ))}
        </div>
        <Field label="Ulasanmu">
          <textarea
            required
            minLength={3}
            maxLength={1000}
            value={f.form.comment}
            onChange={(e) => f.set("comment", e.target.value)}
            placeholder="Yang paling kamu suka dari pesanan ini…"
          />
        </Field>
        {f.error && <ErrorBox message={f.error} />}
        <SaveButton busy={f.busy} label="Kirim ulasan" />
      </form>
    </Modal>
  );
}
