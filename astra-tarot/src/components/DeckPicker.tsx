import { useEffect, useRef, useState } from 'react'
import { makeThumbnail } from '../lib/textures'
import type { Card } from '../data/cards'

function ThumbCanvas({ card }: { card: Card }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const host = ref.current
    if (!host) return
    const t = makeThumbnail(card)
    host.width = t.width
    host.height = t.height
    host.getContext('2d')!.drawImage(t, 0, 0)
  }, [card])
  return <canvas ref={ref} className='thumb-canvas' />
}

export function DeckPicker({
  cards,
  index,
  onSelect,
  flipped,
  onFlip,
}: {
  cards: Card[]
  index: number
  onSelect: (i: number) => void
  flipped: boolean
  onFlip: () => void
}) {
  const [gridOpen, setGridOpen] = useState(false)
  const card = cards[index]
  const step = (d: number) => onSelect((index + d + cards.length) % cards.length)

  return (
    <>
      <div className='ui deck'>
        <button className='nav' onClick={() => step(-1)} aria-label='Lá trước'>
          ◀
        </button>
        <button className='label' onClick={() => setGridOpen(true)}>
          <span className='label-name'>{card.name}</span>
          <span className='label-sub'>
            {card.numeral} · {card.arcana === 'major' ? 'Ẩn Chính' : 'Ẩn Phụ'}
          </span>
        </button>
        <button className='nav' onClick={() => step(1)} aria-label='Lá sau'>
          ▶
        </button>
        <span className='divider' />
        <button className='pill' onClick={onFlip}>
          {flipped ? 'Xem mặt trước' : 'Lật bài'}
        </button>
        <button className='pill' onClick={() => setGridOpen(true)}>
          Bộ bài
        </button>
      </div>

      {gridOpen && (
        <div className='grid-overlay' onClick={() => setGridOpen(false)}>
          <div className='grid-panel' onClick={(e) => e.stopPropagation()}>
            <div className='grid-head'>
              <span>Bộ bài · {cards.length} lá</span>
              <button className='pill' onClick={() => setGridOpen(false)}>
                Đóng
              </button>
            </div>
            <div className='grid-scroll'>
              {cards.map((c, i) => (
                <button
                  key={c.id}
                  className={'grid-cell' + (i === index ? ' active' : '')}
                  onClick={() => {
                    onSelect(i)
                    setGridOpen(false)
                  }}
                  title={c.name}
                >
                  <ThumbCanvas card={c} />
                  <span className='grid-cell-name'>{c.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
