import { Link, useNavigate } from 'react-router-dom';
import { centerOf, revealNavigate } from '../motion/motion';

// <Link> có chuyển cảnh gợn sóng lan từ chỗ bấm. Ctrl/Cmd/Shift-click vẫn mở tab mới như link thường;
// bấm bằng bàn phím (Enter) thì gợn sóng lan từ giữa nút.
export default function RevealLink({ to, onClick, ...rest }) {
  const navigate = useNavigate();
  function handle(e) {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const at = e.detail === 0 ? centerOf(e.currentTarget) : { x: e.clientX, y: e.clientY };
    revealNavigate(navigate, to, undefined, at);
  }
  return <Link to={to} onClick={handle} {...rest} />;
}
