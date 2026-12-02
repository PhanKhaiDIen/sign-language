import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// `npm run dev:phone`: chạy bản mock qua HTTPS trên mạng LAN để thử camera trên điện thoại
// (trình duyệt chỉ cho dùng camera trên localhost hoặc HTTPS). Chứng chỉ tự ký: lần đầu
// điện thoại sẽ cảnh báo, chọn "Nâng cao → Tiếp tục".
const phone = process.env.npm_lifecycle_event === 'dev:phone'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ...(phone ? [basicSsl()] : [])],
})
