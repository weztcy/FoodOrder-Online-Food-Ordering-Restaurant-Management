import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { api, Data, ApiError } from "../lib/api";
type AppValue = {
  user: Data | null;
  ready: boolean;
  cart: Data;
  toast: (s: string) => void;
  login: (email: string, password: string) => Promise<Data>;
  logout: () => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshUser: () => Promise<void>;
  addItem: (item: Data, replace?: boolean) => Promise<void>;
  updateItem: (id: string, b: Data) => Promise<void>;
  removeItem: (id: string) => Promise<void>;
  run: <T>(f: () => Promise<T>, message?: string) => Promise<T | undefined>;
};
const Context = createContext<AppValue>(null!);
const empty = { items: [], subtotal: 0, restaurant_id: null, restaurant: null };
function guest(): Data {
  try {
    return (
      JSON.parse(localStorage.getItem("foodorder_guest_cart") || "null") ||
      empty
    );
  } catch {
    return empty;
  }
}
export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Data | null>(null),
    [ready, setReady] = useState(false),
    [cart, setCart] = useState<Data>(guest),
    [notice, setNotice] = useState("");
  const toast = (s: string) => setNotice(s);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);
  const refreshCart = async () => setCart(await api("/cart"));
  const refreshUser = async () => {
    try {
      const u = await api("/me");
      setUser(u);
      if (u.role === "CUSTOMER") await refreshCart();
      else setCart(empty);
    } catch {
      setUser(null);
      setCart(guest());
    }
  };
  useEffect(() => {
    void refreshUser().finally(() => setReady(true));
  }, []);
  const saveGuest = (c: Data) => {
    setCart(c);
    localStorage.setItem("foodorder_guest_cart", JSON.stringify(c));
  };
  const login = async (email: string, password: string) => {
    const u = await api("/auth/login", "POST", { email, password });
    setUser(u);
    if (u.role === "CUSTOMER") {
      const g = guest();
      const remaining = [...g.items];
      while (remaining.length) {
        const i = remaining[0];
        try {
          await api("/cart/items", "POST", i);
          remaining.shift();
          saveGuest({ ...g, items: remaining });
        } catch {
          toast(
            "Keranjang tamu tersimpan di perangkat. Selesaikan keranjang akun sebelum menambahkannya.",
          );
          break;
        }
      }
      if (!remaining.length) localStorage.removeItem("foodorder_guest_cart");
      await refreshCart();
    } else setCart(empty);
    return u;
  };
  const logout = async () => {
    await api("/auth/logout", "POST", {});
    setUser(null);
    setCart(guest());
  };
  const addItem = async (item: Data, replace = false) => {
    if (user && user.role !== "CUSTOMER")
      throw new Error("Gunakan akun pelanggan untuk memesan.");
    if (user) {
      try {
        setCart(await api("/cart/items", "POST", { ...item, replace }));
      } catch (e) {
        if (
          e instanceof ApiError &&
          e.code === "CART_RESTAURANT_CONFLICT" &&
          window.confirm(
            "Keranjang berisi menu restoran lain. Ganti dengan pesanan ini?",
          )
        )
          setCart(await api("/cart/items", "POST", { ...item, replace: true }));
        else throw e;
      }
    } else {
      if (
        cart.restaurant_id &&
        cart.restaurant_id !== item.restaurant_id &&
        !replace
      ) {
        if (!window.confirm("Ganti isi keranjang dengan menu restoran ini?"))
          return;
        replace = true;
      }
      const items = [
        ...(replace ? [] : cart.items),
        {
          ...item,
          id: crypto.randomUUID(),
          line_total: item.unit_price * item.quantity,
          valid: true,
        },
      ];
      saveGuest({
        items,
        restaurant_id: item.restaurant_id,
        restaurant: { id: item.restaurant_id, name: item.restaurant_name },
        subtotal: items.reduce((s: number, i: Data) => s + i.line_total, 0),
      });
    }
    toast("Menu ditambahkan ke keranjang.");
  };
  const updateItem = async (id: string, b: Data) => {
    if (user) setCart(await api("/cart/items/" + id, "PATCH", b));
    else {
      const items = cart.items.map((i: Data) =>
        i.id === id ? { ...i, ...b, line_total: i.unit_price * b.quantity } : i,
      );
      saveGuest({
        ...cart,
        items,
        subtotal: items.reduce((s: number, i: Data) => s + i.line_total, 0),
      });
    }
  };
  const removeItem = async (id: string) => {
    if (user) setCart(await api("/cart/items/" + id, "DELETE"));
    else {
      const items =
        id === "all" ? [] : cart.items.filter((i: Data) => i.id !== id);
      saveGuest(
        items.length
          ? {
              ...cart,
              items,
              subtotal: items.reduce(
                (s: number, i: Data) => s + i.line_total,
                0,
              ),
            }
          : empty,
      );
    }
  };
  async function run<T>(
    f: () => Promise<T>,
    message?: string,
  ): Promise<T | undefined> {
    try {
      const v = await f();
      if (message) toast(message);
      return v;
    } catch (e) {
      toast((e as Error).message);
      return undefined;
    }
  }
  return (
    <Context.Provider
      value={{
        user,
        ready,
        cart,
        toast,
        login,
        logout,
        refreshCart,
        refreshUser,
        addItem,
        updateItem,
        removeItem,
        run,
      }}
    >
      {children}
      {notice && (
        <div className="toast-notice" role="status">
          <span>{notice}</span>
          <button
            aria-label="Tutup pemberitahuan"
            onClick={() => setNotice("")}
          >
            ×
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
export const useApp = () => useContext(Context);
