// Trình dựng Markdown tối giản — chỉ đủ cho những gì bài luận giải dùng:
// tiêu đề `### `, in đậm `**...**`, gạch đầu dòng `- `, và đoạn văn.
//
// Cố ý KHÔNG thêm react-markdown: dự án này không dùng thư viện ngoài cho
// những thứ tự làm được trong ~60 dòng. Cũng KHÔNG dùng dangerouslySetInnerHTML
// — mọi thứ dựng bằng React element nên nội dung do model sinh ra không thể
// chèn HTML vào trang.

import { Fragment, type ReactNode } from 'react'

/** Tách `**đậm**` thành các đoạn React, giữ nguyên phần còn lại. */
function dungInline(van_ban: string): ReactNode[] {
  const ra: ReactNode[] = []
  const mau = /\*\*([^*]+)\*\*/g
  let cuoi = 0
  let m: RegExpExecArray | null

  while ((m = mau.exec(van_ban)) !== null) {
    if (m.index > cuoi) ra.push(van_ban.slice(cuoi, m.index))
    ra.push(<strong key={`b${m.index}`}>{m[1]}</strong>)
    cuoi = m.index + m[0].length
  }
  if (cuoi < van_ban.length) ra.push(van_ban.slice(cuoi))
  return ra
}

export function Markdown({ text }: { text: string }) {
  const dong = text.split('\n')
  const khoi: ReactNode[] = []

  let doan: string[] = []
  let danhSach: string[] = []

  const xaDoan = (khoa: string) => {
    if (doan.length) {
      khoi.push(<p key={khoa}>{dungInline(doan.join(' '))}</p>)
      doan = []
    }
  }
  const xaDanhSach = (khoa: string) => {
    if (danhSach.length) {
      khoi.push(
        <ul key={khoa}>
          {danhSach.map((m, i) => (
            <li key={i}>{dungInline(m)}</li>
          ))}
        </ul>,
      )
      danhSach = []
    }
  }

  dong.forEach((d, i) => {
    const t = d.trim()

    if (t.startsWith('### ')) {
      xaDoan(`p${i}`)
      xaDanhSach(`u${i}`)
      khoi.push(
        <h3 key={`h${i}`} className='md-h3'>
          {dungInline(t.slice(4))}
        </h3>,
      )
      return
    }
    if (t.startsWith('## ')) {
      xaDoan(`p${i}`)
      xaDanhSach(`u${i}`)
      khoi.push(<h2 key={`h${i}`}>{dungInline(t.slice(3))}</h2>)
      return
    }
    if (t.startsWith('- ') || t.startsWith('* ')) {
      xaDoan(`p${i}`)
      danhSach.push(t.slice(2))
      return
    }
    if (t === '') {
      xaDoan(`p${i}`)
      xaDanhSach(`u${i}`)
      return
    }
    xaDanhSach(`u${i}`)
    doan.push(t)
  })

  xaDoan('p-cuoi')
  xaDanhSach('u-cuoi')

  return <Fragment>{khoi}</Fragment>
}
