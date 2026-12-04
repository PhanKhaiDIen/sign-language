import { useRef } from 'react';
import { Camera, Hand, Lightbulb, Monitor } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { useDeal, useTilt, useTiltAll } from '../motion/motion';
import { LETTERS, CONTROL_LABELS } from '../utils/handFeatures';
import FlipTile from '../components/FlipTile';
import './GuidePage.css';

export default function GuidePage() {
  const { t } = useI18n();
  const scope = useRef(null);
  const chartRef = useRef(null);
  useDeal(scope);
  useTilt(chartRef, { max: 6, lift: 20 });
  useTiltAll(scope);

  const tips = [
    { icon: Camera, title: t('guide.tip1'), desc: t('guide.tip1d') },
    { icon: Lightbulb, title: t('guide.tip2'), desc: t('guide.tip2d') },
    { icon: Hand, title: t('guide.tip3'), desc: t('guide.tip3d') },
    { icon: Monitor, title: t('guide.tip4'), desc: t('guide.tip4d') },
  ];
  const steps = [t('guide.s1'), t('guide.s2'), t('guide.s3'), t('guide.s4')];

  return (
    <div className="page guide" ref={scope}>
      <section className="guide-hero">
        <div>
          <p className="eyebrow" data-deal>{t('home.edition')}</p>
          <h1 data-deal>{t('guide.title')}</h1>
          <p className="guide-lead" data-deal>{t('guide.lead')}</p>
          <p className="guide-note" data-deal>{t('guide.aboutAsl')}</p>
          <p className="guide-note" data-deal>{t('guide.motionNote')}</p>
        </div>
        <div className="guide-chart-wrap" data-deal>
          <figure className="guide-chart paper card3d" ref={chartRef}>
            <img src="/images/guide.png" alt={t('guide.imgAlt')} />
          </figure>
        </div>
      </section>

      <section className="guide-setup paper" data-deal data-tilt>
        <h2>{t('guide.setupTitle')}</h2>
        <ul className="guide-tips">
          {tips.map(tip => (
            <li key={tip.title}>
              <span className="guide-tip-icon"><tip.icon size={22} aria-hidden="true" /></span>
              <div>
                <h3>{tip.title}</h3>
                <p>{tip.desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="guide-two">
        <div className="guide-steps" data-deal>
          <h2>{t('guide.stepsTitle')}</h2>
          <ol>
            {steps.map((s, i) => <li key={i}><span>{i + 1}</span>{s}</li>)}
          </ol>
        </div>
        <div className="guide-controls paper" data-deal data-tilt>
          <h2>{t('guide.controlsTitle')}</h2>
          <p className="guide-controls-note">{t('guide.controlsNote')}</p>
          <ul>
            {CONTROL_LABELS.map(c => (
              <li key={c}>
                <span className="tile edge-ctl guide-ctl-tile">{c}</span>
                <p>{t(`guide.${c}`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="guide-letters" data-deal>
        <h2>{t('guide.lettersTitle')}</h2>
        <p>{t('guide.lettersLead')}</p>
        <div className="guide-tiles">
          {LETTERS.map(l => <FlipTile key={l} letter={l} className="guide-tile" />)}
        </div>
      </section>
    </div>
  );
}
