import { useCallback, useState } from 'react';
import { coachFrame, createFingerSmoother } from '../utils/fingerCoach';

// Chỉnh từng ngón cho khay camera: gọi run() trong onResults sau drawHands, clear() khi tạm dừng chấm.
export function useFingerCoach() {
  const [smoother] = useState(createFingerSmoother);
  const [fingers, setFingers] = useState([]);
  const run = useCallback((canvas, results, features, opts) => {
    const off = coachFrame(smoother, canvas, results, features, opts);
    const key = off.map(f => f.id + f.action).join();
    // Chỉ render lại khi danh sách ngón lệch đổi, không phải mỗi khung hình
    setFingers(prev => (prev.map(f => f.id + f.action).join() === key ? prev : off));
  }, [smoother]);
  const clear = useCallback(() => {
    smoother.reset();
    setFingers(prev => (prev.length ? [] : prev));
  }, [smoother]);
  return { fingers, run, clear };
}
