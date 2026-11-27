import { useState } from "react";
import {
  Plus,
  ArrowUpRight,
  Pencil,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Activity,
} from "lucide-react";
import { api, Data, money, date, labels } from "../../lib/api";
import { useData } from "../../lib/useData";
import { useApp } from "../../context/AppContext";
import {
  PageTitle,
  Loading,
  ErrorBox,
  Status,
  SearchInput,
  Pager,
  Modal,
  Field,
  SaveButton,
  useForm,
} from "../../components/UI";
import { EntityEditor, FormField } from "../operations/Shared";
import { restaurantFields } from "../restaurant/Management";
export function AdminRestaurants() {
  const [q, setQ] = useState(""),
    [status, setStatus] = useState(""),
    [create, setCreate] = useState(false);
  const { data, loading, error, refresh } = useData(
    "/admin/restaurants?" + new URLSearchParams({ q, status }),
  );
  const { data: cats } = useData("/admin/categories");
  const { run, toast } = useApp();
  return (
    <>
      <PageTitle
        eyebrow="MITRA DI SETIAP CERITA"
        title="Restoran di FoodOrder."
        description="Tinjau pendaftaran, aktifkan mitra, dan awasi layanan restoran."
        action={
          <button className="btn btn-primary" onClick={() => setCreate(true)}>
            <Plus size={17} /> Daftarkan restoran
          </button>
        }
      />
      <div className="ops-toolbar">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Cari restoran atau kategori…"
        />
        <select
          aria-label="Status restoran"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">Semua status</option>
          {["PENDING", "ACTIVE", "SUSPENDED", "REJECTED"].map((s) => (
            <option key={s} value={s}>
              {labels[s]}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <ErrorBox message={error} />
      ) : loading ? (
        <Loading />
      ) : (
        <div className="panel table-panel">
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Restoran</th>
                  <th>Kategori / lokasi</th>
                  <th>Status</th>
                  <th>Operasional</th>
                  <th>Pengelolaan</th>
                </tr>
              </thead>
              <tbody>
                {data?.map((r: Data) => (
                  <tr key={r.id}>
                    <td>
                      <div className="table-image">
                        <img src={r.image} alt="" />
                        <strong>{r.name}</strong>
                      </div>
                    </td>
                    <td>
                      <span>{r.category}</span>
                      <small>{r.area}</small>
                    </td>
                    <td>
                      <Status value={r.status} />
                    </td>
                    <td>{r.is_open ? "Buka" : "Tutup"}</td>
                    <td>
                      <div className="table-actions">
                        {r.status === "ACTIVE" && (
                          <a
                            className="table-action"
                            href={"/restaurants/" + r.id}
                          >
                            Lihat <ArrowUpRight size={14} />
                          </a>
                        )}
                        <select
                          aria-label={"Ubah status " + r.name}
                          value={r.status}
                          onChange={(e) => {
                            const status = e.target.value;
                            const reason = prompt(
                              "Alasan perubahan status " + r.name + ":",
                            );
                            if (reason)
                              void run(async () => {
                                await api(
                                  "/admin/restaurants/" + r.id,
                                  "PATCH",
                                  { status, reason },
                                );
                                await refresh();
                              }, "Status restoran diperbarui.");
                          }}
                        >
                          {["PENDING", "ACTIVE", "SUSPENDED", "REJECTED"].map(
                            (s) => (
                              <option key={s} value={s}>
                                {labels[s]}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {create && (
        <EntityEditor
          title="Daftarkan mitra restoran"
          initial={{
            name: "",
            description: "",
            category: cats?.[0]?.name || "Nusantara",
            address: "",
            area: "Jakarta Selatan",
            image: "/images/nasi.jpg",
            opening_hours: "08.00–22.00 WIB",
            is_open: true,
            price_level: "1",
            eta: 25,
            radius_km: 15,
            latitude: -6.24,
            longitude: 106.81,
            manager_name: "",
            manager_email: "",
            manager_phone: "",
            manager_password: "",
          }}
          fields={[
            ...restaurantFields(cats || []),
            { key: "manager_name", label: "Nama manajer" },
            { key: "manager_email", label: "Email manajer", type: "email" },
            { key: "manager_phone", label: "Telepon manajer" },
            {
              key: "manager_password",
              label: "Kata sandi awal manajer",
              type: "password",
            },
          ]}
          onClose={() => setCreate(false)}
          onSave={async (b) => {
            await api("/admin/restaurants", "POST", {
              ...b,
              price_level: Number(b.price_level),
              manager: {
                name: b.manager_name,
                email: b.manager_email,
                phone: b.manager_phone,
                password: b.manager_password,
              },
            });
            setCreate(false);
            await refresh();
            toast(
              "Restoran didaftarkan. Tinjau dan aktifkan untuk menerima pesanan.",
            );
          }}
        />
      )}
    </>
  );
}
export function AdminUsers() {
  const [q, setQ] = useState(""),
    [page, setPage] = useState(1);
  const { data, loading, error, refresh } = useData(
    "/admin/users?" + new URLSearchParams({ q, page: String(page) }),
  );
  const { run } = useApp();
  return (
    <>
      <PageTitle
        eyebrow="KOMUNITAS FOODORDER"
        title="Pengguna platform."
        description="Cari akun dan kelola status akses pengguna."
      />
      <div className="ops-toolbar">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Cari nama atau email pengguna…"
        />
        <span className="muted small">{data?.total || 0} pengguna</span>
      </div>
      {error ? (
        <ErrorBox message={error} />
      ) : loading ? (
        <Loading />
      ) : (
        <>
          <div className="panel table-panel">
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pengguna</th>
                    <th>Kontak</th>
                    <th>Peran</th>
                    <th>Status</th>
                    <th>Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.items.map((u: Data) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.name}</strong>
                        <small>Bergabung {date(u.created_at)}</small>
                      </td>
                      <td>
                        <span>{u.email}</span>
                        <small>{u.phone}</small>
                      </td>
                      <td>{labels[u.role]}</td>
                      <td>
                        <Status value={u.status} />
                      </td>
                      <td>
                        {u.role !== "ADMIN" && (
                          <button
                            className={
                              "table-action " +
                              (u.status === "ACTIVE" ? "danger" : "")
                            }
                            onClick={() => {
                              if (
                                confirm(
                                  (u.status === "ACTIVE"
                                    ? "Tangguhkan"
                                    : "Aktifkan") +
                                    " akun " +
                                    u.name +
                                    "?",
                                )
                              )
                                void run(async () => {
                                  await api("/admin/users/" + u.id, "PATCH", {
                                    status:
                                      u.status === "ACTIVE"
                                        ? "SUSPENDED"
                                        : "ACTIVE",
                                  });
                                  await refresh();
                                }, "Status akun disimpan.");
                            }}
                          >
                            {u.status === "ACTIVE" ? "Tangguhkan" : "Aktifkan"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pager page={page} total={data?.total || 0} setPage={setPage} />
        </>
      )}
    </>
  );
}
export function AdminPromotions() {
  const { data, loading, error, refresh } = useData("/admin/promotions");
  const { data: restaurants } = useData("/admin/restaurants");
  const { data: customers } = useData("/admin/promotions/customers");
  const [editing, setEditing] = useState<Data | null>(null);
  const { toast } = useApp();
  const fields: FormField[] = [
    { key: "code", label: "Kode promo" },
    {
      key: "type",
      label: "Jenis diskon",
      type: "select",
      options: [
        { value: "PERCENT", label: "Persentase (%)" },
        { value: "FIXED", label: "Nominal (IDR)" },
      ],
    },
    {
      key: "value",
      label: "Nilai diskon",
      type: "number",
      min: 1,
      max: 10000000,
    },
    {
      key: "max_discount",
      label: "Maksimal diskon (IDR)",
      type: "number",
      min: 1,
      max: 10000000,
    },
    {
      key: "minimum",
      label: "Minimum pembelian (IDR)",
      type: "number",
      min: 0,
      max: 10000000,
    },
    {
      key: "quota",
      label: "Kuota total",
      type: "number",
      min: 0,
      max: 1000000,
    },
    {
      key: "per_user_limit",
      label: "Batas per pelanggan",
      type: "number",
      min: 1,
      max: 1000,
    },
    {
      key: "restaurant_id",
      label: "Cakupan restoran",
      type: "select",
      required: false,
      options: [
        { value: "", label: "Semua restoran" },
        ...(restaurants || []).map((r: Data) => ({
          value: r.id,
          label: r.name,
        })),
      ],
    },
    {
      key: "customer_id",
      label: "Cakupan pelanggan",
      type: "select",
      required: false,
      options: [
        { value: "", label: "Semua pelanggan" },
        ...(customers || []).map((customer: Data) => ({
          value: customer.id,
          label: customer.name,
        })),
      ],
    },
    { key: "start_date", label: "Mulai (WIB)", type: "date" },
    { key: "end_date", label: "Berakhir (WIB)", type: "date" },
    { key: "active", label: "Promo aktif", type: "checkbox" },
  ];
  const open = (p: Data) =>
    setEditing({
      ...p,
      start_date:
        p.starts_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      end_date:
        p.ends_at?.slice(0, 10) ||
        new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      restaurant_id: p.restaurant_id || "",
      customer_id: p.customer_id || "",
    });
  return (
    <>
      <PageTitle
        eyebrow="ALASAN TAMBAHAN UNTUK MAKAN ENAK"
        title="Promosi & diskon."
        description="Atur periode, kuota, dan cakupan promo dengan aturan yang konsisten."
        action={
          <button
            className="btn btn-primary"
            onClick={() =>
              open({
                code: "",
                type: "PERCENT",
                value: 20,
                max_discount: 25000,
                minimum: 50000,
                quota: 100,
                per_user_limit: 1,
                active: true,
              })
            }
          >
            <Plus size={17} /> Promo baru
          </button>
        }
      />
      {error ? (
        <ErrorBox message={error} />
      ) : loading ? (
        <Loading />
      ) : (
        <div className="panel table-panel">
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Kode promo</th>
                  <th>Diskon</th>
                  <th>Minimum / cakupan</th>
                  <th>Kuota</th>
                  <th>Periode</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data?.map((p: Data) => (
                  <tr key={p.id}>
                    <td>
                      <strong className="promo-code">{p.code}</strong>
                    </td>
                    <td>
                      <strong>
                        {p.type === "PERCENT" ? p.value + "%" : money(p.value)}
                      </strong>
                      <small>Maks. {money(p.max_discount)}</small>
                    </td>
                    <td>
                      <span>{money(p.minimum)}</span>
                      <small>{p.restaurant_name || "Semua restoran"}</small>
                    </td>
                    <td>
                      {p.used} / {p.quota}
                      <small>{p.per_user_limit}× per pelanggan</small>
                    </td>
                    <td>
                      <small>
                        {date(p.starts_at)} — {date(p.ends_at)}
                      </small>
                    </td>
                    <td>
                      <Status value={p.active ? "ACTIVE" : "SUSPENDED"} />
                    </td>
                    <td>
                      <button
                        className="icon-btn"
                        aria-label={"Ubah promo " + p.code}
                        onClick={() => open(p)}
                      >
                        <Pencil size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {editing && (
        <EntityEditor
          title={editing.id ? "Ubah promosi" : "Promosi baru"}
          initial={editing}
          fields={fields}
          onClose={() => setEditing(null)}
          onSave={async (b) => {
            await api(
              "/admin/promotions" + (editing.id ? "/" + editing.id : ""),
              editing.id ? "PATCH" : "POST",
              {
                ...b,
                starts_at: new Date(
                  b.start_date + "T00:00:00+07:00",
                ).toISOString(),
                ends_at: new Date(b.end_date + "T23:59:59+07:00").toISOString(),
              },
            );
            setEditing(null);
            await refresh();
            toast("Promosi disimpan.");
          }}
        />
      )}
    </>
  );
}
export function AdminAudit() {
  const [q, setQ] = useState(""),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState<Data | null>(null);
  const { data, loading, error } = useData(
    "/admin/audit-logs?" + new URLSearchParams({ q, page: String(page) }),
  );
  return (
    <>
      <PageTitle
        eyebrow="SETIAP PERUBAHAN, TERLACAK"
        title="Audit aktivitas."
        description="Telusuri aktor, objek, waktu, dan rincian perubahan penting."
      />
      <div className="ops-toolbar">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Cari jenis tindakan atau ID objek…"
        />
      </div>
      {error ? (
        <ErrorBox message={error} />
      ) : loading ? (
        <Loading />
      ) : (
        <>
          <div className="panel table-panel">
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Aktor</th>
                    <th>Tindakan</th>
                    <th>Objek</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.items.map((a: Data) => (
                    <tr key={a.id}>
                      <td>{date(a.created_at, true)}</td>
                      <td>{a.actor_name}</td>
                      <td>
                        <code>{a.action}</code>
                      </td>
                      <td>
                        <span>{a.entity_type}</span>
                        <small className="id-text">{a.entity_id}</small>
                      </td>
                      <td>
                        <button
                          className="table-action"
                          onClick={() => setSelected(a)}
                        >
                          Lihat perubahan
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pager
            page={page}
            total={data?.total || 0}
            size={40}
            setPage={setPage}
          />
        </>
      )}
      {selected && (
        <Modal title="Rincian audit" onClose={() => setSelected(null)} wide>
          <p>
            {selected.action} · {selected.actor_name}
          </p>
          <div className="audit-diff">
            <div>
              <h4>Sebelum</h4>
              <pre>{JSON.stringify(selected.before_data, null, 2)}</pre>
            </div>
            <div>
              <h4>Sesudah</h4>
              <pre>{JSON.stringify(selected.after_data, null, 2)}</pre>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
export function AdminJobs() {
  const { data, loading, error, refresh } = useData("/admin/jobs", 5000);
  const { data: health } = useData("/admin/health", 10000);
  const { run } = useApp();
  return (
    <>
      <PageTitle
        eyebrow="DI BALIK LAYAR, TETAP BERJALAN"
        title="Worker & kesehatan sistem."
        description="Pantau antrean, retry, dan layanan penyimpanan."
        action={
          <button
            className="btn btn-outline small"
            onClick={() => void refresh()}
          >
            <RefreshCw size={16} /> Muat ulang
          </button>
        }
      />
      <div className="health-grid">
        {[
          ["PostgreSQL", health?.database],
          ["Redis", health?.redis],
          ["Pembayaran", health?.payment_mode],
          ["Cache TTL", (health?.cache_ttl_seconds || 60) + " detik"],
        ].map(([label, value]) => (
          <div className="panel health-card" key={label}>
            <span>{label}</span>
            <strong>
              {value === "UP" ? (
                <CheckCircle2 size={18} />
              ) : value === "DEGRADED" ? (
                <AlertTriangle size={18} />
              ) : (
                <Activity size={18} />
              )}{" "}
              {value || "Memeriksa…"}
            </strong>
          </div>
        ))}
      </div>
      <div className="queue-metrics">
        {data?.metrics.map((m: Data) => (
          <div key={m.status}>
            <Status value={m.status} />
            <strong>{m.count} job</strong>
            <small>
              Maks. percobaan: {m.max_attempts} · Tunggu{" "}
              {Math.max(0, Math.round(m.max_wait_seconds))} detik
            </small>
          </div>
        ))}
      </div>
      <p className="ops-notice">
        Antrean menggunakan Redis dengan outbox PostgreSQL. Saat Redis tidak
        tersedia, worker membaca pekerjaan dari PostgreSQL. Retry maksimal 5
        kali dengan backoff eksponensial.
      </p>
      {error ? (
        <ErrorBox message={error} />
      ) : loading ? (
        <Loading />
      ) : (
        <div className="panel table-panel">
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Jenis pekerjaan</th>
                  <th>Status</th>
                  <th>Percobaan</th>
                  <th>Terakhir diperbarui</th>
                  <th>Kesalahan</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data?.items.map((j: Data) => (
                  <tr key={j.id}>
                    <td>
                      <strong>{j.job_type}</strong>
                      <small className="id-text">{j.id}</small>
                    </td>
                    <td>
                      <Status value={j.status} />
                    </td>
                    <td>{j.attempts} / 5</td>
                    <td>{date(j.completed_at || j.available_at, true)}</td>
                    <td>{j.last_error || "—"}</td>
                    <td>
                      {j.status === "DEAD" && (
                        <button
                          className="table-action"
                          onClick={() =>
                            void run(async () => {
                              await api(
                                "/admin/jobs/" + j.id + "/retry",
                                "POST",
                                {},
                              );
                              await refresh();
                            }, "Job dijadwalkan ulang.")
                          }
                        >
                          Coba lagi
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
export function AdminSettings() {
  const { data, loading, error } = useData("/admin/settings");
  return (
    <>
      <PageTitle
        eyebrow="ATUR CARA PLATFORM BEKERJA"
        title="Pengaturan operasional."
        description="Perubahan berlaku untuk checkout dan pesanan baru."
      />
      {error ? (
        <ErrorBox message={error} />
      ) : loading ? (
        <Loading />
      ) : (
        data && <SettingsForm initial={data} />
      )}
    </>
  );
}
function SettingsForm({ initial }: { initial: Data }) {
  const { toast } = useApp();
  const f = useForm(initial, async (b) => {
    await api("/admin/settings", "PATCH", b);
    toast("Pengaturan platform disimpan.");
  });
  return (
    <section className="panel settings-panel">
      <form onSubmit={f.submit}>
        <div className="form-grid">
          {[
            ["service_fee", "Biaya layanan (IDR)", 0, 100000],
            ["delivery_base", "Ongkir dasar (IDR)", 0, 100000],
            ["delivery_per_km", "Ongkir per km (IDR)", 0, 100000],
            ["tax_percent", "Pajak (%)", 0, 30],
            ["payment_minutes", "Batas pembayaran (menit)", 1, 120],
            ["restaurant_minutes", "Batas respons restoran (menit)", 1, 120],
            ["cancellation_minutes", "Batas pembatalan (menit)", 1, 120],
          ].map(([key, label, min, max]) => (
            <Field key={String(key)} label={String(label)}>
              <input
                required
                type="number"
                min={Number(min)}
                max={Number(max)}
                value={f.form[String(key)]}
                onChange={(e) => f.set(String(key), Number(e.target.value))}
              />
            </Field>
          ))}
        </div>
        <p className="muted small">
          Pelanggan hanya dapat membatalkan pada tahap menunggu pembayaran atau
          menunggu restoran. Tarif pengiriman = dasar + pembulatan ke atas jarak
          (km) × tarif per km. Pajak dikenakan pada subtotal setelah diskon.
        </p>
        {f.error && <ErrorBox message={f.error} />}
        <SaveButton busy={f.busy} />
      </form>
    </section>
  );
}
