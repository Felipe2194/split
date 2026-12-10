import type { CSSProperties } from 'react'
import { initials, type Friend } from './data'
import { t } from './i18n'

export function Avatar({ friend, size = 44, className = '', style }: { friend: Friend | 'me'; size?: number; className?: string; style?: CSSProperties }) {
  const me = friend === 'me'
  const hue = me ? 0 : friend.hue
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full font-semibold text-white select-none ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: me
          ? 'linear-gradient(145deg,#a78bfa,#5b21b6)'
          : `linear-gradient(145deg, hsl(${hue} 85% 68%), hsl(${(hue + 25) % 360} 75% 48%))`,
        ...style,
      }}
    >
      {me ? t('Yo') : initials(friend.name)}
    </div>
  )
}
