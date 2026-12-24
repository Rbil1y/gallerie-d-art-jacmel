// Une fenêtre à persiennes, vue de l’intérieur : fermée, ses lames ne laissent passer que des filets de jour ; ouverte,
// les lames tournent, puis les battants, et l’on voit ce qu’il y a dehors.
import type { CSSProperties, ReactNode } from 'react'

const LAMES = 13

const Battant = ({ cote }: { cote: 'g' | 'd' }) => (
  <span className={`fen__battant fen__battant--${cote}`}>
    {Array.from({ length: LAMES }, (_, i) => (
      <span key={i} className="fen__lame" style={{ '--i': i } as CSSProperties} />
    ))}
  </span>
)

export function Fenetre({ ouverte, children }: { ouverte: boolean; children: ReactNode }) {
  return (
    <span className={`fen ${ouverte ? 'is-ouverte' : ''}`}>
      <span className="fen__vue">{children}</span>
      <span className="fen__volets" aria-hidden>
        <Battant cote="g" />
        <Battant cote="d" />
      </span>
    </span>
  )
}
