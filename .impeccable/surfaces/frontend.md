---
version: 1
slug: "frontend"
primary_target: "frontend"
related_targets: []
---

# FingSpell — toàn bộ ứng dụng web

Scope: mọi trang của frontend (Home, Guide, Login, Register, Predictor, Practice, Progress, Canvas). Mode: Operate cho các màn hình làm việc; Home là Persuade nhẹ trong cùng thế giới.
Audience: người Việt mới học bảng chữ cái ASL, tự luyện trước webcam laptop; người xem portfolio.
Task: làm ký hiệu trước camera, nhận phản hồi đúng/sai tức thì, xem tiến bộ.
Constraints: React + CSS thuần, chạy song song MediaPipe nên hiệu ứng phải nhẹ (CSS 3D + GSAP, không WebGL); song ngữ VI/EN; tôn trọng prefers-reduced-motion.
User steer (2026-12-02): "làm kiểu animated 3D… ý tôi là UI" — giao diện phải có chiều sâu 3D và chuyển động.

## Direction contract

THESIS: Mỗi chữ cái là một tấm thẻ học có độ dày thật: máy chia thẻ, camera chấm, thẻ lật và bay vào chồng Đúng/Sai. Từ chối kiểu dashboard tối kính mờ neon "AI-powered" và kiểu app học pastel phẳng.

OWN-WORLD: Nền hộp thẻ xanh chàm dịu #2E3E8C chiếm toàn trang (người dùng yêu cầu dịu hơn coban #2340C9 ban đầu, 2026-12-02), thẻ giấy trắng bo 22px có mép màu theo nhóm chữ (A–F san hô #FF6B4A, G–L nắng #FFC93C, M–R bạc hà #2EC4A0, S–Z tím #8F6BFF), mực #111430, camera đặt trong khay xanh đêm #141B45. Màu phẳng tuyệt đối (raise từ bản đồ sở thú). Be Vietnam Pro 400–900. Chiều sâu bằng phối cảnh CSS 3D và bóng có độ mờ, không bóng khối cứng.

STORY: Người học thấy ngay chữ cần làm trên một tấm thẻ lớn, đưa tay vào khay camera, giữ yên tới khi thanh khoá đầy; thẻ lật ✓ hoặc ✗ (trạng thái bằng hình dạng trước màu — raise từ thanh vạch phổ) và rơi vào chồng tương ứng; dải 26 thẻ nhỏ là bản đồ tiến độ, chữ yếu được khoanh (raise từ catalog doujin).

FIRST VIEWPORT: Practice (màn hình chuẩn): thanh điều hướng trên nền coban (logo thẻ nghiêng, tab trang dạng thẻ, nút VI/EN, avatar); trái 2/3 khay camera 16:9 với số đọc "Máy thấy / Khoảng cách" dạng thẻ nhỏ ở đáy; phải 1/3 thẻ chữ mục tiêu khổ lớn (chữ ~220px) nghiêng theo chuột, thanh khoá ở chân thẻ; dưới thẻ hai chồng Đúng/Sai; đáy trang dải 26 thẻ chữ. Hành động chính: làm ký hiệu; nút "Chữ tiếp theo" ở cạnh thẻ.

FORM: Bộ thẻ chữ cái (hộp thẻ học bảng chữ cái), ứng viên thứ 3 trong danh sách của tôi, được vòng gieo giao; seed:ad92c1eb39d6db8d. Chữ ký chuyển động: lật thẻ 3D + thẻ bay vào chồng; thẻ nghiêng theo con trỏ; vào trang thì thẻ được "chia" từ sâu trục Z, so le.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
