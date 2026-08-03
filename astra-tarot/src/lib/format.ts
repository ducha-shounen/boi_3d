// Định dạng ngày giờ dùng chung. Ghim timezone Việt Nam để giờ hiển thị không
// đổi theo máy người xem — hạn mức bốc bài cũng reset theo múi giờ này.
const TIME_ZONE = 'Asia/Ho_Chi_Minh'

const SHORT = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: TIME_ZONE,
})

const MEDIUM = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: TIME_ZONE,
})

export const formatDateTimeShort = (iso: string) => SHORT.format(new Date(iso))
export const formatDateTime = (iso: string) => MEDIUM.format(new Date(iso))

/** '2026-08' → 'Tháng 8/2026' */
export function formatMonthLabel(month: string): string {
  const [year, mon] = month.split('-')
  return `Tháng ${Number(mon)}/${year}`
}

/** '2026-08-03' → '3/8' — nhãn trục X, phải ngắn để không đè nhau. */
export function formatDayShort(isoDate: string): string {
  const [, mon, day] = isoDate.split('-')
  return `${Number(day)}/${Number(mon)}`
}
