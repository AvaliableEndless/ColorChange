"use client"

import { useState, useEffect, useMemo, useRef, useCallback } from "react"
import { ImageUpload } from "@/components/image-upload"
import { RulePanel } from "@/components/rule-panel"
import { ImagePreview } from "@/components/image-preview"
import { Sparkles, Loader2, Plus, Download, Check, X, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useColorEngine } from "@/hooks/color"
import { ThemeToggle } from "@/components/theme-toggle"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { BatchOperationDialog } from "@/components/batch-operation-dialog"
import { Button } from "@/components/ui/button"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"

function canvasToObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error("canvas.toBlob failed"))
      resolve(URL.createObjectURL(blob))
    }, "image/png")
  })
}

function fileToObjectUrl(file: File): string {
  return URL.createObjectURL(file)
}

function applyColorRules(imageUrl: string, rules: any[]): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      const ctx = canvas.getContext("2d")!
      canvas.width = img.width
      canvas.height = img.height
      ctx.drawImage(img, 0, 0)

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const data = imageData.data

      // 为每个像素应用规则
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]

        let shouldLock = false

        // 按顺序应用规则
        for (const rule of rules) {
          if (rule.type === "lock") {
            const lockColor = hexToRgb(rule.color1)
            if (colorsMatch(r, g, b, lockColor.r, lockColor.g, lockColor.b)) {
              shouldLock = true
              break
            }
          } else if (rule.type === "swap" && !shouldLock) {
            const fromColor = hexToRgb(rule.color1)
            const toColor = hexToRgb(rule.color2)
            const ruleTolerance =
              typeof rule.tolerance === "number"
                ? Math.max(0, Math.min(255, Math.round(rule.tolerance * 255)))
                : undefined
            const tol = typeof ruleTolerance === "number" ? ruleTolerance : 30
            if (colorsMatch(r, g, b, fromColor.r, fromColor.g, fromColor.b, tol)) {
              data[i] = toColor.r
              data[i + 1] = toColor.g
              data[i + 2] = toColor.b
              break
            }
          }
        }
      }

      ctx.putImageData(imageData, 0, 0)
      canvasToObjectUrl(canvas).then(resolve)
    }
    img.src = imageUrl
  })
}

function hexToRgb(hex: string) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  return result
    ? {
        r: Number.parseInt(result[1], 16),
        g: Number.parseInt(result[2], 16),
        b: Number.parseInt(result[3], 16),
      }
    : { r: 0, g: 0, b: 0 }
}

function hexToRgb01(hex: string): [number, number, number] {
  const { r, g, b } = hexToRgb(hex)
  return [r / 255, g / 255, b / 255]
}

function colorsMatch(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number, tolerance = 30) {
  return Math.abs(r1 - r2) <= tolerance && Math.abs(g1 - g2) <= tolerance && Math.abs(b1 - b2) <= tolerance
}

interface ImageItem {
  id: string
  name?: string
  sizeBytes?: number
  original: string
  processed: string | null
  rules: any[]
}

export default function ColorProcessingTool() {
  const [images, setImages] = useState<ImageItem[]>([])
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0)
  const activeImageIndexRef = useRef(0)
  const [isPickingColor, setIsPickingColor] = useState(false)
  const [colorTarget, setColorTarget] = useState<1 | 2 | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [webglImageEl, setWebglImageEl] = useState<HTMLImageElement | null>(null)
  const galleryBarRef = useRef<HTMLDivElement | null>(null)
  const [galleryBarHeight, setGalleryBarHeight] = useState(0)
  const [galleryBarTop, setGalleryBarTop] = useState(0)
  const [isGalleryBarFixed, setIsGalleryBarFixed] = useState(false)
  const [isGalleryBarVisible, setIsGalleryBarVisible] = useState(true)
  const webglCanvasRef = useRef<HTMLCanvasElement>(null)
  const { render, setLockMask } = useColorEngine(webglCanvasRef, webglImageEl)
  const [swapDraftRule, setSwapDraftRule] = useState<any | null>(null)
  const lockMaskCacheKeyRef = useRef<string>("")
  const lastPreviewDataUrlAtRef = useRef(0)

  const [exportDialogOpen, setExportDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [syncRulesToAll, setSyncRulesToAll] = useState(true)

  const activeImage = images[activeImageIndex] || null
  const uploadedImage = activeImage?.original || null
  const processedImage = activeImage?.processed || null
  const activeRules = activeImage?.rules || []

  useEffect(() => {
    activeImageIndexRef.current = activeImageIndex
  }, [activeImageIndex])

  useEffect(() => {
    if (images.length === 0) return
    // 导入图片后回到顶部，确保上边栏可见
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior })
    setIsGalleryBarVisible(true)
  }, [images.length])

  useEffect(() => {
    const measure = () => {
      const el = galleryBarRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      setGalleryBarHeight(rect.height)
      setGalleryBarTop(rect.top + (window.scrollY || window.pageYOffset))
    }
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])

  useEffect(() => {
    const onScroll = () => {
      const scrolled = (window.scrollY || window.pageYOffset) > galleryBarTop
      setIsGalleryBarFixed(scrolled)
      if (!scrolled) setIsGalleryBarVisible(true)
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [galleryBarTop])

  useEffect(() => {
    const threshold = 72
    const onMove = (e: MouseEvent) => {
      if (!isGalleryBarFixed) return
      const shouldShow = e.clientY <= threshold
      setIsGalleryBarVisible(shouldShow)
    }
    window.addEventListener("mousemove", onMove)
    return () => window.removeEventListener("mousemove", onMove)
  }, [isGalleryBarFixed])

  const handleSwapDraftChange = useCallback(
    (idx: number, draft: any | null) => {
      const currentIndex = activeImageIndexRef.current
      if (draft) {
        if (currentIndex !== idx) {
          setActiveImageIndex(idx)
          setWebglImageEl(null)
          lockMaskCacheKeyRef.current = ""
        }
        setSwapDraftRule(draft)
        return
      }

      // 只允许当前激活图片清空草稿，避免其他编辑器误清空实时预览
      if (idx === currentIndex) {
        setSwapDraftRule(null)
      }
    },
    [],
  )
  // 全局拖拽上传
  const [isGlobalDragging, setIsGlobalDragging] = useState(false)
  const dragCounterRef = useRef(0)
  const [pendingDropFiles, setPendingDropFiles] = useState<File[]>([])
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false)

  const hasUnsavedLocalImage = useMemo(() => {
    return images.length > 0 && (images.some((img) => (img.rules?.length || 0) > 0) || images.some((img) => img.processed))
  }, [images])

  const addImages = async (files: File[]) => {
    const newItems = files.map((file) => ({
      id: Math.random().toString(36).substr(2, 9),
      name: file.name,
      sizeBytes: file.size,
      original: fileToObjectUrl(file),
      processed: null,
      rules: [],
    }))
    setImages((prev) => [...prev, ...newItems])
  }

  const applyNewImages = async (files: File[]) => {
    // 释放旧 objectURL，避免内存不断增长
    images.forEach((img) => {
      if (img.original?.startsWith("blob:")) URL.revokeObjectURL(img.original)
      if (img.processed?.startsWith("blob:")) URL.revokeObjectURL(img.processed)
    })

    const newItems = files.map((file) => ({
      id: Math.random().toString(36).substr(2, 9),
      name: file.name,
      sizeBytes: file.size,
      original: fileToObjectUrl(file),
      processed: null,
      rules: [],
    }))
    setIsPickingColor(false)
    setColorTarget(null)
    setSwapDraftRule(null)
    setWebglImageEl(null)
    lockMaskCacheKeyRef.current = ""
    setImages(newItems)
    setActiveImageIndex(0)
  }

  const handleImageUpload = (files: File[]) => {
    addImages(files)
  }

  useEffect(() => {
    const hasImageFile = (dt: DataTransfer | null) => {
      const items = dt?.items
      if (!items) return false
      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        if (it.kind === "file" && it.type.startsWith("image/")) return true
      }
      return false
    }

    const onDragEnter = (e: DragEvent) => {
      if (!hasImageFile(e.dataTransfer)) return
      e.preventDefault()
      dragCounterRef.current += 1
      setIsGlobalDragging(true)
    }

    const onDragOver = (e: DragEvent) => {
      if (!hasImageFile(e.dataTransfer)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"
      setIsGlobalDragging(true)
    }

    const onDragLeave = (e: DragEvent) => {
      if (!hasImageFile(e.dataTransfer)) return
      e.preventDefault()
      dragCounterRef.current -= 1
      if (dragCounterRef.current <= 0) {
        dragCounterRef.current = 0
        setIsGlobalDragging(false)
      }
    }

    const onDrop = async (e: DragEvent) => {
      if (!hasImageFile(e.dataTransfer)) return
      e.preventDefault()
      dragCounterRef.current = 0
      setIsGlobalDragging(false)

      const files = e.dataTransfer?.files
      if (!files || files.length === 0) return
      const imageFiles = Array.from(files).filter((f) => f.type.startsWith("image/"))
      if (imageFiles.length === 0) return

      await addImages(imageFiles)
      toast.success(`已追加导入 ${imageFiles.length} 张图片`)
    }

    window.addEventListener("dragenter", onDragEnter, true)
    window.addEventListener("dragover", onDragOver, true)
    window.addEventListener("dragleave", onDragLeave, true)
    window.addEventListener("drop", onDrop, true)

    return () => {
      window.removeEventListener("dragenter", onDragEnter, true)
      window.removeEventListener("dragover", onDragOver, true)
      window.removeEventListener("dragleave", onDragLeave, true)
      window.removeEventListener("drop", onDrop, true)
    }
  }, [hasUnsavedLocalImage])

  // 仅当 lock 规则变化（或图片变化）时，预计算并上传 lockMask（R=255 表示锁定）
  useEffect(() => {
    if (!uploadedImage || !webglImageEl) return

    const lockRules = activeRules.filter((r) => r?.type === "lock")
    const key = `${activeImage?.id || ""}::${uploadedImage}::${lockRules.map((r) => r.color1).join("|")}`
    if (lockMaskCacheKeyRef.current === key) return
    lockMaskCacheKeyRef.current = key

    const w = webglImageEl.naturalWidth || webglImageEl.width
    const h = webglImageEl.naturalHeight || webglImageEl.height
    if (!w || !h) return

    // 如果没有 lock，上传全 0 mask
    if (lockRules.length === 0) {
      setLockMask?.({ width: w, height: h, data: new Uint8Array(w * h * 4) })
      return
    }

    const canvas = document.createElement("canvas")
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return
    ctx.drawImage(webglImageEl, 0, 0, w, h)

    const imgData = ctx.getImageData(0, 0, w, h)
    const data = imgData.data

    const lockRgb = lockRules.map((r) => hexToRgb(r.color1))
    const out = new Uint8Array(w * h * 4)
    const tol = 30 // 与 CPU 逻辑保持一致

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]

      let locked = false
      for (const c of lockRgb) {
        if (Math.abs(r - c.r) <= tol && Math.abs(g - c.g) <= tol && Math.abs(b - c.b) <= tol) {
          locked = true
          break
        }
      }

      if (locked) {
        out[i] = 255
        out[i + 1] = 255
        out[i + 2] = 255
        out[i + 3] = 255
      } else {
        out[i] = 0
        out[i + 1] = 0
        out[i + 2] = 0
        out[i + 3] = 255
      }
    }

    setLockMask?.({ width: w, height: h, data: out })
  }, [uploadedImage, webglImageEl, activeImage?.id, activeRules, setLockMask])

  useEffect(() => {
    let cancelled = false
    let rafId: number | null = null

    // 仅当前操作图片参与实时预览（含草稿规则）
    const effectiveRules = [...activeRules, ...(swapDraftRule ? [swapDraftRule] : [])]

    if (!uploadedImage || effectiveRules.length === 0) {
      // 避免无限更新：只有当当前图片 processed 不是 null 时才清空
      setImages((prev) => {
        const cur = prev[activeImageIndex]
        if (!cur || cur.processed === null) return prev
        return prev.map((img, idx) => (idx === activeImageIndex ? { ...img, processed: null } : img))
      })
      return
    }

    const run = () => {
      const hasLockRule = effectiveRules.some((r) => r?.type === "lock")
      const hasSwapRule = effectiveRules.some((r) => r?.type === "swap")
      const isDraftPreview = Boolean(swapDraftRule && (swapDraftRule as any).__draft)

      if (!isDraftPreview) setIsProcessing(true)

      // 优先使用 WebGL（GPU）来处理 swap（无论是否包含 lock），以支持边缘羽化（softness）
      // lock 的保护通过 lockMask 在 shader 内生效
      if (hasSwapRule && webglCanvasRef.current && webglImageEl) {
        try {
          let source: HTMLImageElement | HTMLCanvasElement = webglImageEl

          for (const rule of effectiveRules) {
            if (rule.type !== "swap") continue
            const tolerance01 = typeof rule.tolerance === "number" ? rule.tolerance : 0.12
            const softness01 = typeof rule.softness === "number" ? rule.softness : 0.05

            render?.({
              source,
              targetColor: hexToRgb01(rule.color1),
              replaceColor: hexToRgb01(rule.color2),
              tolerance: tolerance01,
              softness: softness01,
            })

            source = webglCanvasRef.current
          }

          // 性能优化：草稿预览时限制生成输出频率（生成图片文件非常昂贵）
          // const now = typeof performance !== "undefined" ? performance.now() : Date.now()
          // if (isDraftPreview && now - lastPreviewDataUrlAtRef.current < 140) {
          //   if (!cancelled) setIsProcessing(false)
          //   return
          // }
          // lastPreviewDataUrlAtRef.current = now

          canvasToObjectUrl(webglCanvasRef.current).then((result) => {
          if (!cancelled) {
            setImages((prev) =>
              prev.map((img, idx) => {
                if (idx !== activeImageIndex) return img
                if (img.processed?.startsWith("blob:")) URL.revokeObjectURL(img.processed)
                return { ...img, processed: result }
              })
            )
            setIsProcessing(false)
          }
          })
        } catch {
          // 草稿预览阶段如果 WebGL 出错，不要每帧回退 CPU（会卡死），等用户提交规则再回退
          if (isDraftPreview) {
            if (!cancelled) setIsProcessing(false)
            return
          }
          // 回退到 CPU（仅在非草稿提交时）
          applyColorRules(uploadedImage!, effectiveRules).then((result) => {
            if (cancelled) return
            setImages((prev) =>
              prev.map((img, idx) => {
                if (idx !== activeImageIndex) return img
                if (img.processed?.startsWith("blob:")) URL.revokeObjectURL(img.processed)
                return { ...img, processed: result }
              })
            )
            setIsProcessing(false)
          })
        }
        return
      }

      // 其它情况（包含 lock 等）走原来的 CPU 处理
      applyColorRules(uploadedImage!, effectiveRules).then((result) => {
        if (cancelled) return
        setImages((prev) =>
          prev.map((img, idx) => {
            if (idx !== activeImageIndex) return img
            if (img.processed?.startsWith("blob:")) URL.revokeObjectURL(img.processed)
            return { ...img, processed: result }
          })
        )
        setIsProcessing(false)
      })
    }

    // 拖动滑条会频繁触发：用 RAF 轻量节流，保证实时但不抖
    rafId = window.requestAnimationFrame(run)

    return () => {
      cancelled = true
      if (rafId != null) window.cancelAnimationFrame(rafId)
    }
  }, [uploadedImage, activeImageIndex, activeRules, swapDraftRule, webglImageEl, render])

  const currentDisplayImage = processedImage || uploadedImage

  const handleColorPicked = (color: string) => {
    window.dispatchEvent(new CustomEvent("colorPicked", { detail: { color } }))
    setIsPickingColor(false)
    setColorTarget(null)
  }

  const handlePickColorMode = (isActive: boolean, target: 1 | 2 | null) => {
    setIsPickingColor(isActive)
    setColorTarget(target)
  }

  const handleBatchExport = (selectedIds: string[]) => {
    const imagesToExport = images.filter((img) => selectedIds.includes(img.id))
    
    imagesToExport.forEach((img, index) => {
      setTimeout(() => {
        const link = document.createElement("a")
        link.href = img.processed || img.original
        link.download = `processed_${index + 1}.png`
        link.click()
      }, index * 200)
    })

    toast.success(`已开始导出 ${imagesToExport.length} 张图片`)
  }

  const handleBatchDelete = (selectedIds: string[]) => {
    const newImages = images.filter((img) => !selectedIds.includes(img.id))
    setImages(newImages)
    
    // 如果删除的是当前选中的图，重置索引
    if (newImages.length === 0) {
      setActiveImageIndex(0)
    } else if (activeImageIndex >= newImages.length) {
      setActiveImageIndex(newImages.length - 1)
    }
    
    toast.success(`已删除 ${selectedIds.length} 张图片`)
  }

  const removeImageAtIndex = (idx: number) => {
    const newImages = [...images]
    const removed = newImages[idx]
    newImages.splice(idx, 1)
    setImages(newImages)

    // 释放 objectURL，避免内存泄漏
    if (removed?.original?.startsWith("blob:")) URL.revokeObjectURL(removed.original)
    if (removed?.processed?.startsWith("blob:")) URL.revokeObjectURL(removed.processed)
    
    if (idx === activeImageIndex) {
      if (newImages.length === 0) {
        setActiveImageIndex(0)
      } else {
        setActiveImageIndex(Math.max(0, Math.min(idx, newImages.length - 1)))
      }
    } else if (idx < activeImageIndex) {
      setActiveImageIndex(activeImageIndex - 1)
    }
    
    setWebglImageEl(null)
    lockMaskCacheKeyRef.current = ""
  }

  const updateRulesForImage = (idx: number, nextRules: any[]) => {
    setImages((prev) => prev.map((img, i) => (i === idx ? { ...img, rules: nextRules } : img)))
  }

  // 提交规则（点击“添加规则”时调用）：可选同步到全部图片，并批量更新非当前行的 processed
  const commitRuleFromImage = async (idx: number, rule: any) => {
    // 确保当前操作行优先
    if (activeImageIndex !== idx) {
      setActiveImageIndex(idx)
      setWebglImageEl(null)
      lockMaskCacheKeyRef.current = ""
    }
    setSwapDraftRule(null)

    const ruleWithId = { ...rule, id: Date.now() }

    // 用当前闭包的 images 生成快照，避免异步处理时取到旧规则
    const shouldSync = rule?.type === "swap" && syncRulesToAll

    const nextImagesSnapshot: ImageItem[] = images.map((img, i) => {
      const baseRules = img.rules || []
      if (shouldSync) {
        return { ...img, rules: [...baseRules, ruleWithId] }
      }
      if (i === idx) {
        return { ...img, rules: [...baseRules, ruleWithId] }
      }
      return img
    })

    setImages(nextImagesSnapshot)

    // 非当前行只在提交规则后才更新 processed（满足步骤三）
    const targets = shouldSync
      ? nextImagesSnapshot.map((_, i) => i).filter((i) => i !== idx)
      : []

    if (targets.length === 0) return

    // 逐张 CPU 处理，避免占用当前行 WebGL 实时体验
    for (const i of targets) {
      try {
        const res = await applyColorRules(nextImagesSnapshot[i].original, nextImagesSnapshot[i].rules)
        setImages((prev) => prev.map((img, j) => (j === i ? { ...img, processed: res } : img)))
      } catch {
        // ignore single image failure
      }
    }
  }

  return (
    <div className="min-h-screen bg-background">
      {/* 全局拖拽提示层 */}
      {isGlobalDragging && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[1px]">
          <div className="rounded-xl border border-border bg-card px-8 py-6 shadow-xl">
            <p className="text-sm font-medium text-foreground">松手即可导入图片</p>
            <p className="mt-1 text-xs text-muted-foreground">支持 JPG / PNG / GIF</p>
          </div>
        </div>
      )}

      {/* 替换确认弹窗 */}
      <AlertDialog open={confirmReplaceOpen} onOpenChange={setConfirmReplaceOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>本地图片未保存，是否继续？</AlertDialogTitle>
            <AlertDialogDescription>
              保留规则但重新导入新图片。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setPendingDropFiles([])
              }}
            >
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                const fs = pendingDropFiles
                setPendingDropFiles([])
                setConfirmReplaceOpen(false)
                if (fs.length > 0) await applyNewImages(fs)
              }}
            >
              继续
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 批量导出弹窗 */}
      <BatchOperationDialog
        isOpen={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        images={images}
        title="批量导出图片"
        description="选择需要导出的图片。建议在导出前确保规则已应用。"
        confirmText="导出选中的图片"
        icon="export"
        onConfirm={handleBatchExport}
      />

      {/* 批量删除弹窗 */}
      <BatchOperationDialog
        isOpen={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        images={images}
        title="批量删除图片"
        description="确定要从列表中移除选中的图片吗？此操作不可撤销。"
        confirmText="删除选中的图片"
        confirmVariant="destructive"
        icon="delete"
        onConfirm={handleBatchDelete}
      />

      {/* WebGL 渲染容器 */}
      {uploadedImage && (
        <>
          <img
            key={activeImageIndex}
            src={uploadedImage}
            alt=""
            className="hidden"
            crossOrigin="anonymous"
            onLoad={(e) => setWebglImageEl(e.currentTarget)}
          />
          <canvas ref={webglCanvasRef} className="hidden" />
        </>
      )}
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <div>
              <h1 className="text-lg font-semibold text-foreground">颜色处理工具</h1>
              <p className="text-xs text-muted-foreground">智能图片颜色转换与编辑</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-6 py-8">
        {images.length === 0 ? (
          <div className="space-y-6">
            <div className="rounded-xl border border-border bg-card p-6">
              <div className="flex items-start justify-between gap-6">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">欢迎使用快捷图形编辑器！</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    上传图片后，你可以用<strong>吸色 + 规则</strong>的方式批量替换颜色，并用 WebGL 实时预览获得更自然的边缘效果。
                  </p>
                </div>
                {/* <img
                  src="/placeholder-logo.svg"
                  alt="logo"
                  className="h-10 w-10 shrink-0 opacity-80"
                /> */}
              </div>
            </div>

            <ImageUpload uploadedImage={null} onImageUpload={handleImageUpload} />

            <div className="rounded-xl border border-border bg-card p-6">
              <Accordion type="single" collapsible defaultValue="features">
                <AccordionItem value="features">
                  <AccordionTrigger>功能一览</AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-3 text-sm text-muted-foreground">
                      <ul className="list-disc pl-5 space-y-1">
                        <li>像素级吸色：十字准星 + 局部放大镜，准确锁定目标颜色。</li>
                        <li>颜色互换：可调“识别容差 / 边缘识别”，WebGL 实时预览。</li>
                        <li>固定颜色（Lock）：保护原图像素不被互换规则影响。</li>
                        <li>多图批处理：一套规则可同步到多张图片，并批量导出/删除。</li>
                      </ul>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="examples">
                  <AccordionTrigger>示例与使用步骤</AccordionTrigger>
                  <AccordionContent>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-lg border border-border bg-secondary/10 p-4">
                        <p className="text-sm font-medium text-foreground">快速上手</p>
                        <ol className="mt-2 list-decimal pl-5 text-sm text-muted-foreground space-y-1">
                          <li>上传一张或多张图片</li>
                          <li>点击“从图片吸色”在预览上取色</li>
                          <li>选择“改变颜色”，调节容差/边缘</li>
                          <li>点击“添加规则”，可选择是否同步到全局</li>
                          <li>批量导出处理结果</li>
                        </ol>
                      </div>
                      <div className="rounded-lg border border-border bg-secondary/10 p-4">
                        <p className="text-sm font-medium text-foreground">示例图</p>
                        <img
                          src="/placeholder-logo.png"
                          alt="example"
                          className="mt-2 w-full rounded-md border border-border object-contain bg-background"
                        />
                        <p className="mt-2 text-xs text-muted-foreground">你可以把这里替换成真实产品截图（放到 public/ 即可）。</p>
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="contact">
                  <AccordionTrigger>联系与反馈</AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 text-sm text-muted-foreground">
                      <p>需要定制功能/反馈问题，可以通过以下方式联系开发者：</p>
                      <ul className="list-disc pl-5 space-y-1">
                        <li>邮箱：<span className="font-mono">dev@example.com</span></li>
                        <li>微信/钉钉：<span className="font-mono">your-id</span></li>
                      </ul>
                      <p className="text-xs text-muted-foreground">把上述联系方式改成你的真实信息即可。</p>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Gallery / Thumbnails */}
            {isGalleryBarFixed && <div style={{ height: galleryBarHeight }} />}
            <div
              ref={galleryBarRef}
              className={`flex items-center gap-4 transition-transform duration-200 ${
                isGalleryBarFixed
                  ? `fixed top-0 left-0 right-0 z-40 bg-background/95 backdrop-blur border-b border-border ${
                      isGalleryBarVisible ? "translate-y-0" : "-translate-y-full"
                    }`
                  : ""
              }`}
            >
              <div className="flex flex-1 gap-4 overflow-x-auto pb-2 scrollbar-hide">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    onClick={() => {
                      setActiveImageIndex(idx)
                      setWebglImageEl(null) // 切换图片时重置 element 触发重新初始化
                      lockMaskCacheKeyRef.current = ""
                      const row = document.getElementById(`image-row-${idx}`)
                      row?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }}
                    className={`group relative h-20 w-32 flex-shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition-all ${
                      activeImageIndex === idx ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-primary/50"
                    }`}
                  >
                    <img src={img.processed || img.original} alt="" className="h-full w-full object-cover" />
                    {activeImageIndex === idx && (
                      <div className="absolute inset-0 bg-primary/10" />
                    )}
                    {/* Hover Delete Button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        removeImageAtIndex(idx)
                      }}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 hover:bg-destructive/90"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                <div className="flex h-20 w-32 flex-shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-border hover:bg-secondary/50">
                  <label htmlFor="gallery-add" className="flex h-full w-full cursor-pointer items-center justify-center">
                    <Plus className="h-6 w-6 text-muted-foreground" />
                  </label>
                  <input
                    id="gallery-add"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const files = e.target.files
                      if (files) addImages(Array.from(files))
                    }}
                    className="hidden"
                    multiple
                  />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Button 
                  variant="outline" 
                  size="sm"
                  className="h-9 w-32 flex gap-2 border-primary/50 text-primary hover:bg-primary/5 shadow-sm"
                  onClick={() => setExportDialogOpen(true)}
                >
                  <Download className="h-4 w-4" />
                  <span className="text-xs font-semibold">批量导出</span>
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  className="h-9 w-32 flex gap-2 border-destructive/50 text-destructive hover:bg-destructive/5 shadow-sm"
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  <Trash2 className="h-4 w-4" />
                  <span className="text-xs font-semibold">批量删除</span>
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-12">
              {/* Vertical List of Image-Rule Pairs */}
              {images.slice(0, 5).map((img, idx) => (
                <div 
                  key={img.id} 
                  id={`image-row-${idx}`}
                  className={`scroll-mt-28 flex gap-8 items-start border-b border-border/50 pb-12 transition-opacity ${
                    isPickingColor && activeImageIndex !== idx ? "opacity-50 grayscale-[0.5]" : "opacity-100"
                  }`}
                  onClick={() => {
                    if (activeImageIndex !== idx) {
                      setActiveImageIndex(idx)
                      setWebglImageEl(null)
                      lockMaskCacheKeyRef.current = ""
                    }
                  }}
                >
                  {/* Left - Image Preview (Limited width/height) */}
                  <div className="w-[55%] sticky top-24">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground bg-secondary/50 px-2 py-1 rounded">
                        图片 #{idx + 1}: {img.name || `image_${idx + 1}`}
                      </span>
                      {activeImageIndex === idx && (
                        <span className="flex items-center gap-1 text-[10px] text-primary animate-pulse">
                          <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                          正在操作中
                        </span>
                      )}
                    </div>
              <ImagePreview
                      image={img.original}
                      processedImage={img.processed}
                      rules={img.rules || []}
                      onImageChange={() => removeImageAtIndex(idx)}
                      isPickingColor={isPickingColor && activeImageIndex === idx}
                onColorPicked={handleColorPicked}
              />
            </div>

                  {/* Right - Rules Panel (Min height ensured) */}
                  <div className="flex-1 min-h-[600px] flex flex-col border-l border-border/30 pl-8">
              <RulePanel
                      rules={img.rules || []}
                      onRulesChange={(next) => updateRulesForImage(idx, next)}
                      onAddRule={(rule) => commitRuleFromImage(idx, rule)}
                      imageIndex={idx}
                      syncRulesToAll={activeImageIndex === idx ? syncRulesToAll : undefined}
                      onSyncRulesToAllChange={activeImageIndex === idx ? setSyncRulesToAll : undefined}
                      originalImage={img.original}
                      currentDisplayImage={img.processed || img.original}
                      isPickingColor={isPickingColor && activeImageIndex === idx}
                colorTarget={colorTarget}
                onPickColorMode={handlePickColorMode}
                      setIsPickingColor={setIsPickingColor}
                      setColorTarget={setColorTarget}
                      onSwapDraftChange={handleSwapDraftChange}
                    />
                  </div>
                </div>
              ))}

              {images.length > 5 && (
                <div className="p-8 text-center border-2 border-dashed rounded-xl bg-secondary/10">
                  <p className="text-sm text-muted-foreground">
                    为了性能体验，目前仅显示前 5 张图片。您可以导出已处理的图片或移除不需要的图片来查看更多。
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
