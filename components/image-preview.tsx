"use client"

import type React from "react"

import { useState, useRef, useEffect, useCallback } from "react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Download, Eye, Upload, Crosshair, X } from "lucide-react"
import { toast } from "sonner"
// import { AlertTitle } from "./ui/alert"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"

interface ImagePreviewProps {
  image: string | null
  processedImage: string | null
  rules: any[]
  onImageChange: (image: string | null) => void
  isPickingColor?: boolean
  onColorPicked?: (color: string) => void
  /** 可选：受控缩放/拖拽（不传则组件内部自维护，性能更好） */
  zoom?: number
  onZoomChange?: (zoom: number) => void
  onResetZoom?: () => void
  pan?: { x: number; y: number }
  onPanChange?: (pan: { x: number; y: number }) => void
}

export function ImagePreview({
  image,
  processedImage,
  rules,
  onImageChange,
  isPickingColor,
  onColorPicked,
  zoom: controlledZoom,
  onZoomChange,
  onResetZoom,
  pan: controlledPan,
  onPanChange,
}: ImagePreviewProps) {
  const [showingOriginal, setShowingOriginal] = useState(false)
  // containerX/Y: 相对预览容器坐标（用于放大镜浮层定位）
  // imgX/Y: 相对图片渲染 rect 的坐标（用于像素取样）
  const [mousePos, setMousePos] = useState({ containerX: 0, containerY: 0, imgX: 0, imgY: 0 })
  const [showMagnifier, setShowMagnifier] = useState(false)
  const rafMoveRef = useRef<number | null>(null)
  const pendingMoveRef = useRef<{ containerX: number; containerY: number; imgX: number; imgY: number } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const magnifierCanvasRef = useRef<HTMLCanvasElement>(null)
  const zoomContainerRef = useRef<HTMLDivElement>(null)
  const isPanningRef = useRef(false)
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 })
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 })

  // 默认使用非受控内部状态（避免拖拽/缩放导致整页重渲染）
  const [uncontrolledZoom, setUncontrolledZoom] = useState(1)
  const [uncontrolledPan, setUncontrolledPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 })

  const zoom = typeof controlledZoom === "number" ? controlledZoom : uncontrolledZoom
  const pan = controlledPan ?? uncontrolledPan
  const setZoom = (next: number) => {
    if (onZoomChange) onZoomChange(next)
    else setUncontrolledZoom(next)
  }
  const setPan = (next: { x: number; y: number }) => {
    if (onPanChange) onPanChange(next)
    else setUncontrolledPan(next)
  }
  const resetView = () => {
    onResetZoom?.()
    if (!onZoomChange) setUncontrolledZoom(1)
    if (!onPanChange) setUncontrolledPan({ x: 0, y: 0 })
  }

  const magnifierSize = 120
  const zoomLevel = 8

  const handleReupload = () => {
    onImageChange(null)
  }

  const hasRules = rules.length > 0
  const displayImage = showingOriginal ? image : processedImage || image

  useEffect(() => {
    const el = zoomContainerRef.current
    if (!el) return

    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

    const onWheel = (e: WheelEvent) => {
      // 仅在鼠标位于预览区域时，将滚轮用于缩放，阻止页面滚动
      e.preventDefault()
      e.stopPropagation()

      // 以鼠标当前位置为缩放中心：计算鼠标在图片上的相对位置，设置 transform-origin
      const imgEl = imgRef.current
      if (imgEl) {
        const r = imgEl.getBoundingClientRect()
        const rx = (e.clientX - r.left) / Math.max(1, r.width)
        const ry = (e.clientY - r.top) / Math.max(1, r.height)
        const x = Math.max(0, Math.min(1, rx)) * 100
        const y = Math.max(0, Math.min(1, ry)) * 100
        setZoomOrigin({ x, y })
      }

      const delta = e.deltaY
      const factor = delta > 0 ? 0.9 : 1.1
      const next = clamp(Number((zoom * factor).toFixed(3)), 0.5, 3)
      if (next !== zoom) setZoom(next)
    }

    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel as any)
  }, [zoom, onZoomChange])

  const clampPan = useCallback(
    (next: { x: number; y: number }) => {
      const container = zoomContainerRef.current
      const img = imgRef.current
      if (!container || !img) return next

      const cw = container.clientWidth
      const ch = container.clientHeight

      // offsetWidth/Height 不受 transform(scale) 影响，刚好作为 base size
      const baseW = img.offsetWidth || cw
      const baseH = img.offsetHeight || ch

      const scaledW = baseW * zoom
      const scaledH = baseH * zoom

      const maxX = Math.max(0, (scaledW - cw) / 2)
      const maxY = Math.max(0, (scaledH - ch) / 2)

      return {
        x: Math.max(-maxX, Math.min(maxX, next.x)),
        y: Math.max(-maxY, Math.min(maxY, next.y)),
      }
    },
    [zoom],
  )

  // zoom 变化时也要把 pan 夹到合理范围；zoom 回到 1 时自动归零
  useEffect(() => {
    if (zoom === 1) {
      if (pan.x !== 0 || pan.y !== 0) setPan({ x: 0, y: 0 })
      return
    }
    const clamped = clampPan(pan)
    if (clamped.x !== pan.x || clamped.y !== pan.y) setPan(clamped)
  }, [zoom, pan.x, pan.y, clampPan])

  useEffect(() => {
    if (!imgRef.current || !canvasRef.current) return

    const img = imgRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d", { willReadFrequently: true })

    if (!ctx) return

    const updateCanvas = () => {
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      ctx.drawImage(img, 0, 0)
    }

    img.onload = updateCanvas

    if (img.complete) {
      updateCanvas()
    }
  }, [displayImage])

  const updateMagnifier = useCallback((x: number, y: number) => {
    if (!magnifierCanvasRef.current || !canvasRef.current || !imgRef.current) return

    const magCtx = magnifierCanvasRef.current.getContext("2d")
    const mainCtx = canvasRef.current.getContext("2d")
    if (!magCtx || !mainCtx) return

    const rect = imgRef.current.getBoundingClientRect()
    const scaleX = imgRef.current.naturalWidth / rect.width
    const scaleY = imgRef.current.naturalHeight / rect.height

    const canvasX = x * scaleX
    const canvasY = y * scaleY

    // Clear and draw zoomed image
    magCtx.imageSmoothingEnabled = false
    magCtx.clearRect(0, 0, magnifierSize, magnifierSize)
    
    const sourceSize = magnifierSize / zoomLevel
    magCtx.drawImage(
      canvasRef.current,
      canvasX - sourceSize / 2,
      canvasY - sourceSize / 2,
      sourceSize,
      sourceSize,
      0,
      0,
      magnifierSize,
      magnifierSize
    )

    // Draw crosshair in magnifier
    magCtx.strokeStyle = "rgba(255, 255, 255, 0.5)"
    magCtx.lineWidth = 1
    magCtx.beginPath()
    // Horizontal line
    magCtx.moveTo(0, magnifierSize / 2)
    magCtx.lineTo(magnifierSize, magnifierSize / 2)
    // Vertical line
    magCtx.moveTo(magnifierSize / 2, 0)
    magCtx.lineTo(magnifierSize / 2, magnifierSize)
    magCtx.stroke()

    // Draw a small box around the center pixel to highlight it
    // Use a high contrast border (white and black)
    magCtx.strokeStyle = "black"
    magCtx.lineWidth = 1
    magCtx.strokeRect(
      magnifierSize / 2 - zoomLevel / 2,
      magnifierSize / 2 - zoomLevel / 2,
      zoomLevel,
      zoomLevel
    )
    magCtx.strokeStyle = "white"
    magCtx.strokeRect(
      magnifierSize / 2 - zoomLevel / 2 - 1,
      magnifierSize / 2 - zoomLevel / 2 - 1,
      zoomLevel + 2,
      zoomLevel + 2
    )
  }, [zoomLevel, magnifierSize])

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPickingColor || !imgRef.current || !zoomContainerRef.current) return

    const imgRect = imgRef.current.getBoundingClientRect()
    const containerRect = zoomContainerRef.current.getBoundingClientRect()

    // 鼠标在容器内的位置：用于放大镜浮层定位（不受图片缩放/平移影响）
    const containerX = e.clientX - containerRect.left
    const containerY = e.clientY - containerRect.top

    // 鼠标在图片 rect 内的位置：用于像素取样
    const imgX = e.clientX - imgRect.left
    const imgY = e.clientY - imgRect.top

    const insideImage =
      e.clientX >= imgRect.left &&
      e.clientX <= imgRect.right &&
      e.clientY >= imgRect.top &&
      e.clientY <= imgRect.bottom

    if (!insideImage) {
      setShowMagnifier(false)
      return
    }

    // RAF 节流：避免每个 mousemove 都触发 setState + canvas draw
    pendingMoveRef.current = { containerX, containerY, imgX, imgY }
    if (rafMoveRef.current == null) {
      rafMoveRef.current = window.requestAnimationFrame(() => {
        rafMoveRef.current = null
        const p = pendingMoveRef.current
        if (!p) return
        setMousePos(p)
        setShowMagnifier(true)
        updateMagnifier(p.imgX, p.imgY)
      })
    }
  }

  const handleMouseLeave = () => {
    setShowMagnifier(false)
    if (rafMoveRef.current != null) {
      window.cancelAnimationFrame(rafMoveRef.current)
      rafMoveRef.current = null
    }
    pendingMoveRef.current = null
  }

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPickingColor || !canvasRef.current || !imgRef.current) return

    const rect = imgRef.current.getBoundingClientRect()
    // 如果点在图片外（容器 padding/留白处），不取色
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return
    const scaleX = imgRef.current.naturalWidth / rect.width
    const scaleY = imgRef.current.naturalHeight / rect.height

    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY

    const ctx = canvasRef.current.getContext("2d")
    if (!ctx) return

    const pixelData = ctx.getImageData(x, y, 1, 1).data
    const hex = `#${((1 << 24) + (pixelData[0] << 16) + (pixelData[1] << 8) + pixelData[2]).toString(16).slice(1)}`

    onColorPicked?.(hex)
  }

  const handleDownload = () => {
    if (!displayImage) return
    const link = document.createElement("a")
    link.href = displayImage
    link.download = hasRules ? "processed-image.png" : "original-image.png"
    link.click()
  }

  if (!image) return null

  return (
    <Card className="overflow-hidden border border-border bg-card">
      <div className="border-b border-border bg-secondary/30 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-medium text-foreground">
              {!hasRules ? "原始图片" : showingOriginal ? "原始图片" : "处理预览"}
            </h3>
            {hasRules && !showingOriginal && (
              <Badge variant="secondary" className="text-xs">
                {rules.length} 条规则
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={handleReupload} className="text-destructive hover:text-destructive hover:bg-destructive/10">
              <X className="mr-2 h-3 w-3" />
              移除此图
            </Button>
            <Button size="sm" variant="outline" onClick={handleDownload}>
              <Download className="mr-2 h-3 w-3" />
              导出
            </Button>
          </div>
        </div>
      </div>
      <div className="relative p-6">
        
          <div className="absolute left-10 top-10 z-10">
            <Button
              size="sm"
              variant="secondary"
              className="shadow-lg"
              onMouseDown={() => setShowingOriginal(true)}
              onMouseUp={() => setShowingOriginal(false)}
              onMouseLeave={() => setShowingOriginal(false)}
              onTouchStart={() => setShowingOriginal(true)}
              onTouchEnd={() => setShowingOriginal(false)}
            >
              <Eye className="mr-2 h-3 w-3" />
              {showingOriginal ? "查看原图中..." : "按住查看原图"}
            </Button>
          </div>
        

        <div
          ref={zoomContainerRef}
          className={`relative overflow-hidden rounded-lg border border-border bg-secondary/20 max-h-[70vh] flex items-center justify-center`}
          onClick={handleImageClick}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onPointerDown={(e) => {
            // 取色模式不允许拖拽；未放大也不需要拖拽
            if (isPickingColor || zoom <= 1) return
            isPanningRef.current = true
            panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y }
            ;(e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (!isPanningRef.current || isPickingColor || zoom <= 1) return
            const dx = e.clientX - panStartRef.current.x
            const dy = e.clientY - panStartRef.current.y
            const next = clampPan({ x: panStartRef.current.panX + dx, y: panStartRef.current.panY + dy })
            setPan(next)
          }}
          onPointerUp={(e) => {
            if (!isPanningRef.current) return
            isPanningRef.current = false
            ;(e.currentTarget as HTMLDivElement).releasePointerCapture?.(e.pointerId)
          }}
          onPointerCancel={() => {
            isPanningRef.current = false
          }}
          style={
            isPickingColor
              ? {
                  cursor: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32' fill='none' stroke='black' stroke-width='2'><line x1='16' y1='4' x2='16' y2='28'/><line x1='4' y1='16' x2='28' y2='16'/><line x1='16' y1='4' x2='16' y2='28' stroke='white' stroke-width='1'/><line x1='4' y1='16' x2='28' y2='16' stroke='white' stroke-width='1'/></svg>") 16 16, crosshair`,
                }
              : zoom > 1
                ? { cursor: isPanningRef.current ? "grabbing" : "grab" }
              : {}
          }
        >
          {/* 注意：这里不能用 absolute 包裹图片，否则图片不参与布局会导致容器高度塌陷 */}
          <div className="flex w-full items-center justify-center" style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}>
          <img
            ref={imgRef}
            src={displayImage || "/placeholder.svg"}
            alt={showingOriginal ? "Original" : "Processed"}
              className="h-auto w-full object-contain max-h-full origin-center transition-transform"
            crossOrigin="anonymous"
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
              }}
          />
          </div>
          <canvas ref={canvasRef} className="hidden" />

          {isPickingColor && showMagnifier && (
            <div
              className="pointer-events-none absolute z-50 overflow-hidden rounded-full border-2 border-primary bg-background shadow-xl"
              style={{
                width: magnifierSize,
                height: magnifierSize,
                left:
                  mousePos.containerX +
                  (mousePos.containerX + 10 + magnifierSize > (zoomContainerRef.current?.clientWidth || 0) ? -magnifierSize - 10 : 10),
                top:
                  mousePos.containerY +
                  (mousePos.containerY + 10 + magnifierSize > (zoomContainerRef.current?.clientHeight || 0) ? -magnifierSize - 10 : 10),
              }}
            >
              <canvas
                ref={magnifierCanvasRef}
                width={magnifierSize}
                height={magnifierSize}
                className="block"
              />
            </div>
          )}
        </div>

        {isPickingColor && (
          <div className="absolute -top-10 left-1/2 transform -translate-x-1/2 bg-primary text-primary-foreground px-4 py-2 rounded-lg shadow-lg text-sm font-medium">
            点击图片选取颜色
          </div>
        )}

        {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
          <div className="mt-3 flex items-center justify-center">
            <Button size="sm" variant="secondary" onClick={resetView} className="shadow-sm">
              还原图片
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}
