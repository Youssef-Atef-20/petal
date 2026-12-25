import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Enables ultra-light Lenis smooth scrolling on desktop fine-pointer devices
 * and subtle one-shot IntersectionObserver reveals on storefront routes.
 * Respects prefers-reduced-motion and leaves touch devices on native scrolling.
 */
export function useStorefrontScrollEffects() {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();

  // Lazy-load Lenis only on fine-pointer desktop when reduced motion is off
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isFinePointer = window.matchMedia('(pointer: fine)').matches;
    if (prefersReduced || !isFinePointer) return;

    let cancelled = false;
    let rafId = 0;
    let instance: {
      raf: (t: number) => void;
      destroy: () => void;
      stop: () => void;
      start: () => void;
    } | null = null;
    let modalObserver: MutationObserver | null = null;

    void import('lenis').then(({ default: Lenis }) => {
      if (cancelled) return;

      const lenis = new Lenis({
        duration: 0.85,
        easing: (t) => 1 - Math.pow(1 - t, 3),
        smoothWheel: true,
        syncTouch: false,
        anchors: true,
      });
      instance = lenis;

      const syncModalLock = () => {
        const hasModal = document.querySelector('[aria-modal="true"]') !== null;
        if (hasModal) {
          lenis.stop();
        } else {
          lenis.start();
        }
      };

      modalObserver = new MutationObserver(syncModalLock);
      modalObserver.observe(document.body, { childList: true, subtree: true });

      const raf = (time: number) => {
        if (cancelled) return;
        lenis.raf(time);
        rafId = window.requestAnimationFrame(raf);
      };
      rafId = window.requestAnimationFrame(raf);
    });

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      modalObserver?.disconnect();
      instance?.destroy();
    };
  }, []);

  // Scroll to top on forward route change (preserve scroll on POP/back navigation)
  useEffect(() => {
    if (!hash && navigationType !== 'POP') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pathname, hash, navigationType]);

  // Subtle one-shot IntersectionObserver reveal for below-the-fold [data-reveal] elements
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') return;

    const elements = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (elements.length === 0) return;

    const viewportH = window.innerHeight;
    const toObserve: HTMLElement[] = [];

    for (const el of elements) {
      if (el.classList.contains('reveal-visible')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top > viewportH * 0.94) {
        el.classList.add('reveal-pending');
        toObserve.push(el);
      }
    }

    if (toObserve.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const target = entry.target as HTMLElement;
            target.classList.remove('reveal-pending');
            target.classList.add('reveal-visible');
            observer.unobserve(target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    );

    for (const el of toObserve) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [pathname]);
}
