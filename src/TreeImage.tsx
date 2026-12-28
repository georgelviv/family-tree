import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Silhouette } from './icons'
import { CARD_H, CARD_W, ROW, layoutFamily } from './layout'
import { LEVELS_W, levelName } from './Levels'
import { dateLines, find, fullName, type Family, type Person } from './model'

const MARGIN = 32
const LEFT = LEVELS_W + MARGIN
const TOP = MARGIN
const TEXT_X = 76
const TEXT_W = CARD_W - TEXT_X - 10
const LINE = 14.4
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif"

/** Breaks text into at most `max` lines that fit, ending with an ellipsis if it is cut. */
export function wrap(text: string, max: number, fits: (s: string) => boolean): string[] {
  const lines: string[] = []
  let rest = text.trim()
  while (rest && lines.length < max) {
    if (fits(rest)) return [...lines, rest]
    const last = lines.length === max - 1
    let end = rest.length
    while (end > 1 && !fits(rest.slice(0, end) + (last ? '…' : ''))) end--
    if (last) return [...lines, rest.slice(0, end).trimEnd() + '…']
    // Prefer breaking at a space; a single long word is split where it stops fitting.
    const space = rest.lastIndexOf(' ', end)
    if (space > 0) end = space
    lines.push(rest.slice(0, end).trimEnd())
    rest = rest.slice(end).trimStart()
  }
  return lines
}

function Card({ p, x, y, measure }: { p: Person; x: number; y: number; measure(s: string, bold: boolean): number }) {
  const lines = [
    ...wrap(fullName(p), 2, (s) => measure(s, true) <= TEXT_W).map((text) => ({ text, bold: true })),
    ...[...dateLines(p), ...(p.birthPlace ? [p.birthPlace] : [])].flatMap((line) =>
      wrap(line, 1, (s) => measure(s, false) <= TEXT_W).map((text) => ({ text, bold: false })),
    ),
  ]
  const first = CARD_H / 2 - ((lines.length - 1) * LINE) / 2 + 4
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={1} y={1} width={CARD_W - 2} height={CARD_H - 2} rx={6} fill="#fff" stroke={p.sex === 'F' ? '#ec827c' : '#52b0cd'} strokeWidth={2} />
      <svg x={8} y={18} width={60} height={60} viewBox="0 0 100 100">
        <g clipPath="url(#avatar)"><Silhouette sex={p.sex} /></g>
        <circle cx={50} cy={50} r={49} fill="none" stroke="#ccc" strokeWidth={1.7} />
      </svg>
      {lines.map((l, i) => (
        <text key={i} x={TEXT_X} y={first + i * LINE} fontWeight={l.bold ? 700 : 400} fill={l.bold ? '#111' : '#5c5c5c'}>
          {l.text}
        </text>
      ))}
    </g>
  )
}

function TreeImage({ family, selected, measure }: {
  family: Family
  selected?: string
  measure(s: string, bold: boolean): number
}) {
  const layout = layoutFamily(family)
  const width = LEFT + layout.width + MARGIN
  const height = TOP + layout.height + MARGIN
  const rows = Math.round((layout.height - CARD_H) / ROW) + 1
  const focus = selected ? find(family, selected) : undefined
  const focusRow = focus && Math.round(layout.cards.get(focus.id)!.y / ROW)
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} fontFamily={FONT} fontSize={12}>
      <clipPath id="avatar"><circle cx={50} cy={50} r={49} /></clipPath>
      <rect width={width} height={height} fill="#f1f1f1" />
      {Array.from({ length: rows }, (_, i) =>
        i % 2 ? null : <rect key={i} y={TOP + i * ROW - 24} width={width} height={ROW} fill="#e6eaec" />,
      )}
      <rect width={LEVELS_W} height={height} fill="#fff" />
      {Array.from({ length: rows }, (_, i) => (
        <text key={i} x={LEVELS_W / 2} y={TOP + i * ROW + CARD_H / 2 + 4} textAnchor="middle" fill="#5c5c5c">
          {focus && focusRow !== undefined ? levelName(focusRow - i, focus.first || fullName(focus)) : `Рівень ${i + 1}`}
        </text>
      ))}
      <g transform={`translate(${LEFT} ${TOP})`}>
        {layout.lines.map((d, i) => <path key={i} d={d} fill="none" stroke="#999" />)}
        {family.people.map((p) => <Card key={p.id} p={p} {...layout.cards.get(p.id)!} measure={measure} />)}
      </g>
    </svg>
  )
}

/** Draws the whole tree, independent of the zoom on screen, as a PNG. */
export async function renderTreePng(family: Family, selected?: string): Promise<Blob> {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const measure = (s: string, bold: boolean) => {
    ctx.font = `${bold ? 700 : 400} 12px ${FONT}`
    return ctx.measureText(s).width
  }

  const holder = document.createElement('div')
  const root = createRoot(holder)
  flushSync(() => root.render(<TreeImage family={family} selected={selected} measure={measure} />))
  const svg = holder.firstElementChild as SVGSVGElement
  const width = Number(svg.getAttribute('width'))
  const height = Number(svg.getAttribute('height'))
  const source = new XMLSerializer().serializeToString(svg)
  root.unmount()

  // Phones and tablets refuse canvases above about 16 megapixels.
  const maxArea = navigator.maxTouchPoints > 1 ? 16e6 : 100e6
  const scale = Math.min(2, 16000 / width, 16000 / height, Math.sqrt(maxArea / (width * height)))
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
  await image.decode()
  canvas.width = Math.floor(width * scale)
  canvas.height = Math.floor(height * scale)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Image is too large'))), 'image/png'),
  )
}
