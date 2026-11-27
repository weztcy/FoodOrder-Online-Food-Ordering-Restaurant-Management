import { useState, ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  ClipboardList,
  UtensilsCrossed,
  Store,
  Users,
  Tag,
  Layers3,
  Activity,
  Settings,
  ScrollText,
  ArrowUpRight,
  TrendingUp,
  ShoppingBag,
  Wallet,
  Clock,
  Download,
  ArrowRight,
  Menu,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Data, api, money, date, labels, nextStatus } from "../../lib/api";
import { useData } from "../../lib/useData";
import { useApp } from "../../context/AppContext";
import {
  PageTitle,
  Loading,
  ErrorBox,
  Empty,
  Status,
  Pager,
  SearchInput,
  Modal,
  Field,
  useForm,
  SaveButton,
} from "../../components/UI";
export function OpsLayout({ admin = false }: { admin?: boolean }) {
  const { user } = useApp();
  const [open, setOpen] = useState(false);
  const root = admin ? "/admin" : "/restaurant";
  const items = admin
    ? [
        [root, "Ringkasan platform", LayoutDashboard],
        [root + "/restaurants", "Restoran", Store],
        [root + "/users", "Pengguna", Users],
        [root + "/categories", "Kategori makanan", Layers3],
        [root + "/promotions", "Promosi", Tag],
        [root + "/transactions", "Transaksi", Wallet],
        [root + "/audit", "Audit log", ScrollText],
        [root + "/jobs", "Worker & kesehatan", Activity],
        [root + "/settings", "Pengaturan", Settings],
      ]
    : [
        [root, "Ringkasan", LayoutDashboard],
        [root + "/orders", "Pesanan", ClipboardList],
        [root + "/menu", "Menu makanan", UtensilsCrossed],
        ...(user?.role === "MANAGER"
          ? [
              [root + "/categories", "Kategori menu", Layers3],
              [root + "/reports", "Laporan penjualan", TrendingUp],
              [root + "/profile", "Profil restoran", Store],
              [root + "/staff", "Tim restoran", Users],
            ]
          : []),
      ];
  return (
    <div className="ops-layout">
      <button
        className="ops-mobile-toggle btn btn-outline"
        onClick={() => setOpen(!open)}
      >
        <Menu size={17} /> Menu dashboard
      </button>
      <aside className={"ops-sidebar " + (open ? "expanded" : "")}>
        <div className="ops-brand">
          <span className="eyebrow">
            {admin ? "FOODORDER WORKSPACE" : "RESTAURANT WORKSPACE"}
          </span>
          <h3>{admin ? "Platform overview" : "Dapur & cerita."}</h3>
          <p>{labels[user?.role || ""]}</p>
        </div>
        <nav aria-label="Navigasi dashboard">
          {items.map(([to, label, Icon]) => {
            const I = Icon as typeof Store;
            return (
              <NavLink
                key={String(to)}
                to={String(to)}
                end={to === root}
                onClick={() => setOpen(false)}
              >
                <I size={18} />
                {String(label)}
              </NavLink>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <span className="live-dot" /> Semua rasa, satu tempat.
          <Link to="/">
            Lihat halaman pelanggan <ArrowUpRight size={15} />
          </Link>
        </div>
      </aside>
      <section className="ops-content">
        <Outlet />
      </section>
    </div>
  );
}
export function ReportPage({
  admin = false,
  reports = false,
}: {
  admin?: boolean;
  reports?: boolean;
}) {
  const [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const path = admin
    ? "/admin/dashboard"
    : reports
      ? "/restaurant/reports/sales"
      : "/restaurant/dashboard";
  const qs = new URLSearchParams();
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  const { data, loading, error, refresh } = useData(path + "?" + qs, 15000);
  if (loading) return <Loading />;
  const s = data?.summary,
    p = data?.platform;
  return (
    <>
      <PageTitle
        eyebrow={admin ? "PLATFORM INSIGHTS" : "SELAMAT DATANG DI DAPURMU"}
        title={
          reports
            ? "Cerita di balik angka."
            : admin
              ? "Setiap pesanan, terpantau."
              : "Hari yang enak dimulai di sini."
        }
        description={
          admin
            ? "Pantau pertumbuhan dan aktivitas seluruh FoodOrder."
            : "Pesanan, penjualan, dan aktivitas restoran dalam satu pandangan."
        }
      />
      <div className="report-toolbar">
        <div>
          <Field label="Dari tanggal">
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label="Sampai tanggal">
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
        </div>
        <div className="d-flex align-items-center gap-3">
          <span className="muted small">
            {data?.from} — {data?.to} · WIB
          </span>
          {reports && (
            <a
              className="btn btn-outline small"
              href={"/api/restaurant/reports/sales/export?" + qs}
            >
              <Download size={16} /> Ekspor CSV
            </a>
          )}
        </div>
      </div>
      {error ? (
        <ErrorBox message={error} retry={() => void refresh()} />
      ) : (
        data && (
          <>
            <div className="stat-grid">
              <Stat
                label={admin ? "Pelanggan terdaftar" : "Pesanan hari ini"}
                value={admin ? p.customers : (data.today?.orders ?? s.orders)}
                icon={<Users size={19} />}
              />
              <Stat
                label={admin ? "Restoran aktif" : "Pesanan aktif (periode)"}
                value={admin ? p.restaurants : s.active}
                icon={<Store size={19} />}
              />
              <Stat
                label="Total pesanan (periode)"
                value={s.orders}
                icon={<ShoppingBag size={19} />}
              />
              <Stat
                label="Nilai bersih transaksi"
                value={money(s.net)}
                icon={<Wallet size={19} />}
                accent
              />
            </div>
            {admin && p.pending_restaurants > 0 && (
              <Link className="ops-notice" to="/admin/restaurants">
                <Clock size={18} />
                {p.pending_restaurants} restoran menunggu tinjauanmu{" "}
                <ArrowRight size={17} />
              </Link>
            )}
            <section className="panel chart-panel">
              <div className="section-heading">
                <div>
                  <h3>Penjualan dari waktu ke waktu</h3>
                  <p>
                    Nilai pembayaran berhasil sebelum refund, termasuk ongkir
                    dan biaya.
                  </p>
                </div>
                <span className="chart-legend">
                  <i /> Nilai transaksi
                </span>
              </div>
              <div className="sales-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.daily}
                    margin={{ left: 0, right: 10, top: 15, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="salesFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#407859"
                          stopOpacity={0.23}
                        />
                        <stop
                          offset="100%"
                          stopColor="#407859"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#edece6" />
                    <XAxis
                      dataKey="day"
                      tickFormatter={(v) => v.slice(5)}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={35}
                      tick={{ fontSize: 11, fill: "#868a80" }}
                    />
                    <YAxis
                      tickFormatter={(v) =>
                        v >= 1000000 ? v / 1000000 + "jt" : v / 1000 + "rb"
                      }
                      axisLine={false}
                      tickLine={false}
                      width={48}
                      tick={{ fontSize: 11, fill: "#868a80" }}
                    />
                    <Tooltip
                      formatter={(v) => money(Number(v))}
                      labelFormatter={(v) => String(v)}
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid #e7e7de",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#3c7352"
                      strokeWidth={2.5}
                      fill="url(#salesFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
            <div className="financial-grid">
              <div className="panel">
                <span>Omzet menu kotor</span>
                <strong>{money(s.gross)}</strong>
              </div>
              <div className="panel">
                <span>Diskon</span>
                <strong>{money(s.discounts)}</strong>
              </div>
              <div className="panel">
                <span>Refund berhasil</span>
                <strong>{money(s.refunds)}</strong>
              </div>
              <div className="panel">
                <span>Pesanan selesai</span>
                <strong>{s.completed}</strong>
              </div>
            </div>
            <section className="panel table-panel">
              <div className="section-heading">
                <h3>Pesanan terbaru</h3>
                <Link
                  className="text-button"
                  to={admin ? "/admin/transactions" : "/restaurant/orders"}
                >
                  Lihat semua <ArrowRight size={16} />
                </Link>
              </div>
              <OrderTable items={data.orders.slice(0, 8)} admin={admin} />
            </section>
            <p className="report-definition">
              Nilai bersih transaksi = pembayaran berhasil − refund berhasil.
              Omzet menu kotor memakai subtotal menu, sebelum diskon. Laporan
              memakai tanggal pembuatan pesanan dalam WIB.
            </p>
          </>
        )
      )}
    </>
  );
}
function Stat({
  label,
  value,
  icon,
  accent = false,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={"stat-card " + (accent ? "accent" : "")}>
      <div>
        <span>{label}</span>
        <i>{icon}</i>
      </div>
      <strong>{value}</strong>
      <small>Data tersimpan di platform</small>
    </div>
  );
}
export function OrderTable({
  items,
  admin = false,
  actions,
}: {
  items: Data[];
  admin?: boolean;
  actions?: (o: Data) => ReactNode;
}) {
  return items?.length ? (
    <div className="table-responsive">
      <table className="data-table">
        <thead>
          <tr>
            <th>Pesanan</th>
            <th>{admin ? "Restoran / pelanggan" : "Pelanggan"}</th>
            <th>Status</th>
            <th>Pembayaran</th>
            <th>Total</th>
            <th>Tindakan</th>
          </tr>
        </thead>
        <tbody>
          {items.map((o: Data) => (
            <tr key={o.id}>
              <td>
                <Link className="order-number" to={"/orders/" + o.id}>
                  {o.order_number}
                </Link>
                <small>{date(o.created_at, true)}</small>
              </td>
              <td>
                {admin && <strong>{o.restaurant_name}</strong>}
                <span>{o.customer_name}</span>
              </td>
              <td>
                <Status value={o.status} />
              </td>
              <td>
                <Status value={o.payment_status} />
              </td>
              <td className="nowrap">
                <strong>{money(o.total)}</strong>
              </td>
              <td>
                {actions ? (
                  actions(o)
                ) : (
                  <Link to={"/orders/" + o.id} className="table-action">
                    Detail <ArrowUpRight size={14} />
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty title="Belum ada pesanan pada periode ini" />
  );
}
export function OperationsOrders({ admin = false }: { admin?: boolean }) {
  const [q, setQ] = useState(""),
    [status, setStatus] = useState(""),
    [page, setPage] = useState(1),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [rid, setRid] = useState("");
  const { data: restaurants } = useData(admin ? "/admin/restaurants" : null);
  const qs = new URLSearchParams({ q, status, page: String(page) });
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  if (rid) qs.set("restaurant_id", rid);
  const { data, loading, error, refresh } = useData(
    (admin ? "/admin/transactions?" : "/restaurant/orders?") + qs,
    6000,
  );
  const { run, user } = useApp();
  return (
    <>
      <PageTitle
        eyebrow={admin ? "TRANSAKSI PLATFORM" : "DARI PESANAN KE HIDANGAN"}
        title={admin ? "Semua transaksi, satu pandangan." : "Pesanan masuk."}
        description={
          admin
            ? "Cari dan pantau pembayaran dari seluruh restoran."
            : "Pesanan muncul setelah pembayaran berhasil diverifikasi."
        }
      />
      <div className="ops-toolbar">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Cari nomor pesanan atau pelanggan…"
        />
        <select
          aria-label="Filter status pesanan"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua status</option>
          {Object.entries(labels)
            .filter(([s]) =>
              [
                ...Object.keys(nextStatus),
                "COMPLETED",
                "REJECTED",
                "CANCELLED",
                "PENDING_PAYMENT",
                "PAYMENT_EXPIRED",
                ...(admin
                  ? [
                      "PAID",
                      "FAILED",
                      "EXPIRED",
                      "REFUNDED",
                      "PARTIALLY_REFUNDED",
                    ]
                  : []),
              ].includes(s),
            )
            .map(([s, l]) => (
              <option value={s} key={s}>
                {l}
              </option>
            ))}
        </select>
      </div>
      {admin && (
        <div className="admin-filters">
          <label>
            Restoran{" "}
            <select
              value={rid}
              onChange={(e) => {
                setRid(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua restoran</option>
              {restaurants?.map((r: Data) => (
                <option value={r.id} key={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Dari{" "}
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            Sampai{" "}
            <input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </label>
        </div>
      )}
      {error ? (
        <ErrorBox message={error} />
      ) : loading ? (
        <Loading />
      ) : (
        <>
          <div className="panel table-panel">
            <OrderTable
              items={data?.items || []}
              admin={admin}
              actions={(o) => (
                <div className="table-actions">
                  <Link className="table-action" to={"/orders/" + o.id}>
                    Detail
                  </Link>
                  {!admin &&
                    nextStatus[o.status] &&
                    !(o.status === "ON_DELIVERY" && user?.role === "STAFF") && (
                      <button
                        className="mini-btn"
                        onClick={() =>
                          void run(async () => {
                            await api(
                              "/restaurant/orders/" + o.id + "/status",
                              "PATCH",
                              { status: nextStatus[o.status], reason: "" },
                            );
                            await refresh();
                          }, "Tahap pesanan diperbarui.")
                        }
                      >
                        {o.status === "PENDING_RESTAURANT"
                          ? "Terima"
                          : labels[nextStatus[o.status]]}
                      </button>
                    )}
                  {!admin && o.status === "PENDING_RESTAURANT" && (
                    <button
                      className="table-action danger"
                      onClick={() => {
                        const reason = prompt("Alasan penolakan:");
                        if (reason)
                          void run(async () => {
                            await api(
                              "/restaurant/orders/" + o.id + "/status",
                              "PATCH",
                              { status: "REJECTED", reason },
                            );
                            await refresh();
                          }, "Pesanan ditolak dan refund dijadwalkan.");
                      }}
                    >
                      Tolak
                    </button>
                  )}
                  {admin &&
                    [
                      "COMPLETED",
                      "CANCELLED",
                      "REJECTED",
                      "PAYMENT_EXPIRED",
                    ].includes(o.status) &&
                    ["PAID", "PARTIALLY_REFUNDED"].includes(
                      o.payment_status,
                    ) && (
                      <button
                        className="table-action"
                        onClick={() => {
                          const amount = prompt(
                            "Nominal refund IDR (maksimal sisa pembayaran):",
                            String(o.total),
                          );
                          if (!amount) return;
                          const reason = prompt("Alasan refund:");
                          if (reason)
                            void run(async () => {
                              await api(
                                "/admin/orders/" + o.id + "/refund",
                                "POST",
                                { amount: Number(amount), reason },
                              );
                              await refresh();
                            }, "Refund dijadwalkan.");
                        }}
                      >
                        Refund
                      </button>
                    )}
                </div>
              )}
            />
          </div>
          <Pager page={page} total={data?.total || 0} setPage={setPage} />
        </>
      )}
    </>
  );
}
export type FormField = {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
  hint?: string;
};
export function EntityEditor({
  title,
  initial,
  fields,
  onClose,
  onSave,
  children,
}: {
  title: string;
  initial: Data;
  fields: FormField[];
  onClose: () => void;
  onSave: (b: Data) => Promise<void>;
  children?: (form: Data, set: (k: string, v: unknown) => void) => ReactNode;
}) {
  const f = useForm(initial, onSave);
  return (
    <Modal title={title} onClose={onClose} wide={fields.length > 8}>
      <form onSubmit={f.submit}>
        <div className="entity-form-grid">
          {fields.map((field) => (
            <Field key={field.key} label={field.label} hint={field.hint}>
              {field.type === "checkbox" ? (
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={Boolean(f.form[field.key])}
                    onChange={(e) => f.set(field.key, e.target.checked)}
                  />{" "}
                  {f.form[field.key] ? "Ya / aktif" : "Tidak / nonaktif"}
                </label>
              ) : field.type === "select" ? (
                <select
                  required={field.required !== false}
                  value={f.form[field.key] ?? ""}
                  onChange={(e) => f.set(field.key, e.target.value)}
                >
                  {field.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : field.type === "textarea" ? (
                <textarea
                  required={field.required !== false}
                  maxLength={field.max || 1200}
                  value={f.form[field.key] ?? ""}
                  onChange={(e) => f.set(field.key, e.target.value)}
                />
              ) : (
                <input
                  type={field.type || "text"}
                  required={field.required !== false}
                  min={field.min}
                  max={field.max}
                  minLength={field.type === "password" ? 8 : undefined}
                  maxLength={field.type === "number" ? undefined : 200}
                  step={field.type === "number" ? "any" : undefined}
                  value={f.form[field.key] ?? ""}
                  onChange={(e) =>
                    f.set(
                      field.key,
                      field.type === "number"
                        ? Number(e.target.value)
                        : e.target.value,
                    )
                  }
                />
              )}
            </Field>
          ))}
        </div>
        {children?.(f.form, f.set)}
        {f.error && <ErrorBox message={f.error} />}
        <div className="dialog-footer">
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Batal
          </button>
          <SaveButton busy={f.busy} />
        </div>
      </form>
    </Modal>
  );
}
