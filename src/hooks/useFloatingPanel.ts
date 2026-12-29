import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'

export type ResizeEdge = 'n' | 'e' | 's' | 'w' | 'ne' | 'se' | 'sw' | 'nw'

type DragState = {
  pointerId: number
  startX: number
  startY: number
  left: number
  top: number
}

type ResizeState = {
  pointerId: number
  edge: ResizeEdge
  startX: number
  startY: number
  left: number
  top: number
  width: number
  height: number
}

type FloatingPanelOptions = {
  minWidth?: number
  minHeight?: number
  initialMinimized?: boolean
}

export const resizeHandles: { edge: ResizeEdge; label: string }[] = [
  { edge: 'n', label: 'top' },
  { edge: 'e', label: 'right' },
  { edge: 's', label: 'bottom' },
  { edge: 'w', label: 'left' },
  { edge: 'ne', label: 'top-right corner' },
  { edge: 'se', label: 'bottom-right corner' },
  { edge: 'sw', label: 'bottom-left corner' },
  { edge: 'nw', label: 'top-left corner' },
]

export function useFloatingPanel({
  minWidth = 320,
  minHeight = 320,
  initialMinimized = false,
}: FloatingPanelOptions = {}) {
  const panelRef = useRef<HTMLElement | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const resizeRef = useRef<ResizeState | null>(null)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const [isMinimized, setIsMinimized] = useState(initialMinimized)
  const [isExpanded, setIsExpanded] = useState(false)
  const [resetKey, setResetKey] = useState(0)

  const positionStyle: CSSProperties | undefined =
    position && !isExpanded
      ? {
          left: `${position.left}px`,
          top: `${position.top}px`,
          right: 'auto',
          bottom: 'auto',
        }
      : undefined

  const panelStyle: CSSProperties = {
    ...(positionStyle ?? {}),
    ...(size && !isExpanded
      ? { width: `${size.width}px`, height: `${size.height}px` }
      : {}),
  }

  useEffect(() => {
    function keepPanelInViewport() {
      const margin = 16
      const maxViewportWidth = Math.max(240, window.innerWidth - margin * 2)
      const maxViewportHeight = Math.max(240, window.innerHeight - margin * 2)

      setSize((current) => {
        if (!current) return current
        const nextWidth = Math.min(current.width, maxViewportWidth)
        const nextHeight = Math.min(current.height, maxViewportHeight)
        return nextWidth === current.width && nextHeight === current.height
          ? current
          : { width: nextWidth, height: nextHeight }
      })

      setPosition((current) => {
        const bounds = panelRef.current?.getBoundingClientRect()
        if (!current || !bounds) return current
        const clampedWidth = Math.min(bounds.width, maxViewportWidth)
        const clampedHeight = Math.min(bounds.height, maxViewportHeight)
        const maxLeft = Math.max(margin, window.innerWidth - clampedWidth - margin)
        const maxTop = Math.max(margin, window.innerHeight - clampedHeight - margin)
        const left = Math.max(margin, Math.min(bounds.left, maxLeft))
        const top = Math.max(margin, Math.min(bounds.top, maxTop))
        return left === current.left && top === current.top ? current : { left, top }
      })
    }

    window.addEventListener('resize', keepPanelInViewport)
    return () => window.removeEventListener('resize', keepPanelInViewport)
  }, [])

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (
      isExpanded ||
      event.button !== 0 ||
      (event.target instanceof HTMLElement && event.target.closest('button'))
    ) {
      return
    }
    const bounds = panelRef.current?.getBoundingClientRect()
    if (!bounds) return

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: bounds.left,
      top: bounds.top,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    const panel = panelRef.current
    if (!drag || drag.pointerId !== event.pointerId || !panel) return

    const bounds = panel.getBoundingClientRect()
    const minLeft = window.innerWidth <= 900 ? 62 : 16
    const maxLeft = Math.max(minLeft, window.innerWidth - bounds.width - 16)
    const maxTop = Math.max(16, window.innerHeight - bounds.height - 16)
    setPosition({
      left: Math.max(minLeft, Math.min(drag.left + event.clientX - drag.startX, maxLeft)),
      top: Math.max(16, Math.min(drag.top + event.clientY - drag.startY, maxTop)),
    })
  }

  function stopDrag(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function computeResizedBounds(edge: ResizeEdge, deltaX: number, deltaY: number, bounds: DOMRect) {
    const effectiveMinWidth = Math.min(minWidth, window.innerWidth - 32)
    const effectiveMinHeight = Math.min(minHeight, window.innerHeight - 32)
    let { left, top, width, height } = bounds

    if (edge.includes('w')) {
      const fixedRight = bounds.right
      width = Math.max(effectiveMinWidth, Math.min(bounds.width - deltaX, fixedRight - 16))
      left = fixedRight - width
    } else if (edge.includes('e')) {
      width = Math.max(
        effectiveMinWidth,
        Math.min(bounds.width + deltaX, window.innerWidth - left - 16),
      )
    }

    if (edge.includes('n')) {
      const fixedBottom = bounds.bottom
      height = Math.max(effectiveMinHeight, Math.min(bounds.height - deltaY, fixedBottom - 16))
      top = fixedBottom - height
    } else if (edge.includes('s')) {
      height = Math.max(
        effectiveMinHeight,
        Math.min(bounds.height + deltaY, window.innerHeight - top - 16),
      )
    }

    return { left, top, width, height }
  }

  function startResize(edge: ResizeEdge, event: PointerEvent<HTMLButtonElement>) {
    if (isExpanded || event.button !== 0) return
    const bounds = panelRef.current?.getBoundingClientRect()
    if (!bounds) return

    event.preventDefault()
    event.stopPropagation()
    resizeRef.current = {
      pointerId: event.pointerId,
      edge,
      startX: event.clientX,
      startY: event.clientY,
      left: bounds.left,
      top: bounds.top,
      width: bounds.width,
      height: bounds.height,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveResize(event: PointerEvent<HTMLButtonElement>) {
    const resize = resizeRef.current
    if (!resize || resize.pointerId !== event.pointerId) return

    const bounds = new DOMRect(resize.left, resize.top, resize.width, resize.height)
    const next = computeResizedBounds(
      resize.edge,
      event.clientX - resize.startX,
      event.clientY - resize.startY,
      bounds,
    )
    setPosition({ left: next.left, top: next.top })
    setSize({ width: next.width, height: next.height })
  }

  function stopResize(event: PointerEvent<HTMLButtonElement>) {
    if (resizeRef.current?.pointerId !== event.pointerId) return
    resizeRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function resizeWithKeyboard(edge: ResizeEdge, event: KeyboardEvent<HTMLButtonElement>) {
    const delta = 16
    const deltaX = edge.includes('e')
      ? event.key === 'ArrowRight'
        ? delta
        : event.key === 'ArrowLeft'
          ? -delta
          : 0
      : edge.includes('w')
        ? event.key === 'ArrowRight'
          ? -delta
          : event.key === 'ArrowLeft'
            ? delta
            : 0
        : 0
    const deltaY = edge.includes('s')
      ? event.key === 'ArrowDown'
        ? delta
        : event.key === 'ArrowUp'
          ? -delta
          : 0
      : edge.includes('n')
        ? event.key === 'ArrowDown'
          ? -delta
          : event.key === 'ArrowUp'
            ? delta
            : 0
        : 0
    if (deltaX === 0 && deltaY === 0) return

    event.preventDefault()
    const bounds = panelRef.current?.getBoundingClientRect()
    if (!bounds) return
    const next = computeResizedBounds(edge, deltaX, deltaY, bounds)
    setPosition({ left: next.left, top: next.top })
    setSize({ width: next.width, height: next.height })
  }

  function reset() {
    setPosition(null)
    setSize(null)
    setIsExpanded(false)
    setResetKey((current) => current + 1)
  }

  function toggleExpand() {
    setIsExpanded((current) => !current)
  }

  function minimize() {
    setIsMinimized(true)
  }

  function restore() {
    setIsMinimized(false)
  }

  return {
    panelRef,
    panelStyle,
    positionStyle,
    isExpanded,
    isMinimized,
    resetKey,
    toggleExpand,
    minimize,
    restore,
    reset,
    dragHandlers: {
      onPointerDown: startDrag,
      onPointerMove: moveDrag,
      onPointerUp: stopDrag,
      onPointerCancel: stopDrag,
    },
    resizeHandlers: {
      startResize,
      moveResize,
      stopResize,
      resizeWithKeyboard,
    },
  }
}
