import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// PHÂN BIỆT HAI THỨ HAY BỊ LẪN:
//
//   server.proxy   — CHỈ sống trong `npm run dev`. Bản build ra dist/ không có
//                    proxy nào cả, nên đây thuần tuý là tiện nghi lúc lập trình.
//   VITE_API_BASE  — đường dẫn API được NHÚNG THẲNG vào bundle lúc build. Đây
//                    mới là thứ quyết định khi chạy thật trên server.
//
// Vì vậy khi tách backend/frontend ra hai server, việc cần làm là đặt đúng
// VITE_API_BASE lúc build, KHÔNG phải chỉnh proxy.
//
// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Tiền tố '' để nạp cả biến KHÔNG có tiền tố VITE_. Có chủ ý: mọi biến
  // VITE_* đều bị nhúng vào bundle gửi xuống trình duyệt, mà địa chỉ backend
  // nội bộ lúc dev thì không việc gì phải lộ ra đó.
  const env = loadEnv(mode, process.cwd(), '')

  const target = env.DEV_PROXY_TARGET || 'http://127.0.0.1:8000'

  // Các dịch vụ tunnel định tuyến theo Host header + SNI nên bắt buộc phải đổi
  // origin, và cần header bỏ qua trang cảnh báo anti-phishing.
  const laTunnel = /devtunnels\.ms|ngrok|trycloudflare\.com|loca\.lt/.test(target)

  return {
    plugins: [react()],
    server: {
      proxy: {
        // Đẩy /api sang backend. Nhờ proxy này mà frontend và backend CÙNG
        // ORIGIN khi dev → cookie refresh SameSite=Lax hoạt động và không cần
        // cấu hình CORS gì cả.
        //
        // Đã kiểm chứng: SSE (text/event-stream) đi qua proxy này bình thường,
        // chữ vẫn chảy từng mảnh, không bị gom cục.
        '/api': {
          target,
          // Vô hại với localhost, bắt buộc với tunnel và server thật.
          changeOrigin: true,
          // Đặt DEV_PROXY_INSECURE=true khi backend dùng https chứng chỉ tự ký.
          secure: env.DEV_PROXY_INSECURE !== 'true',
          ...(laTunnel && {
            headers: { 'X-Tunnel-Skip-AntiPhishing-Page': 'true' },
          }),
        },
      },
    },
  }
})
