import {
  Link,
  NavLink,
  Outlet,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  MapPin,
  ChevronDown,
  ShoppingBag,
  Bell,
  ArrowUpRight,
  UserRound,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { useState } from "react";
import { useApp } from "../context/AppContext";
import { Logo } from "./UI";
import { useData } from "../lib/useData";
export function Layout() {
  const { user, cart, logout, run } = useApp();
  const navigate = useNavigate();
  const [mobile, setMobile] = useState(false);
  const { data: notes } = useData(user ? "/notifications" : null, 15000);
  const unread = notes?.filter((n: any) => !n.read_at).length || 0;
  const loc = useLocation();
  const operational =
    loc.pathname.startsWith("/restaurant/") ||
    loc.pathname === "/restaurant" ||
    loc.pathname.startsWith("/admin");
  return (
    <>
      <div className="top-strip">
        <span>Good food, good mood.</span>
        <span>
          Dari restoran lokal, dengan sepenuh hati{" "}
          <span className="tiny-star">✳</span>
        </span>
      </div>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" aria-label="FoodOrder beranda">
            <Logo />
          </Link>
          <Link to="/profile" className="delivery-location">
            <MapPin size={19} />
            <span>
              <small>Antar ke</small>
              <strong>Kemang, Jakarta Selatan</strong>
            </span>
            <ChevronDown size={15} />
          </Link>
          <nav
            className={mobile ? "header-nav expanded" : "header-nav"}
            aria-label="Navigasi utama"
          >
            <NavLink to="/" end onClick={() => setMobile(false)}>
              Jelajahi
            </NavLink>
            <NavLink to="/orders" onClick={() => setMobile(false)}>
              Pesanan saya
            </NavLink>
            {user?.role === "ADMIN" ? (
              <NavLink to="/admin">
                Admin <ArrowUpRight size={14} />
              </NavLink>
            ) : ["MANAGER", "STAFF"].includes(user?.role) ? (
              <NavLink to="/restaurant">
                Dashboard <ArrowUpRight size={14} />
              </NavLink>
            ) : (
              <a href="/#promos">Promo</a>
            )}
          </nav>
          <div className="header-actions">
            {user && (
              <Link
                to="/notifications"
                className="icon-btn badge-anchor"
                aria-label={"Notifikasi, " + unread + " belum dibaca"}
              >
                <Bell size={21} />
                {unread > 0 && <span className="unread-dot" />}
              </Link>
            )}
            <Link to="/cart" className="cart-button" aria-label="Keranjang">
              <ShoppingBag size={19} />
              <span className="cart-text">Keranjang</span>
              <b>
                {cart.items.reduce((s: number, i: any) => s + i.quantity, 0)}
              </b>
            </Link>
            {user ? (
              <div className="account-menu">
                <button className="avatar" aria-label="Menu akun">
                  {user.name.charAt(0)}
                </button>
                <div className="account-dropdown">
                  <strong>{user.name}</strong>
                  <small>{user.email}</small>
                  <Link to="/profile">
                    <UserRound size={16} /> Profil & alamat
                  </Link>
                  <button
                    onClick={() =>
                      void run(async () => {
                        await logout();
                        navigate("/");
                      })
                    }
                  >
                    <LogOut size={16} /> Keluar
                  </button>
                </div>
              </div>
            ) : (
              <Link to="/login" className="btn btn-primary small">
                Masuk
              </Link>
            )}
            <button
              className="icon-btn mobile-menu"
              aria-label="Buka navigasi"
              onClick={() => setMobile(!mobile)}
            >
              {mobile ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main className={operational ? "operations-main" : ""}>
        <Outlet />
      </main>
      {!operational && (
        <footer className="site-footer">
          <div className="container-main footer-inner">
            <div>
              <Link to="/">
                <Logo />
              </Link>
              <p>Makanan enak. Cerita yang hangat.</p>
            </div>
            <span>
              © {new Date().getFullYear()} FoodOrder · Dibuat untuk setiap
              selera.
            </span>
            <div className="footer-links">
              <Link to="/">Jelajahi</Link>
              <Link to="/orders">Pesanan</Link>
              <Link to="/profile">Akun</Link>
            </div>
          </div>
        </footer>
      )}
    </>
  );
}
