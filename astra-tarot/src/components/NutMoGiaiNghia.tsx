// Nút "kéo xuống xem luận giải" — nổi ở đáy màn hình, chỉ có trên mobile.
//
// Ý đồ: lúc ba lá vừa đáp xuống, màn hình để trống cho lá bài. Phần chữ nằm
// sẵn bên dưới mạch cuộn, và nút này là lời mời đi xuống đó. Ẩn ngay khi người
// dùng bắt đầu cuộn, để không che nội dung.

export function NutMoGiaiNghia({
  hien,
  dangCho,
  onMo,
}: {
  hien: boolean
  /** Luận giải chưa xong thì đổi chữ, đừng để người dùng mở ra thấy trống. */
  dangCho: boolean
  onMo: () => void
}) {
  if (!hien) return null

  return (
    <button
      className='nut-mo-giai'
      onClick={onMo}
      aria-label='Xem luận giải chi tiết'
    >
      <span className='nut-mo-chu'>
        {dangCho ? 'Vũ trụ đang đọc…' : 'Luận giải chi tiết'}
      </span>
      {/* Ba mũi tên chồng nhau, chạy so le xuống dưới. */}
      <span className='nut-mo-mui-ten' aria-hidden='true'>
        <i />
        <i />
        <i />
      </span>
    </button>
  )
}
