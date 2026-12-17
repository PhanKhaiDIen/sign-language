import { forwardRef } from 'react';
import { AlertCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import './Workbench.css';

// Khay camera: <video> ẩn trực quan (giữ giải mã khung hình trên iOS Safari), canvas 1280×720 vẽ hình lật gương + khung xương tay.
const CAM_FAIL = {
  denied: ['cam.denied', 'cam.deniedHelp'],
  nocam: ['cam.noCamera', null],
  busy: ['cam.busy', null],
  insecure: ['cam.insecure', null],
  error: ['cam.error', null],
};

export const CameraTray = forwardRef(function CameraTray(
  { videoRef, loading, status = 'live', onRetry, topRight, topBanner, children },
  canvasRef,
) {
  const { t } = useI18n();
  const fail = CAM_FAIL[status];
  const handleRetry = onRetry ?? (() => window.location.reload());
  const showHudBar = status === 'live' || Boolean(topRight);

  return (
    <div className="tray wb-tray" data-deal>
      <video ref={videoRef} className="wb-video" autoPlay playsInline muted />
      <canvas ref={canvasRef} width={1280} height={720} aria-label={t('cam.live')} />
      {(showHudBar || topBanner) && (
        <div className="wb-hud-top">
          {showHudBar && (
            <div className="wb-hud-bar">
              {status === 'live' && (
                <span className="wb-live">
                  <span className="wb-live-dot" aria-hidden="true" />
                  {t('cam.live')}
                </span>
              )}
              {topRight && <div className="wb-hud-right">{topRight}</div>}
            </div>
          )}
          {topBanner && <div className="wb-hud-banner">{topBanner}</div>}
        </div>
      )}
      {children}
      {fail ? (
        <div className="wb-loading wb-fail" role="alert">
          <AlertTriangle size={32} aria-hidden="true" />
          <strong>{t(fail[0])}</strong>
          {fail[1] && <span>{t(fail[1])}</span>}
          <button type="button" className="btn btn-sun btn-sm" onClick={handleRetry}>
            <RefreshCw size={15} aria-hidden="true" /> {t('cam.retry')}
          </button>
        </div>
      ) : (loading || status === 'starting') && (
        <div className="wb-loading" role="status">
          <RefreshCw size={28} className="wb-spin" aria-hidden="true" />
          <span>{t(loading ? 'cam.loading' : 'cam.starting')}</span>
        </div>
      )}
    </div>
  );
});

// Gợi ý chỉnh ngón lệch nhiều nhất, nằm trong ngăn HUD trên cùng (tương phản cao, không đè badge Live)
export function FingerHint({ fingers }) {
  const { t } = useI18n();
  if (!fingers?.length) return null;
  const [top] = fingers;
  return (
    <p className="wb-finger" role="status">
      <AlertCircle size={18} className="wb-finger-icon" aria-hidden="true" />
      <strong>{t(`cam.fix.${top.action}`, { f: t(`cam.fingers.${top.id}`) })}</strong>
      {fingers.length > 1 && (
        <span className="wb-finger-more">{t('cam.fixMore', { n: fingers.length - 1 })}</span>
      )}
    </p>
  );
}

// Số đọc nhỏ dạng thẻ, đặt ở chân khay camera (hỗ trợ thanh đo tùy chọn)
export function Readouts({ items }) {
  return (
    <div className="wb-readouts">
      {items.map(it => (
        <div key={it.label} className={`wb-readout ${typeof it.meter === 'number' ? 'has-meter' : ''}`}>
          <span>{it.label}</span>
          <strong>{it.value}</strong>
          {typeof it.meter === 'number' && (
            <span className="wb-readout-meter" aria-hidden="true">
              <i style={{ width: `${Math.max(0, Math.min(100, it.meter))}%` }} />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

// Thẻ hai mặt lật theo trục Y
export const FlipCard = forwardRef(function FlipCard({ flipped, front, back, className = '', backClass = '' }, ref) {
  return (
    <div className={`flip ${flipped ? 'is-flipped' : ''} ${className}`} ref={ref}>
      <div className="flip-inner">
        <div className="flip-face flip-front" aria-hidden={flipped}>{front}</div>
        <div className={`flip-face flip-back ${backClass}`} aria-hidden={!flipped}>{back}</div>
      </div>
    </div>
  );
});

export function LoadError({ message, onRetry }) {
  const { t } = useI18n();
  return (
    <div className="page">
      <div className="paper wb-error" role="alert">
        <AlertTriangle size={40} aria-hidden="true" />
        <h1>{t('cam.loadError')}</h1>
        <p>{message}</p>
        {onRetry && (
          <button type="button" className="btn btn-sun" onClick={onRetry}>
            <RefreshCw size={17} aria-hidden="true" /> {t('learn.retry')}
          </button>
        )}
      </div>
    </div>
  );
}
