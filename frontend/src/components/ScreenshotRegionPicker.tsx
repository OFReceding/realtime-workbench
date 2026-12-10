import { useCallback, useEffect, useRef, useState } from 'react'

type Point = { x: number; y: number }

interface ScreenshotRegionPickerProps {
  image: string
  onSelect: (image: string) => void
  onCancel: () => void
}

export default function ScreenshotRegionPicker({
  image,
  onSelect,
  onCancel,
}: ScreenshotRegionPickerProps) {
  const imageRef = useRef<HTMLImageElement>(null)
  const startRef = useRef<Point | null>(null)
  const [start, setStart] = useState<Point | null>(null)
  const [current, setCurrent] = useState<Point | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  const pointFromEvent = (event: React.PointerEvent<HTMLImageElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
    }
  }

  const beginSelection = (event: React.PointerEvent<HTMLImageElement>) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointFromEvent(event)
    startRef.current = point
    setStart(point)
    setCurrent(point)
  }

  const moveSelection = (event: React.PointerEvent<HTMLImageElement>) => {
    if (!startRef.current) return
    setCurrent(pointFromEvent(event))
  }

  const finishSelection = useCallback((event: React.PointerEvent<HTMLImageElement>) => {
    const initial = startRef.current
    const imageElement = imageRef.current
    startRef.current = null
    if (!initial || !imageElement) return
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      /* pointer capture may already be released */
    }
    const imageRect = imageElement.getBoundingClientRect()
    const end = pointFromEvent(event)
    const left = Math.min(initial.x, end.x)
    const top = Math.min(initial.y, end.y)
    const width = Math.abs(end.x - initial.x)
    const height = Math.abs(end.y - initial.y)
    setStart(null)
    setCurrent(null)
    if (width < 8 || height < 8) return

    const scaleX = imageElement.naturalWidth / imageRect.width
    const scaleY = imageElement.naturalHeight / imageRect.height
    const cropX = Math.max(0, Math.round(left * scaleX))
    const cropY = Math.max(0, Math.round(top * scaleY))
    const cropWidth = Math.max(1, Math.round(width * scaleX))
    const cropHeight = Math.max(1, Math.round(height * scaleY))
    const canvas = document.createElement('canvas')
    canvas.width = cropWidth
    canvas.height = cropHeight
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(
      imageElement,
      cropX,
      cropY,
      cropWidth,
      cropHeight,
      0,
      0,
      cropWidth,
      cropHeight,
    )
    onSelect(canvas.toDataURL('image/png'))
  }, [onSelect])

  const selection = start && current
    ? {
        left: Math.min(start.x, current.x),
        top: Math.min(start.y, current.y),
        width: Math.abs(current.x - start.x),
        height: Math.abs(current.y - start.y),
      }
    : null

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="选择截图区域"
    >
      <div className="flex max-h-[96vh] w-fit max-w-[96vw] flex-col overflow-hidden rounded-xl border border-white/20 bg-bg-primary shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-border-subtle/70 px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-text-primary">框选截图区域</p>
            <p className="mt-0.5 text-[11px] text-text-secondary">
              所有显示器已合成一张画布。按住鼠标拖出矩形，可跨屏框选，松开后自动裁剪。
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border-subtle bg-bg-secondary px-3 py-1.5 text-xs text-text-secondary hover:text-text-primary"
          >
            取消
          </button>
        </div>
        <div className="inline-block max-h-[82vh] max-w-[92vw] overflow-auto bg-black p-2">
          <div className="relative inline-block">
            <img
              ref={imageRef}
              src={image}
              alt="全部显示器合成截图"
              draggable={false}
              onPointerDown={beginSelection}
              onPointerMove={moveSelection}
              onPointerUp={finishSelection}
              onPointerCancel={() => {
                startRef.current = null
                setStart(null)
                setCurrent(null)
              }}
              className="block max-h-[78vh] max-w-[88vw] cursor-crosshair touch-none select-none object-contain"
            />
            {selection && (
              <div
                className="pointer-events-none absolute border-2 border-accent-blue bg-accent-blue/10 shadow-[0_0_0_9999px_rgb(0_0_0/0.38)]"
                style={selection}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
