import { useState } from "react";
import {
  MapPin,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  Bell,
  ArrowRight,
} from "lucide-react";
import { Link } from "react-router-dom";
import { api, Data, date } from "../lib/api";
import { useData } from "../lib/useData";
import { useApp } from "../context/AppContext";
import {
  PageTitle,
  Field,
  Modal,
  ErrorBox,
  SaveButton,
  useForm,
  Empty,
  Loading,
} from "../components/UI";
export function Profile() {
  const { user, refreshUser, run, toast } = useApp();
  const { data: addresses, refresh } = useData(
    user?.role === "CUSTOMER" ? "/addresses" : null,
  );
  const [editing, setEditing] = useState<Data | null>(null),
    [verify, setVerify] = useState("");
  const f = useForm(
    { name: user?.name || "", phone: user?.phone || "" },
    async (b) => {
      await api("/me", "PATCH", b);
      await refreshUser();
      toast("Profilmu sudah diperbarui.");
    },
  );
  return (
    <div className="container-main page-space">
      <PageTitle
        eyebrow="RUANG KECIL UNTUKMU"
        title="Profil & alamat."
        description="Biar setiap pesanan sampai ke tempat yang tepat."
      />
      <div className="profile-layout">
        <section className="panel">
          <div className="profile-heading">
            <span className="avatar large-avatar">{user?.name[0]}</span>
            <div>
              <h3>{user?.name}</h3>
              <p>{user?.email}</p>
            </div>
          </div>
          <form onSubmit={f.submit}>
            <Field label="Nama lengkap">
              <input
                required
                minLength={2}
                maxLength={100}
                value={f.form.name}
                onChange={(e) => f.set("name", e.target.value)}
              />
            </Field>
            <Field label="Nomor telepon">
              <input
                required
                pattern="[+0-9 -]{9,20}"
                value={f.form.phone}
                onChange={(e) => f.set("phone", e.target.value)}
              />
            </Field>
            <Field label="Email">
              <input value={user?.email || ""} disabled />
            </Field>
            {f.error && <ErrorBox message={f.error} />}
            <SaveButton busy={f.busy} />
          </form>
          <div className="verification-box">
            {user?.verified ? (
              <span className="green">
                <CheckCircle2 size={17} /> Email terverifikasi
              </span>
            ) : (
              <>
                <p>Email belum diverifikasi.</p>
                {verify ? (
                  <>
                    <small>Demo token: {verify}</small>
                    <button
                      className="text-button"
                      onClick={() =>
                        void run(async () => {
                          await api("/auth/verify", "POST", { token: verify });
                          await refreshUser();
                          setVerify("");
                        }, "Email terverifikasi.")
                      }
                    >
                      Verifikasi token ini
                    </button>
                  </>
                ) : (
                  <button
                    className="text-button"
                    onClick={() =>
                      void run(async () => {
                        const r = await api("/auth/verification", "POST", {});
                        setVerify(r.demo_token);
                      })
                    }
                  >
                    Siapkan verifikasi demo
                  </button>
                )}
              </>
            )}
          </div>
        </section>
        {user?.role === "CUSTOMER" && (
          <section>
            <div className="section-heading">
              <h2>Tempat favoritmu</h2>
              <button
                className="btn btn-primary small"
                onClick={() =>
                  setEditing({
                    label: "Rumah",
                    recipient: user.name,
                    phone: user.phone,
                    address: "",
                    notes: "",
                    area: "Jakarta Selatan",
                    latitude: -6.257,
                    longitude: 106.811,
                    is_default: false,
                  })
                }
              >
                <Plus size={16} /> Tambah alamat
              </button>
            </div>
            <div className="address-list">
              {addresses?.length ? (
                addresses.map((a: Data) => (
                  <article className="panel address-card" key={a.id}>
                    <div>
                      <span className="address-icon">
                        <MapPin size={22} />
                      </span>
                      <h3>
                        {a.label}{" "}
                        {a.is_default && (
                          <span className="subtle-tag">Utama</span>
                        )}
                      </h3>
                      <div className="address-card-actions">
                        <button
                          className="icon-btn"
                          aria-label={"Ubah alamat " + a.label}
                          onClick={() => setEditing(a)}
                        >
                          <Pencil size={17} />
                        </button>
                        <button
                          className="icon-btn danger"
                          aria-label={"Hapus alamat " + a.label}
                          onClick={() => {
                            if (confirm("Hapus alamat " + a.label + "?"))
                              void run(async () => {
                                await api("/addresses/" + a.id, "DELETE");
                                await refresh();
                              }, "Alamat dihapus.");
                          }}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </div>
                    <strong>
                      {a.recipient} · {a.phone}
                    </strong>
                    <p>{a.address}</p>
                    <small>{a.notes}</small>
                  </article>
                ))
              ) : (
                <Empty
                  title="Belum ada alamat"
                  description="Tambahkan rumah atau kantor untuk mempercepat checkout."
                />
              )}
            </div>
          </section>
        )}
      </div>
      {editing && (
        <AddressModal
          initial={editing}
          onClose={() => setEditing(null)}
          done={async () => {
            setEditing(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}
function AddressModal({
  initial,
  onClose,
  done,
}: {
  initial: Data;
  onClose: () => void;
  done: () => Promise<void>;
}) {
  const f = useForm(initial, async (b) => {
    await api(
      "/addresses" + (initial.id ? "/" + initial.id : ""),
      initial.id ? "PATCH" : "POST",
      b,
    );
    await done();
  });
  return (
    <Modal
      title={initial.id ? "Ubah alamat" : "Tambah alamat"}
      onClose={onClose}
    >
      <form onSubmit={f.submit}>
        <div className="form-grid">
          <Field label="Label alamat">
            <input
              required
              minLength={2}
              maxLength={50}
              value={f.form.label}
              onChange={(e) => f.set("label", e.target.value)}
            />
          </Field>
          <Field label="Penerima">
            <input
              required
              minLength={2}
              maxLength={100}
              value={f.form.recipient}
              onChange={(e) => f.set("recipient", e.target.value)}
            />
          </Field>
        </div>
        <Field label="Nomor telepon">
          <input
            required
            pattern="[+0-9 -]{9,20}"
            value={f.form.phone}
            onChange={(e) => f.set("phone", e.target.value)}
          />
        </Field>
        <Field label="Alamat lengkap">
          <textarea
            required
            minLength={8}
            maxLength={500}
            value={f.form.address}
            onChange={(e) => f.set("address", e.target.value)}
            placeholder="Jalan, nomor rumah, kelurahan, kecamatan"
          />
        </Field>
        <Field label="Area">
          <select
            value={f.form.area}
            onChange={(e) => f.set("area", e.target.value)}
          >
            {[
              "Jakarta Selatan",
              "Jakarta Pusat",
              "Jakarta Barat",
              "Jakarta Timur",
              "Jakarta Utara",
              "Tangerang",
              "Bekasi",
              "Depok",
            ].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </Field>
        <Field label="Catatan pengiriman">
          <input
            maxLength={300}
            value={f.form.notes}
            onChange={(e) => f.set("notes", e.target.value)}
            placeholder="Patokan rumah, nomor lantai, atau instruksi lainnya"
          />
        </Field>
        <div className="form-grid">
          <Field
            label="Lintang"
            hint="Digunakan untuk memeriksa radius pengiriman."
          >
            <input
              type="number"
              required
              step="any"
              min={-90}
              max={90}
              value={f.form.latitude}
              onChange={(e) => f.set("latitude", Number(e.target.value))}
            />
          </Field>
          <Field label="Bujur">
            <input
              type="number"
              required
              step="any"
              min={-180}
              max={180}
              value={f.form.longitude}
              onChange={(e) => f.set("longitude", Number(e.target.value))}
            />
          </Field>
        </div>
        <button
          className="text-button mb-3"
          type="button"
          onClick={() => {
            if (navigator.geolocation)
              navigator.geolocation.getCurrentPosition(
                (p) => {
                  f.set("latitude", p.coords.latitude);
                  f.set("longitude", p.coords.longitude);
                },
                () =>
                  f.set(
                    "notes",
                    "Lokasi perangkat tidak tersedia. Isi koordinat secara manual.",
                  ),
              );
          }}
        >
          <MapPin size={15} /> Gunakan lokasi perangkat
        </button>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={f.form.is_default}
            onChange={(e) => f.set("is_default", e.target.checked)}
          />{" "}
          Jadikan alamat utama
        </label>
        {f.error && <ErrorBox message={f.error} />}
        <SaveButton busy={f.busy} label="Simpan alamat" />
      </form>
    </Modal>
  );
}
export function Notifications() {
  const { data, loading, error, refresh } = useData("/notifications", 6000);
  const { run } = useApp();
  return (
    <div className="container-main page-space narrow-page">
      <PageTitle
        eyebrow="KABAR DARI DAPUR"
        title="Notifikasimu."
        description="Pembaruan kecil, supaya kamu tidak perlu menebak."
        action={
          <button
            className="btn btn-outline small"
            onClick={() =>
              void run(async () => {
                await api("/notifications/all/read", "PATCH", {});
                await refresh();
              })
            }
          >
            <CheckCircle2 size={16} /> Tandai semua dibaca
          </button>
        }
      />
      {error ? (
        <ErrorBox message={error} />
      ) : loading ? (
        <Loading />
      ) : data?.length ? (
        <div className="notifications-list">
          {data.map((n: Data) => (
            <article
              key={n.id}
              className={
                "panel notification-card " + (!n.read_at ? "unread" : "")
              }
            >
              <span className="notification-icon">
                <Bell size={21} />
              </span>
              <div>
                <strong>{n.title}</strong>
                <p>{n.message}</p>
                <small>{date(n.created_at, true)}</small>
                <div className="notification-actions">
                  {n.order_id && (
                    <Link to={"/orders/" + n.order_id} className="text-button">
                      Lihat pesanan <ArrowRight size={14} />
                    </Link>
                  )}
                  {!n.read_at && (
                    <button
                      className="text-button"
                      onClick={() =>
                        void run(async () => {
                          await api(
                            "/notifications/" + n.id + "/read",
                            "PATCH",
                            {},
                          );
                          await refresh();
                        })
                      }
                    >
                      Tandai dibaca
                    </button>
                  )}
                </div>
              </div>
              {!n.read_at && <span className="live-dot" />}
            </article>
          ))}
        </div>
      ) : (
        <Empty
          title="Belum ada kabar baru"
          description="Notifikasi pesanan akan muncul di sini."
        />
      )}
    </div>
  );
}
