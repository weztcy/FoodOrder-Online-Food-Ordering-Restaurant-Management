import {
  useEffect,
  ReactNode,
  Component,
  ErrorInfo,
  lazy,
  Suspense,
} from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  Link,
} from "react-router-dom";
import { AppProvider, useApp } from "./context/AppContext";
import { Layout } from "./components/Layout";
import { Loading, Empty } from "./components/UI";
import { Discover } from "./pages/Discover";
import { Restaurant } from "./pages/Restaurant";
import { Cart, Checkout } from "./pages/Checkout";
import { Orders, OrderDetail } from "./pages/Orders";
import { AuthPage } from "./pages/Auth";
import { Profile, Notifications } from "./pages/Profile";
const OpsLayout = lazy(() =>
  import("./features/operations/Shared").then((m) => ({
    default: m.OpsLayout,
  })),
);
const ReportPage = lazy(() =>
  import("./features/operations/Shared").then((m) => ({
    default: m.ReportPage,
  })),
);
const OperationsOrders = lazy(() =>
  import("./features/operations/Shared").then((m) => ({
    default: m.OperationsOrders,
  })),
);
const RestaurantProfile = lazy(() =>
  import("./features/restaurant/Management").then((m) => ({
    default: m.RestaurantProfile,
  })),
);
const MenuManagement = lazy(() =>
  import("./features/restaurant/Management").then((m) => ({
    default: m.MenuManagement,
  })),
);
const CategoryManagement = lazy(() =>
  import("./features/restaurant/Management").then((m) => ({
    default: m.CategoryManagement,
  })),
);
const StaffManagement = lazy(() =>
  import("./features/restaurant/Management").then((m) => ({
    default: m.StaffManagement,
  })),
);
const AdminRestaurants = lazy(() =>
  import("./features/admin/Management").then((m) => ({
    default: m.AdminRestaurants,
  })),
);
const AdminUsers = lazy(() =>
  import("./features/admin/Management").then((m) => ({
    default: m.AdminUsers,
  })),
);
const AdminPromotions = lazy(() =>
  import("./features/admin/Management").then((m) => ({
    default: m.AdminPromotions,
  })),
);
const AdminAudit = lazy(() =>
  import("./features/admin/Management").then((m) => ({
    default: m.AdminAudit,
  })),
);
const AdminJobs = lazy(() =>
  import("./features/admin/Management").then((m) => ({ default: m.AdminJobs })),
);
const AdminSettings = lazy(() =>
  import("./features/admin/Management").then((m) => ({
    default: m.AdminSettings,
  })),
);
function Gate({ roles, children }: { roles?: string[]; children: ReactNode }) {
  const { user, ready } = useApp();
  const loc = useLocation();
  if (!ready) return <Loading />;
  if (!user)
    return (
      <Navigate
        to={"/login?next=" + encodeURIComponent(loc.pathname)}
        replace
      />
    );
  if (roles && !roles.includes(user.role))
    return (
      <div className="container-main page-space">
        <Empty
          title="Halaman ini punya akses khusus"
          description="Gunakan akun dengan peran yang sesuai."
        >
          <Link className="btn btn-primary" to="/">
            Kembali ke beranda
          </Link>
        </Empty>
      </div>
    );
  return <>{children}</>;
}
function ScrollReset() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(_e: Error, _info: ErrorInfo) {}
  render() {
    return this.state.error ? (
      <div className="container-main page-space">
        <Empty
          title="Halaman belum berhasil ditampilkan"
          description="Muat ulang untuk mencoba kembali."
        >
          <button
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            Muat ulang
          </button>
        </Empty>
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppProvider>
          <ScrollReset />
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Discover />} />
                <Route path="restaurants/:id" element={<Restaurant />} />
                <Route path="cart" element={<Cart />} />
                <Route
                  path="checkout"
                  element={
                    <Gate roles={["CUSTOMER"]}>
                      <Checkout />
                    </Gate>
                  }
                />
                <Route
                  path="orders"
                  element={
                    <Gate roles={["CUSTOMER"]}>
                      <Orders />
                    </Gate>
                  }
                />
                <Route
                  path="orders/:id"
                  element={
                    <Gate>
                      <OrderDetail />
                    </Gate>
                  }
                />
                <Route
                  path="profile"
                  element={
                    <Gate>
                      <Profile />
                    </Gate>
                  }
                />
                <Route
                  path="notifications"
                  element={
                    <Gate>
                      <Notifications />
                    </Gate>
                  }
                />
                <Route path="login" element={<AuthPage />} />
                <Route path="register" element={<AuthPage mode="register" />} />
                <Route
                  path="forgot-password"
                  element={<AuthPage mode="forgot" />}
                />
                <Route
                  path="reset-password"
                  element={<AuthPage mode="reset" />}
                />
                <Route
                  path="restaurant"
                  element={
                    <Gate roles={["MANAGER", "STAFF"]}>
                      <OpsLayout />
                    </Gate>
                  }
                >
                  <Route index element={<ReportPage />} />
                  <Route path="orders" element={<OperationsOrders />} />
                  <Route path="menu" element={<MenuManagement />} />
                  <Route
                    path="categories"
                    element={
                      <Gate roles={["MANAGER"]}>
                        <CategoryManagement />
                      </Gate>
                    }
                  />
                  <Route
                    path="reports"
                    element={
                      <Gate roles={["MANAGER"]}>
                        <ReportPage reports />
                      </Gate>
                    }
                  />
                  <Route
                    path="profile"
                    element={
                      <Gate roles={["MANAGER"]}>
                        <RestaurantProfile />
                      </Gate>
                    }
                  />
                  <Route
                    path="staff"
                    element={
                      <Gate roles={["MANAGER"]}>
                        <StaffManagement />
                      </Gate>
                    }
                  />
                </Route>
                <Route
                  path="admin"
                  element={
                    <Gate roles={["ADMIN"]}>
                      <OpsLayout admin />
                    </Gate>
                  }
                >
                  <Route index element={<ReportPage admin />} />
                  <Route path="restaurants" element={<AdminRestaurants />} />
                  <Route path="users" element={<AdminUsers />} />
                  <Route
                    path="categories"
                    element={<CategoryManagement admin />}
                  />
                  <Route path="promotions" element={<AdminPromotions />} />
                  <Route
                    path="transactions"
                    element={<OperationsOrders admin />}
                  />
                  <Route path="audit" element={<AdminAudit />} />
                  <Route path="jobs" element={<AdminJobs />} />
                  <Route path="settings" element={<AdminSettings />} />
                </Route>
                <Route
                  path="*"
                  element={
                    <Empty title="Halaman tidak ditemukan">
                      <Link className="btn btn-primary" to="/">
                        Kembali ke beranda
                      </Link>
                    </Empty>
                  }
                />
              </Route>
            </Routes>
          </Suspense>
        </AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
