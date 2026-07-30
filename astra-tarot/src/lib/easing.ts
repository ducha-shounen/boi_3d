// Hệ số nội suy cho các chuyển động "bám theo đích" chạy trong useFrame.
//
// Cách viết quen tay `Math.min(1, delta * speed)` phụ thuộc tốc độ khung hình
// theo kiểu tệ nhất: nó TUYẾN TÍNH theo delta, nên khung hình càng dài thì vật
// càng nhảy xa. Ở 60fps (delta ≈ 0.0167) với speed = 4 thì k = 0.067; gặp một
// khung hình nghẽn 100ms thì k = 0.4 — gấp sáu. Đúng lúc máy đang khựng thì
// vật thể lại phóng vọt, và đó chính là thứ mắt đọc ra thành "giật" chứ không
// phải "chậm".
//
// Dạng đúng là nghiệm của phương trình phân rã mũ: sau delta giây thì phần
// khoảng cách CÒN LẠI là e^(-speed·delta), bất kể đoạn đó được chia thành bao
// nhiêu khung hình. Rớt frame chỉ làm chuyển động kém mượt, không làm nó nhảy.
//
//   speed là "một phần e mỗi giây": speed = 6 → sau 1/6 giây còn lại 37%.
//
// Quy đổi từ hằng số cũ tính theo MỖI KHUNG HÌNH (dạng `x += d * 0.12` ngầm
// định 60fps): speed = -ln(1 - 0.12) × 60 ≈ 7.7.
export function lerpFactor(delta: number, speed: number): number {
  return 1 - Math.exp(-speed * delta)
}
