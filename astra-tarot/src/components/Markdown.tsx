// Trình dựng Markdown tối giản — chỉ đủ cho những gì bài luận giải dùng:
// tiêu đề `### `, in đậm `**...**`, gạch đầu dòng `- `, và đoạn văn.
//
// Cố ý KHÔNG thêm react-markdown: dự án này không dùng thư viện ngoài cho
// những thứ tự làm được trong ~60 dòng. Cũng KHÔNG dùng dangerouslySetInnerHTML
// — mọi thứ dựng bằng React element nên nội dung do model sinh ra không thể
// chèn HTML vào trang.

import { Fragment, type ReactNode } from 'react'

/** Tách `**đậm**` thành các đoạn React, giữ nguyên phần còn lại. */
function parseInline(text: string): ReactNode[] {
  const result: ReactNode[] = []
  const pattern = /\*\*([^*]+)\*\*/g
  let lastIndex = 0
  let m: RegExpExecArray | null

  while ((m = pattern.exec(text)) !== null) {
    if (m.index > lastIndex) result.push(text.slice(lastIndex, m.index))
    result.push(<strong key={`b${m.index}`}>{m[1]}</strong>)
    lastIndex = m.index + m[0].length
  }
  if (lastIndex < text.length) result.push(text.slice(lastIndex))
  return result
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split('\n')
  const blocks: ReactNode[] = []

  let paragraph: string[] = []
  let list: string[] = []

  const flushParagraph = (key: string) => {
    if (paragraph.length) {
      blocks.push(<p key={key}>{parseInline(paragraph.join(' '))}</p>)
      paragraph = []
    }
  }
  const flushList = (key: string) => {
    if (list.length) {
      blocks.push(
        <ul key={key}>
          {list.map((m, i) => (
            <li key={i}>{parseInline(m)}</li>
          ))}
        </ul>,
      )
      list = []
    }
  }

  lines.forEach((d, i) => {
    const t = d.trim()

    if (t.startsWith('### ')) {
      flushParagraph(`p${i}`)
      flushList(`u${i}`)
      blocks.push(
        <h3 key={`h${i}`} className='md-h3'>
          {parseInline(t.slice(4))}
        </h3>,
      )
      return
    }
    if (t.startsWith('## ')) {
      flushParagraph(`p${i}`)
      flushList(`u${i}`)
      blocks.push(<h2 key={`h${i}`}>{parseInline(t.slice(3))}</h2>)
      return
    }
    if (t.startsWith('- ') || t.startsWith('* ')) {
      flushParagraph(`p${i}`)
      list.push(t.slice(2))
      return
    }
    if (t === '') {
      flushParagraph(`p${i}`)
      flushList(`u${i}`)
      return
    }
    flushList(`u${i}`)
    paragraph.push(t)
  })

  flushParagraph('p-cuoi')
  flushList('u-cuoi')

  return <Fragment>{blocks}</Fragment>
}
