import { useState } from "react";
import { Plus, Pencil, Trash2, Store, ArrowUpRight } from "lucide-react";
import { Data, api, money, labels } from "../../lib/api";
import { useData } from "../../lib/useData";
import { useApp } from "../../context/AppContext";
import {
  PageTitle,
  Loading,
  ErrorBox,
  Empty,
  Status,
  SearchInput,
} from "../../components/UI";
import { EntityEditor, FormField } from "../operations/Shared";
export const restaurantFields = (categories: Data[]): FormField[] => [
  { key: "name", label: "Nama restoran" },
  {
    key: "category",
    label: "Jenis masakan",
    type: "select",
    options: categories.map((c) => ({ value: c.name, label: c.name })),
  },
  { key: "description", label: "Cerita restoran", type: "textarea" },
  { key: "address", label: "Alamat lengkap", type: "textarea" },
  { key: "area", label: "Area layanan" },
  {
    key: "image",
    label: "Foto restoran",
    hint: "Pilih /images/nasi.jpg atau URL foto Unsplash.",
  },
  { key: "opening_hours", label: "Jam operasional" },
  { key: "is_open", label: "Buka untuk pesanan", type: "checkbox" },
  {
    key: "price_level",
    label: "Kisaran harga",
    type: "select",
    options: [
      { value: "1", label: "Rp 15–35rb" },
      { value: "2", label: "Rp 35–65rb" },
      { value: "3", label: "Rp 65rb+" },
    ],
  },
  {
    key: "eta",
    label: "Estimasi penyiapan (menit)",
    type: "number",
    min: 5,
    max: 180,
  },
  {
    key: "radius_km",
    label: "Radius pengiriman (km)",
    type: "number",
    min: 1,
    max: 50,
  },
  { key: "latitude", label: "Lintang", type: "number", min: -90, max: 90 },
  { key: "longitude", label: "Bujur", type: "number", min: -180, max: 180 },
];
export function RestaurantProfile() {
  const { data, loading, error, refresh } = useData("/restaurant/profile");
  const { data: cats } = useData("/categories");
  const [editing, setEditing] = useState(false);
  const { toast } = useApp();
  return (
    <>
      <PageTitle
        eyebrow="WAJAH RESTORANMU"
        title="Cerita dari dapur."
        description="Bantu pelanggan mengenal restoranmu lebih dekat."
        action={
          <button
            className="btn btn-primary"
            onClick={() => setEditing(true)}
            disabled={!data}
          >
            <Pencil size={16} /> Ubah profil
          </button>
        }
      />
      {error ? (
        <ErrorBox message={error} />
      ) : loading ? (
        <Loading />
      ) : (
        data && (
          <div className="panel restaurant-profile-view">
            <img src={data.image} alt={data.name} />
            <div>
              <Status value={data.status} />
              <h2>{data.name}</h2>
              <p>{data.description}</p>
              <dl>
                <dt>Jenis masakan</dt>
                <dd>{data.category}</dd>
                <dt>Alamat</dt>
                <dd>{data.address}</dd>
                <dt>Jam buka</dt>
                <dd>{data.opening_hours}</dd>
                <dt>Pengiriman</dt>
                <dd>
                  Radius {data.radius_km} km · {data.area}
                </dd>
                <dt>Status operasional</dt>
                <dd>{data.is_open ? "Menerima pesanan" : "Tutup sementara"}</dd>
              </dl>
            </div>
          </div>
        )
      )}
      {editing && data && (
        <EntityEditor
          title="Ubah profil restoran"
          initial={data}
          fields={restaurantFields(cats || [])}
          onClose={() => setEditing(false)}
          onSave={async (b) => {
            await api("/restaurant/profile", "PATCH", {
              ...b,
              price_level: Number(b.price_level),
            });
            setEditing(false);
            await refresh();
            toast("Profil restoran diperbarui.");
          }}
        />
      )}
    </>
  );
}
export function MenuManagement() {
  const { user, run, toast } = useApp();
  const manager = user?.role === "MANAGER";
  const { data, loading, error, refresh } = useData("/restaurant/menu-items");
  const { data: cats } = useData("/restaurant/categories");
  const [q, setQ] = useState(""),
    [editing, setEditing] = useState<Data | null>(null);
  const fields: FormField[] = [
    { key: "name", label: "Nama menu" },
    {
      key: "category_id",
      label: "Kategori",
      type: "select",
      options:
        cats
          ?.filter((c: Data) => c.active)
          .map((c: Data) => ({ value: c.id, label: c.name })) || [],
    },
    { key: "description", label: "Deskripsi menu", type: "textarea" },
    {
      key: "price",
      label: "Harga dasar (IDR)",
      type: "number",
      min: 1000,
      max: 10000000,
    },
    {
      key: "image",
      label: "Foto menu",
      hint: "/images/nasi.jpg atau URL images.unsplash.com",
    },
    { key: "available", label: "Tersedia untuk dipesan", type: "checkbox" },
    { key: "popular", label: "Menu favorit", type: "checkbox" },
  ];
  return (
    <>
      <PageTitle
        eyebrow="RACIK PILIHAN TERBAIK"
        title="Menu dari dapurmu."
        description={
          manager
            ? "Atur menu, harga, varian, dan ketersediaan."
            : "Perbarui ketersediaan menu agar pelanggan selalu mendapat informasi tepat."
        }
        action={
          manager && (
            <button
              className="btn btn-primary"
              onClick={() =>
                setEditing({
                  name: "",
                  description: "",
                  category_id: cats?.find((c: Data) => c.active)?.id || "",
                  price: 25000,
                  image: "/images/nasi.jpg",
                  available: true,
                  popular: false,
                  variants: [],
                  addons: [],
                })
              }
            >
              <Plus size={17} /> Tambah menu
            </button>
          )
        }
      />
      <div className="ops-toolbar">
        <SearchInput value={q} onChange={setQ} placeholder="Cari nama menu…" />
        <span className="muted small">{data?.length || 0} menu</span>
      </div>
      {error ? (
        <ErrorBox message={error} />
      ) : loading ? (
        <Loading />
      ) : data?.length ? (
        <div className="managed-menu-grid">
          {data
            .filter((i: Data) => i.name.toLowerCase().includes(q.toLowerCase()))
            .map((i: Data) => (
              <article key={i.id} className="panel managed-menu">
                <img src={i.image} alt={i.name} />
                <div className="managed-menu-body">
                  <small>{i.category_name}</small>
                  <h3>{i.name}</h3>
                  <p>{i.description}</p>
                  <strong>{money(i.price)}</strong>
                  <span className="small muted">
                    {i.variants.length} varian · {i.addons.length} add-on
                  </span>
                  <div className="managed-menu-actions">
                    <label className="switch">
                      <input
                        type="checkbox"
                        checked={i.available}
                        onChange={() =>
                          void run(async () => {
                            await api(
                              "/restaurant/menu-items/" +
                                i.id +
                                "/availability",
                              "PATCH",
                              { available: !i.available },
                            );
                            await refresh();
                          }, "Ketersediaan diperbarui.")
                        }
                      />
                      <span />
                      {i.available ? "Tersedia" : "Habis"}
                    </label>
                    {manager && (
                      <div>
                        <button
                          className="icon-btn"
                          aria-label={"Ubah " + i.name}
                          onClick={() => setEditing(i)}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          className="icon-btn danger"
                          aria-label={"Arsipkan " + i.name}
                          onClick={() => {
                            if (confirm("Arsipkan menu " + i.name + "?"))
                              void run(async () => {
                                await api(
                                  "/restaurant/menu-items/" + i.id,
                                  "DELETE",
                                );
                                await refresh();
                              }, "Menu diarsipkan.");
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
        </div>
      ) : (
        <Empty title="Mulai dengan menu pertamamu" />
      )}
      {editing && (
        <EntityEditor
          title={editing.id ? "Ubah menu" : "Menu baru"}
          initial={editing}
          fields={fields}
          onClose={() => setEditing(null)}
          onSave={async (b) => {
            await api(
              "/restaurant/menu-items" + (editing.id ? "/" + editing.id : ""),
              editing.id ? "PATCH" : "POST",
              b,
            );
            setEditing(null);
            await refresh();
            toast("Menu berhasil disimpan.");
          }}
        >
          {(form, set) => (
            <>
              <OptionsEditor
                title="Pilihan porsi / varian"
                value={form.variants}
                set={(v) => set("variants", v)}
              />
              <OptionsEditor
                title="Tambahan / add-on"
                value={form.addons}
                set={(v) => set("addons", v)}
              />
            </>
          )}
        </EntityEditor>
      )}
    </>
  );
}
function OptionsEditor({
  title,
  value,
  set,
}: {
  title: string;
  value: Data[];
  set: (v: Data[]) => void;
}) {
  const change = (i: number, key: string, v: unknown) =>
    set(value.map((o, n) => (n === i ? { ...o, [key]: v } : o)));
  return (
    <fieldset className="options-editor">
      <legend>{title}</legend>
      <small className="muted">
        Jika varian tersedia, pelanggan wajib memilih satu. Add-on bersifat
        opsional.
      </small>
      {value.map((o, i) => (
        <div className="option-edit-row" key={o.id}>
          <input
            aria-label={"Nama opsi " + (i + 1)}
            placeholder="Nama pilihan"
            required
            maxLength={100}
            value={o.name}
            onChange={(e) => change(i, "name", e.target.value)}
          />
          <input
            aria-label={"Harga tambahan " + (i + 1)}
            placeholder="Harga tambahan"
            type="number"
            required
            min={0}
            max={1000000}
            value={o.price}
            onChange={(e) => change(i, "price", Number(e.target.value))}
          />
          <label>
            <input
              type="checkbox"
              checked={o.active !== false}
              onChange={(e) => change(i, "active", e.target.checked)}
            />{" "}
            Aktif
          </label>
          <button
            className="icon-btn danger"
            type="button"
            aria-label="Hapus pilihan"
            onClick={() => set(value.filter((_, n) => n !== i))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <button
        className="text-button"
        type="button"
        disabled={value.length >= 20}
        onClick={() =>
          set([
            ...value,
            { id: crypto.randomUUID(), name: "", price: 0, active: true },
          ])
        }
      >
        <Plus size={15} /> Tambah pilihan
      </button>
    </fieldset>
  );
}
export function CategoryManagement({ admin = false }: { admin?: boolean }) {
  const base = admin ? "/admin/categories" : "/restaurant/categories";
  const { data, loading, error, refresh } = useData(base);
  const [editing, setEditing] = useState<Data | null>(null);
  const { toast } = useApp();
  const fields: FormField[] = [
    { key: "name", label: "Nama kategori" },
    ...(admin ? [{ key: "emoji", label: "Ikon (emoji)" }] : []),
    {
      key: "sort_order",
      label: "Urutan tampil",
      type: "number",
      min: 0,
      max: 1000,
    },
    { key: "active", label: "Aktif ditampilkan", type: "checkbox" },
  ];
  return (
    <>
      <PageTitle
        eyebrow={admin ? "RAGAM RASA PLATFORM" : "MENU YANG MUDAH DITEMUKAN"}
        title={admin ? "Kategori makanan." : "Kategori menumu."}
        description="Atur kategori dan urutan tampil. Nonaktifkan kategori tanpa mengubah riwayat pesanan."
        action={
          <button
            className="btn btn-primary"
            onClick={() =>
              setEditing({
                name: "",
                emoji: "🍽️",
                sort_order: data?.length || 0,
                active: true,
              })
            }
          >
            <Plus size={16} /> Kategori baru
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
                  <th>Urutan</th>
                  <th>Kategori</th>
                  <th>Status</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {data?.map((c: Data) => (
                  <tr key={c.id}>
                    <td>{c.sort_order}</td>
                    <td>
                      <strong>
                        {c.emoji} {c.name}
                      </strong>
                    </td>
                    <td>
                      <Status value={c.active ? "ACTIVE" : "SUSPENDED"} />
                    </td>
                    <td>
                      <button
                        className="table-action"
                        onClick={() => setEditing(c)}
                      >
                        <Pencil size={14} /> Ubah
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
          title={editing.id ? "Ubah kategori" : "Kategori baru"}
          initial={editing}
          fields={fields}
          onClose={() => setEditing(null)}
          onSave={async (b) => {
            await api(
              base + (editing.id ? "/" + editing.id : ""),
              editing.id ? "PATCH" : "POST",
              b,
            );
            setEditing(null);
            await refresh();
            toast("Kategori disimpan.");
          }}
        />
      )}
    </>
  );
}
export function StaffManagement() {
  const { data, loading, error, refresh } = useData("/restaurant/staff");
  const [editing, setEditing] = useState<Data | null>(null);
  const { user, toast } = useApp();
  const fields: FormField[] = [
    ...(!editing?.id
      ? [
          { key: "name", label: "Nama lengkap" },
          { key: "email", label: "Email", type: "email" },
          { key: "phone", label: "Nomor telepon" },
          { key: "password", label: "Kata sandi awal", type: "password" },
        ]
      : []),
    {
      key: "role",
      label: "Peran",
      type: "select",
      options: [
        { value: "STAFF", label: "Staf operasional" },
        { value: "MANAGER", label: "Manajer restoran" },
      ],
    },
    ...(editing?.id
      ? [
          {
            key: "status",
            label: "Status akun",
            type: "select",
            options: [
              { value: "ACTIVE", label: "Aktif" },
              { value: "SUSPENDED", label: "Nonaktif" },
            ],
          },
        ]
      : []),
  ];
  return (
    <>
      <PageTitle
        eyebrow="ORANG-ORANG DI BALIK RASA"
        title="Tim restoran."
        description="Undang staf dan atur akses operasional restoranmu."
        action={
          <button
            className="btn btn-primary"
            onClick={() =>
              setEditing({
                name: "",
                email: "",
                phone: "",
                password: "",
                role: "STAFF",
              })
            }
          >
            <Plus size={17} /> Tambah anggota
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
                  <th>Anggota</th>
                  <th>Kontak</th>
                  <th>Peran</th>
                  <th>Status</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {data?.map((s: Data) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.name}</strong>
                    </td>
                    <td>
                      <span>{s.email}</span>
                      <small>{s.phone}</small>
                    </td>
                    <td>{labels[s.role]}</td>
                    <td>
                      <Status value={s.status} />
                    </td>
                    <td>
                      {s.id !== user?.id ? (
                        <button
                          className="table-action"
                          onClick={() => setEditing(s)}
                        >
                          Atur akses
                        </button>
                      ) : (
                        <small>Akun Anda</small>
                      )}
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
          title={editing.id ? "Atur akses " + editing.name : "Anggota tim baru"}
          initial={editing}
          fields={fields}
          onClose={() => setEditing(null)}
          onSave={async (b) => {
            await api(
              "/restaurant/staff" + (editing.id ? "/" + editing.id : ""),
              editing.id ? "PATCH" : "POST",
              b,
            );
            setEditing(null);
            await refresh();
            toast("Data anggota disimpan.");
          }}
        />
      )}
    </>
  );
}
