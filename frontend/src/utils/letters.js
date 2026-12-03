// Nhóm màu mép thẻ: A–F, G–L, M–R, S–Z; nhãn điều khiển màu xám.
export function edgeClass(label) {
  if (!label || label.length !== 1) return 'edge-ctl';
  const c = label.toUpperCase().charCodeAt(0) - 65;
  if (c < 0 || c > 25) return 'edge-ctl';
  if (c <= 5) return 'edge-af';
  if (c <= 11) return 'edge-gl';
  if (c <= 17) return 'edge-mr';
  return 'edge-sz';
}

// J và Z cần chuyển động tay, camera chỉ chấm được chữ tĩnh
export const MOTION_LETTERS = ['J', 'Z'];

// Vùng cắt hình bàn tay của mỗi chữ trên /images/guide.png (607×805), đo bằng mắt.
// [y, h] theo hàng, đã bỏ dòng chữ in (Aa, Bb…) ở chân hàng để không lẫn nhãn của ô bên cạnh.
const ROWS = [[122, 90], [248, 80], [370, 102], [506, 89], [640, 95]];
// [x, w] theo chữ: bàn tay trên ảnh không thẳng cột nên mỗi chữ có vùng riêng
const COLS = {
  A: [3, 118], B: [121, 121], C: [242, 121], D: [363, 121], E: [482, 120],
  F: [3, 99], G: [102, 114], H: [216, 116], I: [358, 108], J: [466, 110],
  K: [3, 118], L: [121, 121], M: [242, 121], N: [350, 121], O: [468, 121],
  P: [4, 119], Q: [126, 124], R: [260, 121], S: [362, 120], T: [480, 121],
  U: [3, 98], V: [101, 101], W: [202, 101], X: [303, 101], Y: [404, 101], Z: [502, 100],
};
export const GUIDE_W = 607;
export const GUIDE_H = 805;
export function handCrop(l) {
  const [y, h] = ROWS[Math.min(Math.floor((l.charCodeAt(0) - 65) / 5), 4)];
  const [x, w] = COLS[l];
  return { x, y, w, h };
}
