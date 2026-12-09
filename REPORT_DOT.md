# Báo cáo Dot · Camera/ML + QA

Nhánh `v2/dot` · nền `03a5a83` · commit mã `8beab7d02ab2c7dba84ff7133a651410884768a6`. Chỉ sửa bốn tệp dưới đây; không đổi schema, bộ mẫu, giao diện, API hay nhánh khác.

| Tệp trong frontend/src | Thay đổi |
|---|---|
| hooks/useHandTracking.js | Mỗi phần tử video có một phiên riêng. Khi khay bị gỡ hoặc lỗi play/send, dừng track, bỏ srcObject, hủy lịch khung và đóng model. Stream được cấp sau khi rời trang cũng bị dừng. Kết quả cũ không cập nhật UI. Ưu tiên khung hình mới của video; fallback lọc currentTime trùng. |
| utils/handFeatures.js | Bỏ phiếu bằng Map cho cả các nhãn trùng tên thuộc tính JS. Khi đã chọn nhãn thắng, cả khoảng cách hiển thị lẫn ngưỡng từ chối đều lấy từ mẫu gần nhất của **nhãn đó**. Xoay sau khi quy hai trục về đơn vị vật lý tương đương; giữ nguyên z và định dạng 126 số. |
| components/SignCanvas.jsx | Chỉ lấy trung bình 15 khung mới, liên tiếp, của cùng tập slot tay và cùng stream. Mất tay, thiếu nhãn tin cậy, đổi tay hoặc thay stream sẽ bắt đầu lại; đảo thứ tự hai tay cùng có mặt không làm mất tiến độ. |
| utils/handFeatures.test.js | Test hồi quy KNN, hình học, thu mẫu và vòng đời camera bằng nguồn giả lập, không bật webcam. |

**Kiểm chứng trên commit mã**, trong `frontend/` (Windows dùng `npm.cmd`): `npm test` 14 đạt, 0 lỗi/bỏ qua; `npm run lint` đạt, không cảnh báo; `npm run build` đạt (Vite 8.0.14). Test dataset giữ nguyên tiêu chí cũ trên tập con bỏ-một-mẫu; không diễn giải thành độ chính xác ngoài đời.

**Dùng lại:** giao diện công khai của hook và `knnPredict` không đổi; không thêm `predictStable`, phụ thuộc hay chuỗi dịch. Hàm nội bộ module `collectRecordingFrame(buffer, results, stream)` phục vụ riêng luồng ghi mẫu. Hai tư thế khác nhau nhưng cùng tay, không mất tracking, không được kiểm tra bằng phân loại tư thế: admin vẫn phải giữ đúng một tư thế.

**Yêu cầu chéo / phần chưa xác minh:** trưởng nhóm chạy [QA_CHECKLIST.md](QA_CHECKLIST.md) sau khi tích hợp F1–F8; cần người thử đồng ý dùng camera thật để đánh giá đèn camera, chất lượng khung và nhãn tay. Chưa thực hiện kiểm thử trình duyệt đầu-cuối, webcam thật, mạng/DB hay Coach thật trên nhánh này. Không gửi hình ảnh, không push/merge.
