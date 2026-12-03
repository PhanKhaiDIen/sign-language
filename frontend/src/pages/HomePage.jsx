import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Hand, Layers, ShieldCheck, Timer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { gsap, reducedMotion, useDeal, useGSAP, useTilt, useTiltAll } from '../motion/motion';
import { LETTERS } from '../utils/handFeatures';
import { edgeClass } from '../utils/letters';
import FlipTile from '../components/FlipTile';
import './HomePage.css';

const WORD = 'FINGSPELL'.split('');

function Deck() {
  const wrapRef = useRef(null);
  const stageRef = useRef(null);
  const fanRef = useRef(null);
  useTilt(stageRef, { max: 7, glare: false });

  // Chia 9 thẻ thành hình quạt, rồi lần lượt bật từng thẻ ra trước để "đánh vần" FINGSPELL
  useGSAP(() => {
    const cards = gsap.utils.toArray('.deck-card', fanRef.current);
    const n = cards.length;
    const spread = (i) => (i - (n - 1) / 2);
    const rest = (i) => ({
      x: spread(i) * 46,
      y: Math.abs(spread(i)) * 9,
      z: -Math.abs(spread(i)) * 14,
      rotationZ: spread(i) * 6,
      rotationY: spread(i) * -4,
    });

    if (reducedMotion()) {
      cards.forEach((c, i) => gsap.set(c, rest(i)));
      return;
    }

    cards.forEach((c, i) => gsap.fromTo(c,
      { y: 260, z: -400, rotationX: 70, opacity: 0 },
      { ...rest(i), rotationX: 0, opacity: 1, duration: 1.1, ease: 'expo.out', delay: i * 0.06 },
    ));

    // Cả xấp đung đưa chậm trong không gian
    gsap.to(fanRef.current, { rotationY: 14, rotationX: 8, duration: 4.5, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    // Cuộn qua phần mở đầu: xấp thẻ ngả ra sau và lùi vào sâu
    gsap.to(wrapRef.current, {
      rotationX: 38, z: -220, y: -40, transformPerspective: 1200, ease: 'none',
      scrollTrigger: { trigger: wrapRef.current, start: 'top 20%', end: 'bottom top', scrub: true },
    });

    // Chữ lớn chỉ hiện trên thẻ đang bật ra, lúc nghỉ chỉ còn chữ ở góc → quạt đọc thành FINGSPELL
    const tl = gsap.timeline({ repeat: -1, delay: 1.6, repeatDelay: 1.2 });
    cards.forEach((c, i) => {
      const big = c.querySelector('.deck-letter');
      tl.to(c, { y: -58, z: 90, rotationZ: 0, rotationY: 0, duration: 0.42, ease: 'back.out(2)' }, i * 0.5)
        .to(big, { opacity: 1, duration: 0.2 }, i * 0.5)
        .to(c, { ...rest(i), duration: 0.6, ease: 'expo.out' }, i * 0.5 + 0.55)
        .to(big, { opacity: 0, duration: 0.25 }, i * 0.5 + 0.55);
    });
  }, { scope: wrapRef });

  return (
    <div className="deck-wrap" ref={wrapRef} aria-hidden="true">
    <div className="deck-stage" ref={stageRef}>
      <div className="deck-fan" ref={fanRef}>
        {WORD.map((l, i) => (
          <div key={i} className={`deck-card card3d edge ${edgeClass(l)}`}>
            <span className="deck-corner">{l}</span>
            <span className="deck-letter">{l}</span>
            <span className="deck-corner deck-corner-br">{l}</span>
          </div>
        ))}
      </div>
    </div>
    </div>
  );
}

export default function HomePage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const scope = useRef(null);
  useDeal(scope);
  useTiltAll(scope);

  const steps = [
    { icon: Hand, title: t('home.step1'), desc: t('home.step1d') },
    { icon: Timer, title: t('home.step2'), desc: t('home.step2d') },
    { icon: Layers, title: t('home.step3'), desc: t('home.step3d') },
  ];

  return (
    <div className="page home" ref={scope}>
      <section className="home-hero">
        <div className="home-copy">
          <h1 data-deal>{t('home.title')}</h1>
          <p className="home-lead" data-deal>{t('home.lead')}</p>
          <div className="home-cta" data-deal>
            {user ? (
              <Link to="/practice" className="btn btn-sun">{t('home.start')} <ArrowRight size={18} /></Link>
            ) : (
              <>
                <Link to="/register" className="btn btn-sun">{t('home.startFree')} <ArrowRight size={18} /></Link>
                <Link to="/login" className="btn btn-ghost">{t('home.login')}</Link>
              </>
            )}
          </div>
        </div>
        <Deck />
      </section>

      <section className="home-how paper" data-deal data-tilt>
        <h2>{t('home.howTitle')}</h2>
        <ol className="home-steps">
          {steps.map((s, i) => (
            <li key={i}>
              <span className="home-step-n">{i + 1}</span>
              <s.icon size={26} aria-hidden="true" className="home-step-icon" />
              <h3>{s.title}</h3>
              <p>{s.desc}</p>
            </li>
          ))}
        </ol>
        <p className="home-privacy"><ShieldCheck size={20} aria-hidden="true" /> {t('home.privacy')}</p>
      </section>

      <section className="home-deck" data-deal>
        <div className="home-deck-head">
          <h2>{t('home.deckTitle')}</h2>
          <p>{t('home.deckLead')}</p>
        </div>
        <div className="home-tiles">
          {LETTERS.map(l => <FlipTile key={l} letter={l} className="home-tile" />)}
        </div>
        <Link to="/guide" className="btn btn-ghost home-guide-link">{t('home.guide')} <ArrowRight size={18} /></Link>
      </section>
    </div>
  );
}
