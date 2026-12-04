import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { reducedMotion } from '../motion/motion';
import './AuthLayout.css';

// Đăng nhập / đăng ký theo DESIGN.md: ảnh điện ảnh tràn nền, câu lớn serif góc dưới trái,
// khung kính tối bên phải. Vào trang bằng chuyển cảnh gợn sóng (RevealLink).
// photo: ảnh nền chủ đề "bước vào thế giới không âm thanh" (đăng nhập: tháo tai nghe; đăng ký: bước qua cửa)
// Ảnh "sống" như cinemagraph bằng code: ảnh trôi chậm, nguồn sáng thở, bụi vàng lơ lửng,
// riêng ảnh tai nghe có vòng âm thanh tan dần ra ngoài.
export default function AuthLayout({ title, lead, photo, children }) {
  const { t } = useI18n();
  const dust = useDust();

  return (
    <div className={`auth-ed auth-ed--${photo}`}>
      <img className="auth-photo" src={`/images/edition/${photo}.webp`} alt="" />
      <span className="auth-glow" aria-hidden="true" />
      {photo === 'silence-headphones' && (
        <span className="auth-rings" aria-hidden="true"><i /><i /><i /></span>
      )}
      <canvas ref={dust} className="auth-dust" aria-hidden="true" />
      <div className="auth-copy">
        <p className="eyebrow">{t('home.heroEyebrow')}</p>
        <p className="auth-line">{t('auth.side')}</p>
      </div>

      <div className="auth-card">
        <span className="auth-mark" aria-hidden="true" />
        <h1>{title}</h1>
        <p className="auth-lead">{lead}</p>
        {children}
      </div>
    </div>
  );
}

// Bụi vàng bay lên chậm, chập chờn; tắt hẳn khi người dùng chọn giảm chuyển động.
function useDust() {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || reducedMotion()) return;
    const ctx = c.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0, h = 0, raf = 0, last = performance.now();
    const size = () => {
      w = c.clientWidth; h = c.clientHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const motes = Array.from({ length: 70 }, () => ({
      x: Math.random(), y: Math.random(),
      r: 0.5 + Math.random() * 1.6,
      v: 0.000012 + Math.random() * 0.00003, // phần chiều cao mỗi ms
      s: Math.random() * Math.PI * 2,
    }));
    const draw = (now) => {
      const dt = Math.min(now - last, 50);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const m of motes) {
        m.y -= m.v * dt;
        if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
        const x = (m.x + Math.sin(now / 5000 + m.s) * 0.012) * w;
        const a = 0.15 + 0.55 * Math.sin(now / 1400 + m.s * 3) ** 2;
        ctx.beginPath();
        ctx.arc(x, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(241, 217, 160, ${a})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    size();
    raf = requestAnimationFrame(draw);
    window.addEventListener('resize', size);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size); };
  }, []);
  return ref;
}
