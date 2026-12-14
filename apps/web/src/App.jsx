import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import StorefrontLayout from './components/StorefrontLayout';
import AdminLayout from './components/AdminLayout';
import AdminGuard from './components/AdminGuard';
import { PageLoader } from './components/Skeletons';

const Home = lazy(() => import('./pages/Home'));
const Catalog = lazy(() => import('./pages/Catalog'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const Cart = lazy(() => import('./pages/Cart'));
const Checkout = lazy(() => import('./pages/Checkout'));
const CheckoutSuccess = lazy(() => import('./pages/CheckoutSuccess'));
const PaymentMock = lazy(() => import('./pages/PaymentMock'));
const Wishlist = lazy(() => import('./pages/Wishlist'));
const OrderTracking = lazy(() => import('./pages/OrderTracking'));
const Returns = lazy(() => import('./pages/Returns'));
const Account = lazy(() => import('./pages/Account'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const AuthCallback = lazy(() => import('./pages/AuthCallback'));
const InfoPage = lazy(() => import('./pages/InfoPage'));
const NotFound = lazy(() => import('./pages/NotFound'));

const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminProducts = lazy(() => import('./pages/admin/Products'));
const AdminOrders = lazy(() => import('./pages/admin/Orders'));
const AdminAnalytics = lazy(() => import('./pages/admin/Analytics'));
const AdminSupport = lazy(() => import('./pages/admin/Support'));
const AdminSettings = lazy(() => import('./pages/admin/Settings'));

const TITLES = {
  '/': 'tobzshop — designed for the everyday extraordinary',
  '/catalog': 'Shop the collection · tobzshop',
  '/cart': 'Your bag · tobzshop',
  '/checkout': 'Secure checkout · tobzshop',
  '/wishlist': 'Wishlist · tobzshop',
  '/track': 'Track your order · tobzshop',
  '/returns': 'Returns & warranty · tobzshop',
  '/account': 'My account · tobzshop',
  '/contact': 'Contact · tobzshop',
  '/terms': 'Terms & privacy · tobzshop',
  '/warranty': 'Warranty · tobzshop',
  '/login': 'Sign in · tobzshop',
  '/signup': 'Create account · tobzshop',
  '/admin': 'Admin operating system · tobzshop',
};

function RouteTitle() {
  const location = useLocation();
  useEffect(() => {
    const title =
      TITLES[location.pathname] ??
      (location.pathname.startsWith('/product/')
        ? 'Product · tobzshop'
        : location.pathname.startsWith('/admin')
          ? 'Admin · tobzshop'
          : 'tobzshop');
    document.title = title;
  }, [location.pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <RouteTitle />
      <Suspense fallback={<PageLoader label="Loading tobzshop" />}>
        <Routes>
          <Route path="/" element={<StorefrontLayout />}>
            <Route index element={<Home />} />
            <Route path="catalog" element={<Catalog />} />
            <Route path="product/:slug" element={<ProductDetail />} />
            <Route path="cart" element={<Cart />} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="checkout/success" element={<CheckoutSuccess />} />
            <Route path="wishlist" element={<Wishlist />} />
            <Route path="track" element={<OrderTracking />} />
            <Route path="returns" element={<Returns />} />
            <Route path="account" element={<Account />} />
            <Route path="contact" element={<InfoPage kind="contact" />} />
            <Route path="terms" element={<InfoPage kind="terms" />} />
            <Route path="warranty" element={<InfoPage kind="warranty" />} />
            <Route path="*" element={<NotFound />} />
          </Route>

          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/signup" element={<AuthPage mode="signup" />} />
          <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
          <Route path="/reset-password" element={<AuthPage mode="reset" />} />
          <Route path="/verify-email" element={<AuthPage mode="verify" />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/payment/mock" element={<PaymentMock />} />

          <Route
            path="/admin"
            element={
              <AdminGuard>
                <AdminLayout />
              </AdminGuard>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="analytics" element={<AdminAnalytics />} />
            <Route path="support" element={<AdminSupport />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}

