import { useCallback, useEffect, useRef, useState } from 'react';
import { coachFrame, createFingerSmoother } from '../utils/fingerCoach';

const MIN_FLIP_HOLD_MS = 250;

function renderedKey(off) {
  if (!off?.length) return '';
  const top = off[0];
  return `${top.id}:${top.action}:${off.length}`;
}

// Chỉnh từng ngón cho khay camera: gọi run() trong onResults sau drawHands, clear() khi tạm dừng chấm.
// Giảm nhịp đổi câu hiển thị (>= 250ms giữa hai gợi ý khác nhau, xoá ngay khi hết lệch) để tránh rung UI & spam trình đọc màn hình.
export function useFingerCoach(preferredHand = 'right') {
  const [smoother] = useState(createFingerSmoother);
  const [fingers, setFingers] = useState([]);
  const handRef = useRef(preferredHand);
  const lastKeyRef = useRef('');
  const lastChangeRef = useRef(0);

  useEffect(() => { handRef.current = preferredHand; }, [preferredHand]);

  const run = useCallback((canvas, results, features, opts) => {
    const off = coachFrame(smoother, canvas, results, features, {
      ...opts,
      preferredHand: opts?.preferredHand ?? handRef.current,
    });
    const key = renderedKey(off);
    if (key === lastKeyRef.current) return;

    const now = Date.now();
    // Xoá ngay khi tay đã đúng hoặc rời khung; giữ tối thiểu 250ms giữa hai câu gợi ý khác nhau
    if (key !== '' && lastKeyRef.current !== '' && now - lastChangeRef.current < MIN_FLIP_HOLD_MS) {
      return;
    }

    lastKeyRef.current = key;
    lastChangeRef.current = now;
    setFingers(prev => (key === '' && !prev.length ? prev : off));
  }, [smoother]);

  const clear = useCallback(() => {
    smoother.reset();
    lastKeyRef.current = '';
    lastChangeRef.current = 0;
    setFingers(prev => (prev.length ? [] : prev));
  }, [smoother]);

  return { fingers, run, clear };
}
