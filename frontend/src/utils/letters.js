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
