# Báo cáo Codex 1 — Backend

## Đã hoàn thành

- Thêm schema và migration `backend/migrations/002_v2_gamification.sql` cho XP, streak, tiến độ bài học và huy hiệu. Bản nâng cấp khôi phục huy hiệu luyện tập từ lịch sử cũ. XP và streak bắt đầu từ sự kiện v2.
- Thêm API summary, mục tiêu XP ngày, hoàn thành bài học và bảng xếp hạng tuần. Giữ các field cũ của kết quả luyện tập và bổ sung `xpGained`, `summary`, `newAchievements`. Các thao tác ghi tiến độ khóa theo tài khoản và chạy trong cùng transaction.
- Dùng giờ Việt Nam cho mục tiêu ngày, streak và tuần bắt đầu thứ Hai. Mục tiêu mặc định là 20 XP. Bài 0/0 được 0 sao và 20 XP theo công thức hoàn thành. Tiến độ giữ số sao cao nhất và thời điểm hoàn thành gần nhất. Bảng tuần dùng ID tài khoản để sắp xếp khi hòa XP.
- Thêm Coach qua Claude Messages API, xác thực tùy chọn, giới hạn 20 yêu cầu/phút/IP và timeout 15 giây. Chấp nhận khóa qua `ANTHROPIC_API_KEY` và model qua `CHAT_MODEL`. Nội dung chat không được ghi log.
- Sửa xác thực chứng chỉ MySQL, xác thực trường đăng ký/đăng nhập và giới hạn bcrypt 72 byte, xử lý email trùng bằng ràng buộc duy nhất, xử lý lỗi kết nối/rollback của training, và chặn JWT secret thiếu hoặc dùng giá trị mẫu ở production.

## Kiểm thử

- `cd backend` rồi `npm test` — 11 test pass. Có test biên giờ Việt Nam, tuần qua năm mới, cấp độ, số sao, streak, điều kiện huy hiệu, Coach và lỗi transaction.
- Smoke test HTTP cục bộ với DB và Anthropic mô phỏng — kiểm tra yêu cầu xác thực, payload không hợp lệ, mật khẩu UTF-8 vượt 72 byte, leaderboard công khai, Coach thiếu key và Coach trả lời.
- Kiểm tra tiến trình startup từ chối JWT secret thiếu, JWT secret mẫu và CA MySQL bị thiếu.

## Còn lại và yêu cầu chéo

- Chưa chạy migration hoặc kiểm tra transaction SQL trên MySQL thật trong môi trường này. IT lead cần chạy migration trên DB hiện có trước khi triển khai backend mới. DB mới dùng `backend/schema.sql`.
- Chưa gọi Anthropic thật. IT lead cần cấu hình key và xác nhận model dùng được trên tài khoản triển khai.
- Codex 2 có thể dùng các giá trị `chat_unavailable` và `chat_invalid_request` để hiển thị lỗi song ngữ. Đồng bộ mock với mặc định 20 XP, quy tắc 0/0 và múi giờ Việt Nam.
