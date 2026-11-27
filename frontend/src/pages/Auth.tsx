import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, UtensilsCrossed } from "lucide-react";
import { api, Data } from "../lib/api";
import { useApp } from "../context/AppContext";
import { useForm, Field, ErrorBox, SaveButton } from "../components/UI";
export function AuthPage({
  mode = "login",
}: {
  mode?: "login" | "register" | "forgot" | "reset";
}) {
  const { login, refreshUser } = useApp();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [show, setShow] = useState(false),
    [success, setSuccess] = useState(""),
    [token, setToken] = useState("");
  const f = useForm(
    {
      name: "",
      email: "",
      phone: "",
      password: "",
      token: params.get("token") || "",
    },
    async (b) => {
      if (mode === "login") {
        const u = await login(b.email, b.password);
        const next = params.get("next");
        nav(
          next?.startsWith("/") && !next.startsWith("//")
            ? next
            : u.role === "ADMIN"
              ? "/admin"
              : ["MANAGER", "STAFF"].includes(u.role)
                ? "/restaurant"
                : "/",
        );
      } else if (mode === "register") {
        await api("/auth/register", "POST", b);
        await refreshUser();
        nav("/profile");
      } else if (mode === "forgot") {
        const r = await api("/auth/forgot-password", "POST", {
          email: b.email,
        });
        setSuccess(r.message);
        setToken(r.demo_token || "");
      } else {
        await api("/auth/reset-password", "POST", b);
        setSuccess("Kata sandi diperbarui. Silakan masuk kembali.");
      }
    },
  );
  const titles = {
    login: "Senang kamu kembali.",
    register: "Mulai cerita enakmu.",
    forgot: "Lupa kata sandi?",
    reset: "Buat kata sandi baru.",
  };
  return (
    <div className="auth-page container-main">
      <section className="auth-story">
        <span className="eyebrow">MAKAN ENAK DIMULAI DI SINI</span>
        <h1>
          Selera boleh beda.
          <br />
          Senangnya <em>sama.</em>
        </h1>
        <div className="auth-photo">
          <img
            src="/images/nasi.jpg"
            alt="Pilihan makanan hangat dari dapur lokal"
          />
          <span>
            Made with love.
            <br />
            Delivered with care.
          </span>
        </div>
        <p>Restoran lokal favoritmu, hanya beberapa klik dari meja makan.</p>
      </section>
      <section className="auth-form">
        <span className="auth-icon">
          <UtensilsCrossed size={25} />
        </span>
        <h2>{titles[mode]}</h2>
        <p>
          {mode === "login"
            ? "Masuk untuk memesan dan melanjutkan ceritamu."
            : mode === "register"
              ? "Daftar sekali, temukan banyak rasa."
              : "Kami bantu kamu kembali ke akunmu."}
        </p>
        {success ? (
          <div className="success-box">
            <p>{success}</p>
            {token && (
              <>
                <small>Mode demo: token pemulihan ditampilkan di sini.</small>
                <Link
                  className="btn btn-primary"
                  to={"/reset-password?token=" + encodeURIComponent(token)}
                >
                  Atur ulang kata sandi <ArrowRight size={17} />
                </Link>
              </>
            )}
            {mode === "reset" && (
              <Link to="/login" className="btn btn-primary">
                Masuk sekarang
              </Link>
            )}
          </div>
        ) : (
          <form onSubmit={f.submit}>
            {mode === "register" && (
              <Field label="Nama lengkap">
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  value={f.form.name}
                  onChange={(e) => f.set("name", e.target.value)}
                  placeholder="Nama yang ingin kami sapa"
                />
              </Field>
            )}
            {mode !== "reset" && (
              <Field
                label={mode === "login" ? "Email atau nomor telepon" : "Email"}
              >
                <input
                  required
                  type={mode === "login" ? "text" : "email"}
                  autoComplete="username"
                  value={f.form.email}
                  onChange={(e) => f.set("email", e.target.value)}
                  placeholder="kamu@email.com"
                />
              </Field>
            )}
            {mode === "register" && (
              <Field label="Nomor telepon">
                <input
                  required
                  pattern="[+0-9 -]{9,20}"
                  autoComplete="tel"
                  value={f.form.phone}
                  onChange={(e) => f.set("phone", e.target.value)}
                  placeholder="08xxxxxxxxxx"
                />
              </Field>
            )}
            {mode === "reset" && (
              <Field label="Token pemulihan">
                <input
                  required
                  value={f.form.token}
                  onChange={(e) => f.set("token", e.target.value)}
                />
              </Field>
            )}
            {mode !== "forgot" && (
              <Field
                label="Kata sandi"
                hint={
                  mode === "register" || mode === "reset"
                    ? "Minimal 8 karakter."
                    : undefined
                }
              >
                <div className="password-input">
                  <input
                    type={show ? "text" : "password"}
                    required
                    minLength={mode === "login" ? 1 : 8}
                    maxLength={72}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    value={f.form.password}
                    onChange={(e) => f.set("password", e.target.value)}
                    placeholder="Kata sandimu"
                  />
                  <button
                    aria-label={
                      show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
                    }
                    type="button"
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </Field>
            )}
            {mode === "login" && (
              <div className="forgot-link">
                <Link to="/forgot-password">Lupa kata sandi?</Link>
              </div>
            )}
            {f.error && <ErrorBox message={f.error} />}
            <SaveButton
              busy={f.busy}
              label={
                mode === "login"
                  ? "Masuk ke FoodOrder"
                  : mode === "register"
                    ? "Buat akun"
                    : mode === "forgot"
                      ? "Siapkan pemulihan"
                      : "Simpan kata sandi"
              }
            />
          </form>
        )}
        {mode === "login" ? (
          <>
            <p className="auth-switch">
              Belum punya akun? <Link to="/register">Daftar di sini</Link>
            </p>
            <div className="demo-logins">
              <span>COBA AKUN DEMO</span>
              <div>
                {[
                  ["customer", "Pelanggan"],
                  ["manager", "Manajer"],
                  ["staff", "Staf"],
                  ["admin", "Admin"],
                ].map(([id, label]) => (
                  <button
                    type="button"
                    key={id}
                    onClick={() => {
                      f.set("email", id + "@foodorder.test");
                      f.set("password", "FoodOrder123!");
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <small>
                Pilih peran, lalu klik Masuk. Semua data bersifat contoh.
              </small>
            </div>
          </>
        ) : (
          <p className="auth-switch">
            Sudah punya akun? <Link to="/login">Masuk</Link>
          </p>
        )}
      </section>
    </div>
  );
}
