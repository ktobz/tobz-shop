import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import AnnouncementBar from './AnnouncementBar';
import Header from './Header';
import Footer from './Footer';
import MiniCart from './MiniCart';
import MobileTabBar from './MobileTabBar';

export default function StorefrontLayout() {
  const location = useLocation();
  const hideTabBar =
    location.pathname.startsWith('/checkout') ||
    location.pathname.startsWith('/product/') ||
    location.pathname.startsWith('/payment');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  return (
    <>
      <AnnouncementBar />
      <Header />
      <main id="main" className="storefront-main">
        <Outlet />
      </main>
      <Footer />
      <MiniCart />
      <MobileTabBar hidden={hideTabBar} />
    </>
  );
}
