import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { gsap, reducedMotion, useDeal, useGSAP } from '../motion/motion';
import { LETTERS } from '../utils/handFeatures';
import { edgeClass } from '../utils/letters';
import FlipTile from '../components/FlipTile';
import RevealLink from '../components/RevealLink';
import './HomePage.css';

// Thiết kế theo DESIGN.md ở gốc repo ("The Fingerspelling Edition")
const ROMAN = ['I', 'II', 'III', 'IV'];
const IMG = (name) => `/images/edition/${name}.webp`;

// Mở màn chỉ chạy một lần mỗi lần tải trang, không lặp lại khi quay về trang chủ
let introPlayed = false;

// Màn mực tối phủ cả trang, một lỗ viền vàng mép gợn nở từ giữa ra để lộ trang
function IntroInk({ onDone }) {
  const ref = useRef(null);
  useGSAP(() => {
    introPlayed = true;
    gsap.fromTo(ref.current.firstChild,
      { '--r': '0vmax' },
      { '--r': '110vmax', duration: 1.5, ease: 'power2.in', delay: 0.2, onComplete: onDone });
  }, { scope: ref });
  return (
    <div className="intro-ink" ref={ref} aria-hidden="true">
      <div className="intro-ink-hole" />
      <svg width="0" height="0" focusable="false">
        <filter id="ink-wobble">
          <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="90" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
    </div>
  );
}

// Vật thể nổi trên từng cảnh (thẻ kính, thẻ chữ)
function Letters() {
  return (
    <div className="obj-letters">
      {['A', 'S', 'L'].map(l => <span key={l} className={`tile obj-tile ${edgeClass(l)}`}>{l}</span>)}
    </div>
  );
}

function Stats({ t }) {
  return (
    <div className="obj-stats">
      <div className="glass"><b>21</b><span>{t('home.ch2a')}</span></div>
      <div className="glass"><b>0</b><span>{t('home.ch2b')}</span></div>
    </div>
  );
}

function Hold() {
  return (
    <div className="glass obj-hold">
      <span className="obj-hold-l">S</span>
      <div className="obj-bar"><i /></div>
    </div>
  );
}

function Sealed() {
  return (
    <div className="obj-sealed">
      {['A', 'S', 'L'].map(l => (
        <span key={l} className={`tile obj-card ${edgeClass(l)}`}>{l}</span>
      ))}
      <span className="obj-seal">✓</span>
    </div>
  );
}

const SCENES = [
  { img: 'alphabet', Obj: Letters },
  { img: 'camera', Obj: Stats },
  { img: 'hold', Obj: Hold },
  { img: 'progress', Obj: Sealed },
];

export default function HomePage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const scope = useRef(null);
  const [intro, setIntro] = useState(() => !introPlayed && !reducedMotion());
  useDeal(scope);

  // Một sân khấu ghim, nền chung đứng yên. Mỗi cảnh (hero + 4 chương) là một lớp:
  // ảnh mờ viền tan vào nền, tiêu đề, vật thể. Cuộn tới đâu, cảnh hiện tại bay ra một phía,
  // cảnh sau bay vào từ phía kia và từ sâu trục Z, không có mép cắt ngang nào.
  useGSAP(() => {
    if (reducedMotion()) return;
    const root = scope.current;
    const story = root.querySelector('.story');
    const rail = root.querySelector('.rail');
    const marks = gsap.utils.toArray('li', rail);
    const scenes = gsap.utils.toArray('.sc', story);
    const n = scenes.length;
    const delay = intro ? 0.8 : 0;

    // Hero hiện ra khi lỗ mực mở. Chỉ động vào lớp bọc và các phần tử con, không đụng ảnh/khung
    // mà timeline cuộn điều khiển, để cuộn sớm trong lúc mở màn không bị hai tween giành nhau.
    gsap.from('.sc-0', { scale: 1.12, duration: 2.4, ease: 'expo.out', delay: delay - 0.4 });
    gsap.from('.hero-frame > *', { y: 30, autoAlpha: 0, duration: 1, stagger: 0.07, ease: 'expo.out', delay });

    const tl = gsap.timeline({
      defaults: { ease: 'power2.out' },
      scrollTrigger: {
        trigger: story,
        start: 'top top',
        end: 'bottom 175%', // 75svh cuối dành cho phần cuối trang trồi lên
        scrub: 0.6,
        onUpdate: (st) => {
          const at = Math.min(n - 1, Math.floor(st.progress * (n - 1) + 0.4));
          rail.classList.toggle('is-shown', at > 0);
          marks.forEach((m, k) => m.classList.toggle('is-on', k === at - 1));
        },
      },
    });

    scenes.forEach((sc, i) => {
      const photo = sc.querySelector('.sc-photo');
      const obj = sc.querySelector('.scene-obj');
      const copy = sc.querySelector('.scene-copy, .hero-frame');
      const line = sc.querySelector('.scene-title > span');
      const words = sc.querySelectorAll('.scene-lead .w');
      const parts = [photo, obj, copy].filter(Boolean);

      if (i > 0) {
        // bay vào: ảnh trượt từ phải và từ xa, vật thể lao tới từ sâu, chữ trồi lên
        tl.from(photo, { xPercent: 22, scale: 1.15, autoAlpha: 0, duration: 0.45 }, i - 0.3)
          .from(obj, { x: '30vw', z: -600, rotationY: -40, autoAlpha: 0, duration: 0.45 }, i - 0.22)
          .from(copy, { autoAlpha: 0, duration: 0.12 }, i - 0.08)
          .from(line, { yPercent: 110, duration: 0.35 }, i - 0.08)
          .from(words, { opacity: 0.12, stagger: 0.015, duration: 0.1 }, i + 0.05);
      }
      // trong lúc ở lại: ảnh trôi chậm, vật thể xoay nhẹ
      tl.fromTo(photo, { x: 0 }, { x: '-3vw', ease: 'none', duration: 1 }, Math.max(0, i - 0.1));
      if (obj) tl.fromTo(obj, { rotationY: -8 }, { rotationY: 8, ease: 'none', duration: 1 }, Math.max(0, i - 0.1));

      if (i < n - 1) {
        // bay ra: trôi sang trái, nhỏ lại, mờ nhoè
        tl.to(parts, {
          xPercent: (k) => (k === 0 ? -18 : -40), scale: 0.88, autoAlpha: 0, filter: 'blur(10px)',
          duration: 0.35, ease: 'power2.in', stagger: 0.03,
        }, i + 0.5);
      }
    });

    // Vật thể riêng từng chương
    tl.fromTo('.obj-bar', { '--p': 0 }, { '--p': 1, ease: 'none', duration: 0.45 }, 3.05)
      .fromTo('.obj-card', { x: 0, rotation: 0 }, {
        x: (k) => [-56, 0, 56][k], rotation: (k) => [-12, 0, 12][k], stagger: 0.04, duration: 0.25,
      }, 3.9)
      .from('.obj-seal', { scale: 2.6, rotation: -30, autoAlpha: 0, ease: 'back.out(2)', duration: 0.15 }, 4.15);

    // Khi phần cuối trồi lên: sân khấu lùi xa và tối đi, mục lục ẩn
    gsap.to('.stage-inner', {
      scale: 0.92, autoAlpha: 0.3, ease: 'none',
      scrollTrigger: {
        trigger: story, start: 'bottom 175%', end: 'bottom bottom', scrub: true,
        onEnter: () => rail.classList.add('is-gone'),
        onLeaveBack: () => rail.classList.remove('is-gone'),
      },
    });
  }, { scope, dependencies: [] });

  return (
    <div className="ed" ref={scope}>
      {intro && <IntroInk onDone={() => setIntro(false)} />}

      <section className="story" aria-label={t('home.chapters')}>
        <div className="stage">
          <div className="stage-inner">
            <div className="sc sc-0">
              <img className="sc-photo" src={IMG('hero')} alt="" fetchPriority="high" />
              <div className="hero-frame">
                <p className="eyebrow">{t('home.heroEyebrow')}</p>
                <h1 className="hero-title">{t('home.heroTitle')}</h1>
                <p className="serif hero-sub">{t('home.heroSub')}</p>
                <ol className="hero-list" aria-label={t('home.chapters')}>
                  {ROMAN.map((r, i) => <li key={r}><b>{r}</b>{t(`home.ch${i + 1}`)}</li>)}
                </ol>
                <div className="hero-cta">
                  {user ? (
                    <Link to="/practice" className="pill pill-gold">{t('home.start')} <ArrowRight size={18} /></Link>
                  ) : (
                    <>
                      {/* khách thử ngay trong một phút, không cần tài khoản (PRODUCT.md) */}
                      <RevealLink to="/predictor" className="pill pill-gold">{t('home.tryNow')} <ArrowRight size={18} /></RevealLink>
                      <RevealLink to="/register" className="pill pill-line">{t('home.startFree')}</RevealLink>
                    </>
                  )}
                </div>
              </div>
            </div>

            {SCENES.map(({ img, Obj }, i) => (
              <article key={img} className={`sc sc-${i + 1}`} aria-labelledby={`scene-${i}`}>
                <img className="sc-photo" src={IMG(img)} alt="" />
                <div className="scene-obj" aria-hidden="true"><Obj t={t} /></div>
                <div className="scene-copy">
                  <p className="eyebrow">{ROMAN[i]}</p>
                  <h2 id={`scene-${i}`} className="scene-title"><span>{t(`home.ch${i + 1}`)}</span></h2>
                  <p className="serif scene-lead">
                    {t(`home.ch${i + 1}d`).split(' ').map((w, j) => <span className="w" key={j}>{w} </span>)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Phần cuối: cùng nền tối với sân khấu, mép trên mờ dần nên không có đường cắt */}
      <section className="end">
        <div className="end-inner">
          <p className="eyebrow" data-deal>{t('home.deckTitle')}</p>
          <h2 className="end-title" data-deal>{t('home.endTitle')}</h2>
          <p className="serif end-lead" data-deal>{t('home.deckLead')}</p>
          <div className="end-tiles" data-deal>
            {LETTERS.map(l => <FlipTile key={l} letter={l} className="end-tile" />)}
          </div>
          <div className="end-foot" data-deal>
            <p className="end-privacy"><ShieldCheck size={18} aria-hidden="true" /> {t('home.privacy')}</p>
            <div className="end-cta">
              <RevealLink to={user ? '/practice' : '/register'} className="pill pill-gold">
                {user ? t('home.start') : t('home.startFree')} <ArrowRight size={18} />
              </RevealLink>
              <Link to="/guide" className="pill pill-line">{t('home.guide')}</Link>
            </div>
          </div>
        </div>
      </section>

      <ol className="rail" aria-hidden="true">
        {ROMAN.map((r, i) => <li key={r}><b>{r}</b>{t(`home.ch${i + 1}`)}</li>)}
      </ol>
    </div>
  );
}
