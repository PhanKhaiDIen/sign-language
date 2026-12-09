# FingSpell v2 — Kế hoạch và phân công

Trưởng phòng IT (Claude Code) lập kế hoạch, chia việc, review và merge.
Đọc kèm: `PRODUCT.md` (sản phẩm, nguyên tắc), `DESIGN.md` (ngôn ngữ thiết kế "Edition" — bắt buộc tuân theo).

## Bảng theo dõi (ai làm gì, xem ở đâu)

| Session | Là ai | Tài khoản | Nhánh | Thư mục | Việc | Log / báo cáo |
|---|---|---|---|---|---|---|
| **Claude Code** (session "Kết nối Codex…") | Trưởng phòng IT | Claude | `v2/integration` | — | Kế hoạch, review, merge, kiểm tra trên trình duyệt | `HANDOFF.md` |
| **Codex 1** | Phòng Backend | Codex A (`~/.codex`) | `v2/backend` | `wt-codex1` | API XP/streak/huy hiệu/xếp hạng/chat, DB, sửa lỗi backend | `.agent-logs/codex1.log` → `REPORT_CODEX1.md` |
| **Codex 2** | Phòng Frontend/UX | Codex B (`~/.codex2`) | `v2/frontend` | `wt-codex2` | Lộ trình học, bài học, HUD, Coach AI, onboarding, rà UI, sửa lỗi frontend | `.agent-logs/codex2.log` → `REPORT_CODEX2.md` |
| **Dot** (chat "Dot" trong app ChatGPT) | Phòng Camera/ML + QA | ChatGPT | `v2/dot` | `sign-language` | Sửa lỗi camera/KNN/ghi mẫu, viết QA checklist | `REPORT_DOT.md`, `QA_CHECKLIST.md` |

## Mục tiêu v2

Biến FingSpell từ công cụ luyện chữ thành **ứng dụng học có lộ trình, có động lực quay lại mỗi ngày** (kiểu Duolingo), có **trợ lý AI** hỗ trợ người học, và trông chuyên nghiệp đồng đều trên mọi trang.

| # | Tính năng | Lấy cảm hứng | Ai làm |
|---|---|---|---|
| F1 | **Lộ trình học** `/learn`: các Unit (A–E, F–J, K–O, P–T, U–Z), mỗi unit gồm bài học chữ → bài ôn → bài ghép từ; mở khoá tuần tự; 0–3 sao mỗi bài | Duolingo path | Codex 2 (UI) + Codex 1 (lưu tiến độ) |
| F2 | **Trình chơi bài học**: 8–10 câu/bài, dùng camera; câu "làm theo chữ", "đánh vần từ"; màn kết thúc có XP, sao, độ chính xác | Duolingo lesson | Codex 2 |
| F3 | **XP, cấp độ, streak ngày, mục tiêu XP hằng ngày** + HUD trên Navbar | Duolingo streak | Codex 1 (logic) + Codex 2 (HUD) |
| F4 | **Huy hiệu (achievements)** | Duolingo/Khan | Codex 1 + Codex 2 |
| F5 | **Ôn tập thông minh**: ưu tiên chữ yếu / lâu chưa làm (spaced repetition đơn giản) | Anki | Codex 2 |
| F6 | **Bảng xếp hạng tuần** (top 20 XP tuần) | Duolingo leagues | Codex 1 + Codex 2 |
| F7 | **Trợ lý AI "Coach"**: bong bóng chat góc phải mọi trang; hỏi cách làm chữ, mẹo đặt tay, giải thích kết quả; biết chữ yếu của người dùng | — | Codex 1 (API) + Codex 2 (widget) |
| F8 | **Onboarding**: sau đăng ký chọn mục tiêu ngày (Nhẹ 20 / Vừa 50 / Chăm 100 XP) | Duolingo | Codex 2 |
| F9 | **Sửa lỗi** từ đợt review 2 Codex + rà UX/QA toàn bộ | — | cả ba |

Ngoài phạm vi v2: đăng nhập Google, nhận diện J/Z chuyển động, thanh toán, app mobile.

## Quy tắc chung (mọi agent)

1. Làm **chỉ trên nhánh của mình**, chỉ sửa **file mình sở hữu** (bảng dưới). Cần sửa file của người khác → ghi vào phần "Yêu cầu chéo" trong báo cáo, không tự sửa.
2. Commit nhỏ, message dạng `feat: ...` / `fix: ...`. **Không push, không merge.**
3. Tuân `DESIGN.md`: nền tối Edition, vàng `--ed-gold` là màu nhấn duy nhất, Cormorant cho tiêu đề, Inter cho UI, nút viên thuốc, vùng chạm ≥ 44px, `prefers-reduced-motion`, WCAG AA. Không thêm Tailwind/TS/thư viện UI.
4. Mọi chữ hiển thị song ngữ EN/VI qua `i18n/strings.js` (chỉ Codex 2 sửa file này; Dot ghi chuỗi cần thêm vào báo cáo).
5. Không bịa số liệu, testimonial (xem `PRODUCT.md`).
6. Logic mới không tầm thường phải có test `node --test` ngắn. Trước khi báo xong: `npm test` (+ `npm run build` và `npm run lint` ở frontend) phải qua.
7. Được phép tạo sub-agent theo phòng ban (Backend, Frontend, UX, QA, "người dùng thử") nếu công cụ hỗ trợ — nhưng vẫn chỉ sửa file mình sở hữu.
8. Xong việc: viết báo cáo `REPORT_<TÊN>.md` ở gốc repo (đã làm gì, test gì, còn gì chưa xong, yêu cầu chéo) và commit.

## Phân quyền file

| Agent | Nhánh | Thư mục làm việc | Sở hữu |
|---|---|---|---|
| **Codex 1** — phòng Backend | `v2/backend` | `D:\Projects\Sign-learn\wt-codex1` | toàn bộ `backend/` |
| **Codex 2** — phòng Frontend/UX | `v2/frontend` | `D:\Projects\Sign-learn\wt-codex2` | toàn bộ `frontend/` **trừ** 4 file của Dot |
| **Dot** — phòng Camera/ML + QA | `v2/dot` | `D:\Projects\Sign-learn\sign-language` | `frontend/src/hooks/useHandTracking.js`, `frontend/src/utils/handFeatures.js` (+ `.test.js`), `frontend/src/utils/letters.js`, `frontend/src/components/SignCanvas.jsx` |

---

## Hợp đồng API v2 (Codex 1 làm thật ở backend, Codex 2 làm bản mock y hệt trong `mockApi.js`)

Tất cả JSON. Lỗi: `{ "message": string }` với mã HTTP phù hợp. `auth` = header `Authorization: Bearer <jwt>`.

**Quy tắc XP** (server là nguồn sự thật):
- `POST /api/practice/results` đúng: +10 XP, sai: +0 (giữ nguyên request cũ, thêm XP vào response: `{ ..., xpGained, summary }`).
- Hoàn thành bài học: `+20` + `10 × stars`.
- Cấp độ: `level = floor(sqrt(xp / 50)) + 1`.
- Ngày tính theo giờ Việt Nam (UTC+7). Streak tăng khi ngày đó có ≥ 1 sự kiện XP; bỏ 1 ngày thì về 0 (khi đọc summary, nếu `lastActiveDate` < hôm qua → `current = 0`).

**Huy hiệu** (id cố định): `first_sign` (lần đúng đầu tiên), `streak_3`, `streak_7`, `xp_100`, `xp_500`, `perfect_lesson` (bài 3 sao), `alphabet_complete` (đã làm đúng đủ 26 chữ A–Z ít nhất 1 lần).

```
Summary = {
  xp: number, level: number,
  streak: { current: number, best: number, lastActiveDate: "YYYY-MM-DD" | null },
  dailyGoal: { target: 20|50|100, todayXp: number },
  achievements: [{ id: string, unlockedAt: ISO string }],
  lessons: { [lessonId: string]: { stars: 0|1|2|3, completedAt: ISO string } }
}
```

| Method | Path | Auth | Body | Trả về |
|---|---|---|---|---|
| GET | `/api/me/summary` | auth | — | `Summary` |
| PATCH | `/api/me/settings` | auth | `{ dailyGoal: 20\|50\|100 }` | `Summary` |
| POST | `/api/lessons/:lessonId/complete` | auth | `{ correct: int, total: int }` (0 ≤ correct ≤ total ≤ 50) | `{ xpGained, stars, summary: Summary, newAchievements: string[] }` |
| GET | `/api/leaderboard/weekly` | public | — | `{ weekStart: "YYYY-MM-DD", entries: [{ rank, username, xp }] }` (top 20, tuần bắt đầu thứ Hai giờ VN) |
| POST | `/api/chat` | tuỳ chọn | `{ messages: [{ role: "user"\|"assistant", content: string }], context?: { page?: string, lang?: "en"\|"vi", weakLetters?: string[] } }` | `{ reply: string }` |

- `lessonId` khớp `^[a-z0-9-]{1,40}$`. Danh mục bài học nằm ở frontend (`frontend/src/utils/curriculum.js`), server chỉ lưu id.
- `stars`: accuracy ≥ 0.95 → 3, ≥ 0.8 → 2, ≥ 0.6 → 1, còn lại 0. Lưu số sao **cao nhất** từng đạt; XP thưởng mỗi lần hoàn thành.
- `newAchievements` cũng được trả trong `POST /api/practice/results` (thêm field, không phá field cũ).
- `/api/chat`: tối đa 12 tin, mỗi tin ≤ 1000 ký tự, rate limit 20 req/phút/IP. Gọi Claude Messages API bằng `fetch` (không thêm SDK): `POST https://api.anthropic.com/v1/messages`, header `x-api-key: $ANTHROPIC_API_KEY`, `anthropic-version: 2023-06-01`; model lấy từ `CHAT_MODEL` (mặc định `claude-haiku-5-5`), `max_tokens` 600. System prompt: là "Coach" của FingSpell, chỉ hỗ trợ học bảng chữ ngón tay ASL và dùng app, trả lời ngắn, theo `context.lang`, không bịa. Thiếu key → `503 { message: "chat_unavailable" }`. Không log nội dung chat.

---

## Codex 1 — phòng Backend (`v2/backend`)

1. Migration `backend/migrations/002_v2_gamification.sql` (và cập nhật `schema.sql`): `user_stats`, `xp_events (user_id, amount, source, created_at)`, `lesson_progress (user_id, lesson_id, stars, completed_at, PK)`, `user_achievements (user_id, achievement_id, unlocked_at, PK)`.
2. Làm đủ các endpoint trong Hợp đồng API, gồm XP trong `practice/results`, streak, mục tiêu ngày, huy hiệu, bảng xếp hạng tuần, `/api/chat`. Thêm `ANTHROPIC_API_KEY=` và `CHAT_MODEL=` vào `.env.example`.
3. Tách logic thuần (tính level, sao, streak, ngày VN, xét huy hiệu) ra module riêng và test bằng `node --test`.
4. Sửa lỗi review: SSL DB không được tắt kiểm tra chứng chỉ khi thiếu CA (báo lỗi rõ ràng thay vì im lặng); mật khẩu > 72 byte → 400; kiểm tra kiểu/độ dài/email ở register/login; trùng email đồng thời → 409; `getConnection`/rollback trong `trainingController` bọc try đúng cách; JWT secret thiếu hoặc là chuỗi mẫu `.env.example` → không khởi động khi `NODE_ENV=production`.
5. Báo cáo `REPORT_CODEX1.md`.

## Codex 2 — phòng Frontend/UX (`v2/frontend`)

1. `services/api.js` + `services/mockApi.js`: thêm hàm cho mọi endpoint mới (`fetchSummary`, `updateSettings`, `completeLesson`, `fetchLeaderboard`, `sendChat`); mock phải làm đúng quy tắc XP/streak/huy hiệu ở trên (lưu localStorage) để `npm run dev:mock` chạy trọn vẹn không cần backend. Mock chat trả lời theo bộ câu hỏi thường gặp có sẵn (song ngữ).
2. F1, F2, F5: `utils/curriculum.js` + trang `/learn` (lộ trình) + trình chơi bài học + chế độ ôn tập. Tái sử dụng camera/tracking hiện có (`useHandTracking`, `CameraTray`, `HandShape`, `knnPredict`) — không viết lại.
3. F3, F4, F6: HUD streak/XP/mục tiêu ngày trên Navbar; trang Tiến độ thêm lưới huy hiệu, bảng xếp hạng tuần; toast khi lên cấp / mở huy hiệu (tôn trọng giảm chuyển động).
4. F7: widget Coach (nút nổi góc phải, panel chat, gõ được bằng bàn phím, `aria-live`, Esc để đóng, hiển thị lỗi `chat_unavailable` thân thiện). Gửi kèm `page`, `lang`, `weakLetters`.
5. F8: onboarding chọn mục tiêu ngày sau đăng ký.
6. Rà toàn bộ trang cho đồng đều theo `DESIGN.md`: trạng thái loading/rỗng/lỗi, focus ring, mobile 320px, không cuộn ngang.
7. Sửa lỗi review: `/practice?letter=AA` crash (validate theo `LETTERS`); 401 trễ đăng xuất phiên mới (`api.js`); `AuthContext` gọi localStorage ngoài try; tween cũ ghi đè chữ vừa chọn và phản hồi lưu cũ đè trạng thái mới (`PracticePage`); đếm chữ đã học vượt mẫu số (`ProgressPage`).
8. Báo cáo `REPORT_CODEX2.md`.

## Dot — phòng Camera/ML + QA (`v2/dot`)

Bạn (Dot) làm trong `D:\Projects\Sign-learn\sign-language`, nhánh `v2/dot` (đã tạo sẵn và checkout).

1. Sửa lỗi review trong 4 file bạn sở hữu:
   - `useHandTracking.js`: camera còn chạy sau khi khung camera bị gỡ; lỗi `video.play()` / `hands.send()` không tắt camera và không báo ra UI.
   - `handFeatures.js`: phiếu bầu dùng object thường → nhãn `constructor` làm `knnPredict` throw (dùng `Map`); ngưỡng và khoảng cách phải lấy từ hàng xóm gần nhất **thuộc nhãn thắng**; augmentation xoay sai vì hai trục khác đơn vị.
   - `SignCanvas.jsx`: ghi mẫu có thể trộn hai tay/hai tư thế khi phát hiện bị ngắt quãng (reset buffer khi mất tay hoặc đổi slot tay).
   - Thêm test cho các sửa ở `handFeatures.js`.
2. Nếu cần, xuất thêm hàm tiện ích nhỏ cho bài học (vd. `predictStable`) — ghi rõ chữ ký hàm trong báo cáo để Codex 2 dùng.
3. Viết `QA_CHECKLIST.md`: kịch bản kiểm thử thủ công theo 3 nhân vật (người mới học, người học lại mỗi ngày, admin ghi mẫu) cho mọi tính năng F1–F8.
4. Báo cáo `REPORT_DOT.md`, commit trên `v2/dot`.

---

## Quy trình

1. Ba agent làm song song → commit trên nhánh riêng → viết `REPORT_*.md`.
2. Trưởng phòng review từng nhánh, merge vào `v2/integration`, chạy test/build, kiểm tra trên trình duyệt ở chế độ mock.
3. Vòng 2: Dot chạy `QA_CHECKLIST.md` trên bản đã merge; lỗi tìm thấy chia lại theo phân quyền file.
