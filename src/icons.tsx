import type { Sex } from './model'

const stroke = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

export const PencilIcon = () => (
  <svg {...stroke} strokeWidth={1.6}>
    <path d="M4 20l1.2-4.6L16.6 4a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.800z" />
    <path d="M14.5 6.100l3.4 3.4" />
  </svg>
)

export const NoteIcon = () => (
  <svg {...stroke}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 11v6M12 7.2v.1" />
  </svg>
)

export const PlusIcon = () => (
  <svg {...stroke} strokeWidth={2.6}>
    <path d="M12 4v16M4 12h16" />
  </svg>
)

export function Silhouette({ sex }: { sex: Sex }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <rect width="100" height="100" fill="#fff" />
      {sex === 'F' && (
        <path d="M50 14c-17 0-23 13-24 29-1 15-1 27-7 35h62c-6-8-6-20-7-35-1-16-7-29-24-29z" fill="#c9c9c9" />
      )}
      <path d="M10 104c0-19 14-24 40-24s40 5 40 24z" fill="#c9c9c9" />
      <path d="M41 60h18v18c0 6-4 10-9 10s-9-4-9-10z" fill="#fff" />
      <path d="M32 42c0-15 7-22 18-22s18 7 18 22c0 16-9 28-18 28s-18-12-18-28z" fill="#fff" stroke="#d6d6d6" />
      {sex === 'M' ? (
        <path d="M31 44c-4-20 6-30 20-30 13 0 22 9 18 30-2-4-2-9-5-13-9 2-19 1-27-1-4 4-4 9-6 14z" fill="#c9c9c9" />
      ) : (
        <path d="M31 46c-1-20 7-29 19-29s20 9 19 29c-3-6-6-12-10-18-7 8-17 12-28 18z" fill="#c9c9c9" />
      )}
    </svg>
  )
}
