# FingSpell — "The Fingerspelling Edition"

Ngôn ngữ thiết kế cho trang chủ FingSpell. Cảm hứng: các trang "Edition" dạng tạp chí điện ảnh
(cuộn tới đâu kể chuyện tới đó, mỗi cảnh một khung hình lớn). Hình ảnh là **ảnh phim điện ảnh hiện đại**
(film still 35mm, ánh sáng tương phản, hạt phim, tông hổ phách–xanh mòng két), không phải tranh cổ.
Nội dung luôn là ngôn ngữ ký hiệu ASL: bàn tay là nhân vật chính của mọi cảnh.
Ảnh do AI vẽ theo prompt ở `.forge/prompts-modern/`, xuất ra `frontend/public/images/edition/*.webp`.

## 1. Visual Theme & Atmosphere

- Một **ấn bản điện ảnh về bàn tay**: mỗi cảnh là một khung hình phim tràn viền, ánh sáng low-key,
  chữ đặt vào khoảng tối của ảnh chứ không đè lên nhân vật.
- Toàn trang chủ một nền tối duy nhất, kể cả phần cuối (lưới 26 thẻ, nút tạo tài khoản) và footer. Không có khối sáng nào xen giữa.
- Bản trước có tờ giấy da sáng ở cuối trang; đã bỏ vì lạc tông và tạo đường cắt.
- Các trang ứng dụng (Nhận diện, Luyện tập, Tiến độ, Hướng dẫn) cũng tối: token cũ trong `index.css` (`--ground`, `--paper`, `--ink`, `--accent`…) giữ tên nhưng mang giá trị Edition (nền đêm, thẻ kính tối, chữ kem, nhấn vàng). Phần tử "đang chọn" dùng `--solid` (vàng) + `--on-solid`. Tiêu đề trang có eyebrow vàng "The Fingerspelling Edition"; chữ cái lớn và con số dùng Cormorant.
- Một cảnh = một ý = một hành động. Nhiều khoảng trống, ít chữ, chữ rất to.

## 2. Color Palette & Roles

| Token | Hex | Vai trò |
|---|---|---|
| `--ed-night` | `#0B0907` | Nền cảnh tối (đen ấm như bóng tối trong phim, không dùng `#000`) |
| `--ed-night-2` | `#17120D` | Bề mặt nổi trên nền tối (thẻ kính, khung) |
| `--ed-cream` | `#F4EBDD` | Chữ chính trên nền tối |
| `--ed-mute` | `rgba(244,235,221,.62)` | Chữ phụ trên nền tối |
| `--ed-hair` | `rgba(244,235,221,.22)` | Đường kẻ mảnh 1px trên nền tối |
| `--ed-gold` | `#C9A45C` | Nhấn duy nhất: số La Mã, chữ cái đầu, viền khung, nút chính |
| `--ed-gold-hi` | `#F1D9A0` | Viền sáng của màn mở đầu, hover vàng |
| `--ed-ink` | `#1B1712` | Chữ trên nền vàng (nút chính, mặt sau thẻ) |

Vàng là màu nhấn **duy nhất**. Màu nhóm chữ (cam/vàng/xanh/tím) chỉ xuất hiện trên mép thẻ chữ cái, không dùng cho UI.

## 3. Typography Rules

| Vai trò | Font | Cỡ | Đậm | Ghi chú |
|---|---|---|---|---|
| Display (tên chương) | Cormorant Garamond (đứng) | `clamp(68px, 12.5vw, 210px)` | 600 | tracking `-0.025em`, line-height `.92`, bóng chữ mềm |
| Hero title | Cormorant Garamond (đứng) | `clamp(44px, 5.6vw, 92px)` | 600 | |
| Editorial (phụ đề) | Cormorant Garamond *italic* | `clamp(20px, 2vw, 28px)` | 500 | chữ cái đầu to 2.6em màu vàng |
| Eyebrow | Inter | 12px | 700 | IN HOA, tracking `.18em`, màu vàng |
| Body / UI | Inter | 16px | 400–600 | Toàn site: `--font` = Inter, `--font-display` = Cormorant Garamond; mọi `h1, h2` dùng `--font-display` |

Font serif phải có dấu tiếng Việt chồng (ầ, ấ, ở…). Georgia **không** dùng được.

## 4. Component Stylings

- **Title frame** (hero): khung chữ nhật viền 1px `--ed-hair`, giữa ảnh, chứa eyebrow, tiêu đề, phụ đề và mục lục chương.
- **Chapter index**: danh sách số La Mã + tên chương, cố định mép trái (desktop), chương đang xem sáng `--ed-cream` và dịch 8px.
- **Nút**: hình viên thuốc (`border-radius: 999px`). Chính: nền `--ed-gold`, chữ `--ed-ink`. Phụ: viền 1px `--ed-cream`, nền trong.
- **Thẻ kính** (chỉ số nhỏ trên cảnh): nền `rgba(23,18,13,.55)` + `backdrop-filter: blur(14px)`, viền `--ed-hair`, bo 14px.
- **Logo**: monogram F và S lồng nhau trong vòng tròn mảnh (Codex vẽ, prompt ở `.forge/prompts-logo/d-monogram.txt`). File `frontend/public/images/logo-mark.png` dùng làm `mask` CSS, màu theo nền: `#C9A45C` trên nền tối, `#A8823A` trên nền sáng. Chữ "FingSpell" cạnh logo là chữ thật, Cormorant Garamond 600. Favicon: monogram vàng trên ô bo tròn nền `--ed-night`.
- **Thẻ chữ cái**: giữ nguyên thẻ giấy có mép màu của app (component `FlipTile`, `HandShape`).

## 5. Layout Principles

- Cảnh tối: tràn viền 100vw × 100svh, ảnh `object-fit: cover`, chữ neo góc dưới trái (padding `--page-x`, đáy 12svh).
- **Một sân khấu ghim duy nhất** (`.story` cao 625svh, `.stage` sticky 100svh) với **nền chung đứng yên**. Hero và 4 chương là các lớp chồng lên nhau; không có khung nào trượt đè lên khung khác (mép cắt ngang là lỗi).
- Phần cuối: cùng nền tối, mép trên là gradient trong suốt → tối (28svh) nên không có đường cắt; nội dung trong cột `--max` (1320px). Thẻ chữ là kính tối, chữ serif vàng, màu nhóm chữ là vạch 2px ở đáy.

## 6. Depth & Elevation

- Chiều sâu đến từ **ảnh** và **chuyển động**, không từ bóng đổ UI.
- Ảnh là vật thể: `mask-image` radial làm mép ảnh tan vào nền chung. Khi tờ giấy phủ lên, cả sân khấu thu nhỏ 0.92 và tối đi.
- Vignette tối ở bốn góc mỗi ảnh để chữ luôn đọc được.

## 7. Do's and Don'ts

- ✅ Mỗi cảnh một tiêu đề cực lớn, một câu phụ đề serif nghiêng, tối đa một nhóm vật thể nổi.
- ✅ Chữ nằm trên vùng tối của ảnh; thêm gradient đáy nếu cần.
- ❌ Không đặt khối màu phẳng sáng giữa các cảnh tối (lỗi "lạc quẻ" của bản trước).
- ❌ Không đóng khung cảnh tối trong container có lề — luôn tràn viền.
- ❌ Không thêm màu nhấn thứ hai ngoài vàng.

## 8. Responsive Behavior

- < 720px: ẩn mục lục chương, tiêu đề chương `clamp(48px, 15vw, 88px)`, ảnh crop theo `object-position` riêng từng ảnh.
- Vùng chạm tối thiểu 44px. Không cuộn ngang ở 320px.
- `prefers-reduced-motion`: bỏ sticky/phủ/scrub, các cảnh xếp chồng tĩnh, bỏ màn mở đầu.

## 9. Motion

| Hiệu ứng | Cách làm |
|---|---|
| Mở màn | màn mực tối, lỗ tròn viền vàng mép gợn (SVG turbulence) nở từ giữa, 1.5s, một lần mỗi lần tải |
| Vào chương | ảnh zoom 1.18 → 1, tiêu đề trồi `yPercent 100 → 0`, phụ đề sáng từng chữ (scrub theo cuộn) |
| Đổi chương | cảnh cũ trôi sang trái, nhỏ lại, mờ nhoè; cảnh mới bay vào từ phải và từ sâu trục Z (scrub theo cuộn) |
| Vật thể nổi | trôi parallax khác tốc độ với ảnh, xoay nhẹ 3D |
| Phần cuối | trồi lên trên sân khấu đang tối dần, mép trên mờ dần vào nền |
| Chuyển trang (đăng nhập/đăng ký, sau khi gửi form) | View Transitions "gợn sóng": trang mới hiện trong vòng tròn lan từ điểm bấm (`clip-path: circle()`, 0.9s), trang cũ lùi 0.96 và tối dần; navbar đứng yên (`view-transition-name: site-nav`). Dùng `RevealLink` / `revealNavigate`. Không kéo giãn ảnh chụp (bản "phóng nút thành khung" trước bị giật vì méo chữ). |
| Nền đăng nhập/đăng ký | cinemagraph bằng code: ảnh trôi/zoom chậm 28s, nguồn sáng "thở" 7s, bụi vàng trên canvas bay lên; ảnh tai nghe có vòng âm thanh tan dần. Tắt khi giảm chuyển động. |

Easing: `power2.out` cho vào, `none` cho scrub parallax. Cuộn mượt bằng Lenis có sẵn.
