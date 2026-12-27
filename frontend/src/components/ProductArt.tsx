import { useId } from 'react'
import type { Product } from '../types/shop'

type ArtProps = {
  product?: Pick<Product, 'name' | 'category' | 'color' | 'accent'>
  category?: string
  color?: string
  accent?: string
  stringColor?: string
  gripColor?: string
  className?: string
}
export function ProductArt({
  product,
  category = product?.category ?? 'Vợt cầu lông',
  color = product?.color ?? '#183f32',
  accent = product?.accent ?? '#c8f45d',
  stringColor = '#e3e7d8',
  gripColor = '#1c2420',
  className = '',
}: ArtProps) {
  const id = useId().replace(/:/g, '')
  return (
    <svg
      className={`product-art ${className}`}
      viewBox="0 0 400 480"
      role="img"
      aria-label={`Minh họa ${product?.name ?? category}`}
    >
      <defs>
        <linearGradient id={`${id}-frame`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={accent} />
          <stop offset=".18" stopColor={color} />
          <stop offset=".48" stopColor={color} />
          <stop offset=".65" stopColor={accent} />
          <stop offset=".8" stopColor={color} />
          <stop offset="1" stopColor={accent} />
        </linearGradient>
        <linearGradient id={`${id}-fabric`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={color} />
          <stop offset="1" stopColor={accent} />
        </linearGradient>
        <pattern id={`${id}-strings`} width="9" height="9" patternUnits="userSpaceOnUse">
          <path d="M9 0H0V9" fill="none" stroke={stringColor} strokeWidth=".8" />
        </pattern>
        <pattern id={`${id}-grip`} width="16" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 8L16 0" stroke="#fff" strokeOpacity=".25" strokeWidth="1.5" />
        </pattern>
        <filter id={`${id}-shadow`} x="-50%" y="-30%" width="200%" height="180%">
          <feDropShadow dx="6" dy="12" stdDeviation="8" floodOpacity=".16" />
        </filter>
      </defs>
      {category === 'Vợt cầu lông' && (
        <g transform="translate(34 -4) rotate(27 200 230)" filter={`url(#${id}-shadow)`}>
          <path d="M197 223L198 375H204L203 223" fill={`url(#${id}-frame)`} />
          <rect x="190" y="358" width="22" height="91" rx="5" fill={gripColor} />
          <rect x="190" y="358" width="22" height="91" rx="5" fill={`url(#${id}-grip)`} />
          <rect x="188" y="442" width="26" height="8" rx="3" fill={accent} />
          <ellipse
            cx="200"
            cy="128"
            rx="75"
            ry="103"
            fill={`url(#${id}-strings)`}
            stroke={`url(#${id}-frame)`}
            strokeWidth="10"
          />
          <ellipse cx="200" cy="128" rx="69" ry="97" fill="none" stroke={color} strokeWidth="2" />
          <path
            d="M139 68C151 45 169 31 189 26M259 187C249 212 225 228 206 231"
            stroke={accent}
            strokeWidth="5"
            fill="none"
          />
          {Array.from({ length: 26 }, (_, i) => {
            const a = (i * Math.PI) / 13
            return (
              <circle
                key={i}
                cx={200 + Math.cos(a) * 74}
                cy={128 + Math.sin(a) * 102}
                r="1.6"
                fill="#17221c"
              />
            )
          })}
          <path d="M194 321H207M195 325H206" stroke={accent} strokeWidth="2" />
          <text
            x="203"
            y="304"
            fontSize="5.7"
            fontFamily="sans-serif"
            letterSpacing="2"
            fill={accent}
            transform="rotate(-90 203 304)"
          >
            BADMILUX / COURT EDITION
          </text>
        </g>
      )}
      {category === 'Giày cầu lông' && (
        <g transform="translate(15 58) rotate(-18 200 220)" filter={`url(#${id}-shadow)`}>
          <path
            d="M54 198Q66 157 96 166L143 205 231 193 279 238Q314 245 335 269L331 296H47L42 263Z"
            fill={color}
            stroke="#88958b"
            strokeWidth="1"
          />
          <path
            d="M48 266Q143 279 207 258L332 278 334 298Q193 323 47 298Z"
            fill="#f9f9ed"
            stroke="#c7cfc3"
          />
          <path d="M49 297Q175 318 335 297L332 308Q179 330 51 309Z" fill={accent} />
          <path d="M101 205L147 259 211 232 165 244 143 213Z" fill={accent} />
          <path
            d="M202 205L251 244M216 201L266 246M229 207L278 250"
            stroke="#fff"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path d="M58 211Q74 185 101 201" fill="none" stroke={accent} strokeWidth="11" />
          {Array.from({ length: 9 }, (_, i) => (
            <circle
              key={i}
              cx={270 + (i % 3) * 12}
              cy={257 + Math.floor(i / 3) * 7}
              r="1.5"
              fill={accent}
            />
          ))}
        </g>
      )}
      {category === 'Trang phục' && (
        <g transform="translate(0 40)" filter={`url(#${id}-shadow)`}>
          <path
            d="M145 71L89 91 39 165 99 198 119 167 105 345Q200 360 295 345L281 167 301 198 361 165 311 91 255 71Q200 94 145 71Z"
            fill={color}
            stroke="#9ca99f"
          />
          <path d="M145 71Q200 145 255 71L238 68Q200 101 162 68Z" fill={accent} />
          <path
            d="M120 172L106 345H134L144 185M280 172L294 345H266L256 185"
            fill={accent}
            opacity=".9"
          />
          <path d="M96 110L69 157M304 110L331 157" stroke={accent} strokeWidth="4" />
          <path d="M223 144L244 133 240 152Z" fill={accent} />
        </g>
      )}
      {category === 'Túi đựng vợt' && (
        <g transform="translate(5 70) rotate(-15 200 230)" filter={`url(#${id}-shadow)`}>
          <path
            d="M83 177Q98 135 156 142L304 172Q342 184 339 240L330 293Q210 329 62 288L58 218Q55 189 83 177Z"
            fill={`url(#${id}-fabric)`}
            stroke={accent}
            strokeWidth="2"
          />
          <path
            d="M135 153Q151 76 233 108L264 164M146 152Q161 92 227 118L252 163"
            fill="none"
            stroke={color}
            strokeWidth="9"
          />
          <path
            d="M70 212Q180 159 330 209M70 263Q174 232 330 257"
            fill="none"
            stroke={accent}
            strokeWidth="2"
          />
          <text
            x="118"
            y="245"
            fontSize="20"
            fontFamily="sans-serif"
            fontWeight="700"
            letterSpacing="4"
            fill={accent}
          >
            COURT CLUB
          </text>
        </g>
      )}
      {category === 'Dây cước' && (
        <g transform="translate(0 30) rotate(12 200 220)" filter={`url(#${id}-shadow)`}>
          <rect x="102" y="77" width="196" height="292" rx="8" fill={accent} />
          <path d="M102 77H298V139H102Z" fill={color} />
          <text x="123" y="114" fill={accent} fontSize="24" fontWeight="800">
            EXBOLT 65
          </text>
          {Array.from({ length: 9 }, (_, i) => (
            <ellipse
              key={i}
              cx="200"
              cy="244"
              rx={66 - i * 3}
              ry={88 - i * 3}
              fill="none"
              stroke={color}
              strokeWidth="1.8"
            />
          ))}
          <text x="148" y="351" fill={color} fontSize="10" letterSpacing="3">
            PRECISION FEEL
          </text>
        </g>
      )}
      {category === 'Phụ kiện' && (
        <g transform="translate(0 50) rotate(-24 200 220)" filter={`url(#${id}-shadow)`}>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${i * 70} ${i * 15})`}>
              <rect
                x="91"
                y="142"
                width="63"
                height="140"
                rx="12"
                fill={i === 1 ? accent : color}
                stroke="#7b897d"
              />
              <rect x="91" y="142" width="63" height="140" rx="12" fill={`url(#${id}-grip)`} />
              <ellipse cx="122" cy="146" rx="31" ry="13" fill="#ebeee4" />
              <ellipse cx="122" cy="146" rx="17" ry="7" fill="#5f6d61" />
            </g>
          ))}
        </g>
      )}
    </svg>
  )
}

export function Shuttlecock({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 180 210" aria-hidden="true">
      <g transform="rotate(-24 90 105)">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <path
            key={i}
            d={`M${28 + i * 19} 20Q${20 + i * 22} 72 ${75 + i * 5} 153L${86 + i * 2} 157Q${33 + i * 20} 65 ${43 + i * 16} 18Z`}
            fill="#f7f8ef"
            stroke="#c4cabb"
            strokeWidth="1.5"
          />
        ))}
        <path
          d="M50 85Q91 102 141 84M65 123Q92 136 120 122"
          fill="none"
          stroke="#9ca995"
          strokeWidth="3"
        />
        <path d="M75 152H113V175Q93 204 75 175Z" fill="#efe9d5" stroke="#c8c8b6" />
        <path d="M76 156H113" stroke="#243b2a" strokeWidth="8" />
      </g>
    </svg>
  )
}
