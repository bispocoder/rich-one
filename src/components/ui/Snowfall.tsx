import { useMemo } from 'react'
import { SEASON } from '@/lib/season'

/** Neve leve em CSS puro. Não intercepta cliques e some com "reduzir movimento". */
export function Snowfall({ count = 36 }: { count?: number }) {
  const flakes = useMemo(() => Array.from({ length: count }, (_, i) => ({
    left: (i * 97) % 100 + ((i * 13) % 7) / 10,
    size: 2 + ((i * 7) % 3),
    duration: 9 + ((i * 11) % 9),
    delay: -((i * 17) % 18),
    drift: ((i % 5) - 2) * 12,
    opacity: 0.25 + ((i * 3) % 5) / 10,
  })), [count])
  if (SEASON !== 'natal') return null
  return (
    <div aria-hidden="true" className="snowfall pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {flakes.map((f, i) => (
        <span key={i} className="snowflake"
          style={{
            left: `${f.left}%`, width: f.size, height: f.size, opacity: f.opacity,
            animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`,
            ['--drift' as string]: `${f.drift}px`,
          }} />
      ))}
    </div>
  )
}
