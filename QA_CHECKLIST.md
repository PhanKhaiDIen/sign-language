# FingSpell v2 · Checklist QA sau tích hợp

**Trạng thái: chưa chạy thủ công.** 14 test tự động của Dot không thay các bước dưới. Người kiểm thử ghi cho mỗi hàng: ☐ đạt / ☐ lỗi / ☐ bị chặn, commit tích hợp, trình duyệt/thiết bị, dữ liệu đầu và kết quả thực tế. Chỉ chụp UI đã che thông tin cá nhân; không lưu ảnh camera. Dùng tài khoản và dữ liệu thử, không thử trên production.

**Chuẩn bị:** chạy `npm run dev:mock` từ frontend trên nhánh đã tích hợp; lặp các mục lưu dữ liệu/quyền truy cập trên backend test. Chuẩn bị tài khoản mới, tài khoản đã có chữ yếu và lịch sử hôm trước (múi giờ Việt Nam), tài khoản admin. Không tự thay đồng hồ hay dữ liệu thật. Khi không có thiết bị/khóa dịch vụ, đánh dấu bị chặn, không ghi đạt.

| ID · nhân vật | Thao tác | Kết quả mong đợi |
|---|---|---|
| N1 · người mới · F8 | Đăng ký, thử lần lượt 20/50/100 XP với tài khoản thử riêng; tải lại sau khi chọn. | Giá trị chọn khớp HUD và tồn tại sau đăng nhập lại. |
| N2 · F1 | Vào /learn; mở bài đầu, thử vào bài chưa mở. | Các unit A–E đến U–Z có thứ tự; thấy rõ bài khả dụng, không thể bỏ qua khóa. |
| N3 · F2 | Hoàn thành bài 8–10 câu, gồm làm ký hiệu và đánh vần nếu bài hỗ trợ; thử đúng, sai và không có tay. | Không tự nộp khi không có tay; một câu chỉ được ghi một lần; màn cuối ghi đúng số câu, độ chính xác, sao và XP. |
| N4 · F3/F4 | Từ trạng thái 0 XP, luyện sai rồi đúng một lần. | Sai +0, đúng +10; HUD cập nhật và first_sign chỉ mở một lần. Phản hồi đọc được khi tắt âm. |
| N5 · F7 | Mở Coach bằng bàn phím, hỏi cách đặt tay bằng VI/EN, bấm Esc; thử backend test thiếu khóa. | Panel mở/đóng được, phản hồi theo ngôn ngữ; lỗi chat_unavailable thân thiện, vẫn dùng được bài học. |
| R1 · người học lại · F1/F2 | Làm lại bài đã đạt 3 sao với kết quả thấp hơn, tải lại lộ trình. | Giữ số sao tốt nhất; chỉ mở khóa đúng bài theo lộ trình; mỗi lần hoàn thành được +20 + 10 × số sao lần này. |
| R2 · F3 | Với dữ liệu thử qua 23:59→00:01 UTC+7 và một ngày bị bỏ, tạo sự kiện XP đúng trước/sau biên ngày. | Ngày mới có mục tiêu riêng; ngày liên tiếp tăng streak đúng một lần/ngày; bỏ một ngày đưa streak hiện tại về 0 khi xem trước sự kiện mới, giữ kỷ lục. |
| R3 · F4 | Dùng fixture gần mốc 100/500 XP, streak 3/7, perfect_lesson, alphabet_complete; vượt mốc rồi tải lại. | Huy hiệu tương ứng xuất hiện đúng một lần, còn sau tải lại; đạt lại không nhân bản. |
| R4 · F5 | Chuẩn bị chữ hay sai, chữ lâu chưa luyện và chữ mới luyện tốt; vào Ôn tập rồi hoàn thành lượt. | Ưu tiên chữ yếu hoặc lâu chưa ôn, không bị kẹt khi không có lịch sử; kết quả mới được tính vào tiến độ. |
| R5 · F6 | Tạo dữ liệu test hơn 20 người, có XP tuần trước và tuần này; xem đầu tuần thứ Hai UTC+7 bằng cả user và khách. | Tối đa 20 hàng, chỉ tính XP trong tuần hiện tại, xếp giảm dần; không lộ email hoặc dữ liệu riêng. |
| R6 · F7 | Đăng nhập với chữ yếu đã biết, hỏi Coach về bài đang học; thử mất mạng rồi gửi lại. | Hiển thị trạng thái đang gửi/lỗi rõ ràng; không nhân đôi câu trả lời; người dùng tự chọn gửi lại. Bản mock dùng trả lời mẫu, không chứng minh dịch vụ thật. |
| A1 · admin ghi mẫu | Vào Canvas bằng admin; kiểm tra lại đường dẫn với user thường/khách. Trong dữ liệu cục bộ thử, ghi đủ 15 khung rồi hủy lần ghi tiếp theo. | Chỉ admin được ghi; đúng một mẫu 126 số hợp lệ được thêm; hủy không làm tăng số mẫu. |
| A2 · camera/ML | Ở khung 14 rút tay, đổi trái/phải hoặc thêm/bớt tay; quay lại với cùng tư thế. Thử nguồn đơ hoặc camera FPS thấp. | Đếm lại sau gián đoạn, không lưu trước 15 khung mới liên tiếp; hai slot không lẫn. |
| A3 · camera/ML | Ở Predictor/Practice/Canvas, từ chối quyền, thử không webcam; rời trang trong lúc xin quyền. Thử lỗi play/send bằng fixture; điều hướng qua lại. | Có thông báo trạng thái đúng. Mất khay/lỗi thì track kết thúc, đèn tắt nếu không ứng dụng khác dùng; không nhân đôi vòng lặp hoặc cập nhật phiên đã đóng. |
| A4 · hồi quy liên phòng F1–F8 | Sau ghi mẫu thử, chuyển giữa Canvas và các màn bài học/ôn tập/tiến độ/Coach; đăng xuất, vào lại bằng user thường rồi khách. | Không rò quyền ghi, phiên camera, chat hay dữ liệu cá nhân giữa tài khoản; tiến độ theo đúng người và khách vẫn thử được Predictor. |

**Tiêu chí chung:** chạy một lượt tiếng Việt và một lượt tiếng Anh; 320 px không cuộn ngang, tab/focus nhìn được, nút chạm ≥44 px, reduced motion và trạng thái tải/rỗng/lỗi đọc được. Với camera thật, so cùng tư thế ở 16:9, 4:3 và dọc trong ánh sáng đủ; không dùng J/Z động làm tiêu chí phát hành. Ghi lỗi kèm ID, bước tái hiện, mong đợi/thực tế và mức ảnh hưởng cho đúng phòng. Không đánh dấu hoàn tất vòng 2 khi backend/camera/dịch vụ thật chưa được thử.
