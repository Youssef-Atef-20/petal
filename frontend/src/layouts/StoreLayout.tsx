import { Outlet } from 'react-router-dom';
import { AnnouncementBar } from '../components/AnnouncementBar';
import { Footer } from '../components/Footer';
import { Header } from '../components/Header';
import { MobileBottomBar } from '../components/MobileBottomBar';
import { useStorefrontScrollEffects } from '../utils/useSmoothScroll';

export function StoreLayout() {
  useStorefrontScrollEffects();
  return (
    <div className="flex min-h-svh w-full flex-col bg-cream text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-[16px] focus:bg-maroon focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        الانتقال إلى المحتوى الرئيسي
      </a>
      <AnnouncementBar />
      <Header />
      <main id="main-content" className="w-full flex-1">
        <Outlet />
      </main>
      <Footer />
      <MobileBottomBar />
    </div>
  );
}
