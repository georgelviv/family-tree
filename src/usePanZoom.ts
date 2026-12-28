import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

export interface View { x: number; y: number; k: number }

const MIN_ZOOM = 0.05
const clamp = (k: number) => Math.min(2, Math.max(MIN_ZOOM, k))

/** Drag to pan, two fingers or wheel to move, pinch or ctrl/cmd + wheel to zoom. */
export function usePanZoom(ref: RefObject<HTMLElement | null>) {
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())

  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((v) => {
      const k = clamp(v.k * factor)
      const f = k / v.k
      return { k, x: px - (px - v.x) * f, y: py - (py - v.y) * f }
    })
  }, [])

  useEffect(() => {
    const el = ref.current!
    const local = (e: MouseEvent) => {
      const r = el.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const { x, y } = local(e)
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), x, y)
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
    }
    const down = (e: PointerEvent) => {
      if ((e.target as Element).closest('.card')) return
      el.setPointerCapture(e.pointerId)
      pointers.current.set(e.pointerId, local(e))
    }
    const move = (e: PointerEvent) => {
      const before = pointers.current.get(e.pointerId)
      if (!before) return
      const now = local(e)
      const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1]
      pointers.current.set(e.pointerId, now)
      if (other) {
        const was = Math.hypot(before.x - other.x, before.y - other.y)
        const is = Math.hypot(now.x - other.x, now.y - other.y)
        if (was > 0) zoomAt(is / was, (now.x + other.x) / 2, (now.y + other.y) / 2)
      } else {
        setView((v) => ({ ...v, x: v.x + now.x - before.x, y: v.y + now.y - before.y }))
      }
    }
    const up = (e: PointerEvent) => pointers.current.delete(e.pointerId)

    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
  }, [ref, zoomAt])

  const fit = useCallback((width: number, height: number, left = 0) => {
    const w = ref.current!.clientWidth - left
    const h = ref.current!.clientHeight
    const margin = 40
    const k = Math.max(MIN_ZOOM, Math.min(1, (w - margin) / width, (h - margin) / height))
    setView({ k, x: left + (w - width * k) / 2, y: Math.max(margin / 2, (h - height * k) / 2) })
  }, [ref])

  const zoomBy = (factor: number) =>
    zoomAt(factor, ref.current!.clientWidth / 2, ref.current!.clientHeight / 2)

  return { view, setView, fit, zoomBy }
}
