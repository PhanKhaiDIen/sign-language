import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import Lenis from 'lenis';

gsap.registerPlugin(useGSAP, ScrollTrigger);

export { gsap, ScrollTrigger, useGSAP };

export function reducedMotion() {
  return typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function canHover() {
  return typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches;
}

// "Chia thẻ": mỗi phần tử [data-deal] lật lên từ sâu trục Z khi cuộn tới (ScrollTrigger),
// những phần tử đã nằm trong màn hình thì chạy ngay, so le theo thứ tự.
export function useDeal(scopeRef, deps = []) {
  useGSAP(() => {
    if (reducedMotion()) return;
    const items = gsap.utils.toArray('[data-deal]', scopeRef.current);
    if (!items.length) return;

    gsap.set(items, {
      opacity: 0,
      z: -240,
      y: 56,
      rotationX: -32,
      transformPerspective: 1100,
      transformOrigin: '50% 100%',
    });
    ScrollTrigger.batch(items, {
      start: 'top 94%',
      once: true,
      onEnter: (batch) => gsap.to(batch, {
        opacity: 1,
        z: 0,
        y: 0,
        rotationX: 0,
        duration: 0.95,
        ease: 'expo.out',
        stagger: 0.08,
        // giữ transform (đã về 0) để hiệu ứng nghiêng sau đó vẫn có phối cảnh
        clearProps: 'opacity',
      }),
    });
  }, { scope: scopeRef, dependencies: deps });
}

// Gắn hiệu ứng nghiêng 3D + vệt sáng theo con trỏ cho một phần tử. Trả về hàm gỡ.
function attachTilt(el, { max = 9, lift = 0, glare = true } = {}) {
  gsap.set(el, { transformPerspective: 1000 });
  if (glare) el.classList.add('tilt-glare');
  const rx = gsap.quickTo(el, 'rotationX', { duration: 0.5, ease: 'power3.out' });
  const ry = gsap.quickTo(el, 'rotationY', { duration: 0.5, ease: 'power3.out' });
  const z = gsap.quickTo(el, 'z', { duration: 0.5, ease: 'power3.out' });

  function move(e) {
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    ry((px - 0.5) * max * 2);
    rx(-(py - 0.5) * max * 2);
    z(lift);
    if (glare) {
      el.style.setProperty('--gx', `${px * 100}%`);
      el.style.setProperty('--gy', `${py * 100}%`);
      el.style.setProperty('--go', '1');
    }
  }
  function leave() {
    rx(0); ry(0); z(0);
    if (glare) el.style.setProperty('--go', '0');
  }
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerleave', leave);
  return () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerleave', leave);
    el.classList.remove('tilt-glare');
  };
}

// Một phần tử cụ thể nghiêng theo con trỏ
export function useTilt(ref, opts = {}) {
  useGSAP(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !canHover()) return;
    return attachTilt(el, opts);
  }, { scope: ref });
}

// Mọi [data-tilt] trong scope nghiêng nhẹ (thẻ giấy lớn): mặc định 3.5°, có vệt sáng
export function useTiltAll(scopeRef, opts = { max: 3.5 }) {
  useGSAP(() => {
    if (reducedMotion() || !canHover()) return;
    const els = gsap.utils.toArray('[data-tilt]', scopeRef.current);
    const offs = els.map(el => attachTilt(el, opts));
    return () => offs.forEach(off => off());
  }, { scope: scopeRef });
}

// Cuộn mượt toàn trang (Lenis), chạy chung nhịp với GSAP để ScrollTrigger không lệch.
export function useSmoothScroll() {
  const lenisRef = useRef(null);
  useEffect(() => {
    if (reducedMotion()) return;
    const lenis = new Lenis({ lerp: 0.12 });
    lenisRef.current = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);
  return lenisRef;
}
