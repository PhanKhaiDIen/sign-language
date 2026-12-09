# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Người Việt mới bắt đầu học bảng chữ cái ngón tay ASL (fingerspelling), tự luyện ở nhà trước webcam laptop. Họ học từng chữ cái, cần biết mình làm đúng hay chưa ngay lập tức và muốn thấy mình tiến bộ qua các buổi luyện.

Người xem thứ hai: nhà tuyển dụng / người xem portfolio của tác giả, đánh giá kỹ năng frontend và ML chạy trên trình duyệt.

## Product Purpose

FingSpell nhận diện chữ cái ASL từ bàn tay qua webcam theo thời gian thực, giúp người học luyện từng chữ, ghép chữ thành từ và theo dõi độ chính xác theo thời gian. Đây là dự án portfolio cá nhân: thành công khi một người lạ mở web, bật camera và trong vòng một phút thấy máy đọc đúng chữ tay mình làm — và trải nghiệm đủ chỉn chu để thể hiện tay nghề của tác giả.

## Positioning

Nhận diện hoàn toàn trên trình duyệt: MediaPipe Hands lấy 21 điểm mốc mỗi bàn tay, KNN so với bộ mẫu do chính tác giả ghi. Không gửi video lên server. Phản hồi đúng/sai tức thì kèm "khoảng cách vector" — người học thấy được máy đang tự tin tới đâu.

## Operating Context

- Dùng trên laptop/desktop có webcam, trong nhà; ánh sáng và nền thay đổi. Bàn tay phải nằm gọn trong khung hình, giữ yên ~1 giây để khoá chữ.
- Luồng: Trang chủ → Hướng dẫn (bảng chữ cái, cách đặt camera) → Đăng ký/Đăng nhập → Predictor (gõ chữ bằng tay, đọc thành tiếng) → Practice (máy ra chữ, người làm theo, chấm đúng/sai) → Progress (thống kê, chữ yếu, lịch sử).
- Admin ghi mẫu huấn luyện ở trang Canvas (chọn nhãn, đếm ngược, giữ tay 15 frame), đồng bộ dataset lên server.
- Có chế độ mock (`npm run dev:mock`) chạy không cần backend, dùng cho demo/portfolio.

## Capabilities and Constraints

- Stack có sẵn: React 19 + Vite, CSS thuần (không Tailwind, không TS), react-router, lucide-react; MediaPipe nạp qua CDN. Backend Express + MySQL + JWT.
- 26 chữ cái A–Z + 3 nhãn điều khiển: `space`, `delete`, `idle`.
- Vai trò: `user`, `admin` (chỉ admin thấy/ghi mẫu ở Canvas).
- Camera feed được vẽ lật gương lên canvas 1280×720 kèm khung xương bàn tay.
- Ngôn ngữ giao diện: song ngữ English / Tiếng Việt, người dùng chuyển được (lưu lại lựa chọn); mặc định English. Thuật ngữ ASL giữ nguyên.
- Chưa có: chế độ quiz riêng, đăng nhập Google, chữ cái có chuyển động (J, Z) được nhận diện như ảnh tĩnh.

## Brand Commitments

- Tên sản phẩm: **FingSpell** (thay cho "Fingerspelling" cũ).
- Tác giả: Phan Khải Điền — dự án cá nhân; footer có liên hệ, GitHub, Facebook của tác giả.

## Evidence on Hand

- Dataset 1303 mẫu: `frontend/public/data/sign_alphabet_dataset.json` (leave-one-out ≈ 90% đúng).
- Ảnh bảng chữ cái ASL: `frontend/public/images/guide.png`; ảnh nền footer `frontend/public/images/footerbg.png`.
- Không có testimonial, số người dùng hay số liệu độ chính xác công bố — không được bịa.

## Product Principles

1. Phản hồi tức thì và trung thực: luôn cho người học thấy máy đang thấy gì và tự tin bao nhiêu.
2. Camera là sân khấu: mọi màn hình luyện tập xoay quanh khung camera và bàn tay người học.
3. Học từng bước nhỏ: một chữ, một lần giữ tay, một kết quả rõ ràng.
4. Riêng tư theo thiết kế: xử lý trên máy người dùng, không gửi video đi.

## Accessibility & Inclusion

Sản phẩm dạy ngôn ngữ của cộng đồng người khiếm thính: không dùng âm thanh làm kênh phản hồi duy nhất (luôn có phản hồi bằng hình/chữ). Tôn trọng `prefers-reduced-motion`. Tương phản chữ đạt WCAG AA.
