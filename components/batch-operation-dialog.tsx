"use client"

import { useState, useEffect } from "react"
import { Check, Trash2, Download } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"

export interface ImageItem {
  id: string
  original: string
  processed: string | null
}

interface BatchOperationDialogProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  images: ImageItem[]
  title: string
  description: string
  confirmText: string
  confirmVariant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link"
  icon?: "export" | "delete"
  onConfirm: (selectedIds: string[]) => void
}

export function BatchOperationDialog({
  isOpen,
  onOpenChange,
  images,
  title,
  description,
  confirmText,
  confirmVariant = "default",
  icon,
  onConfirm,
}: BatchOperationDialogProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  // 每次打开时默认全选
  useEffect(() => {
    if (isOpen) {
      setSelectedIds(images.map((img) => img.id))
    }
  }, [isOpen, images])

  const toggleSelectAll = () => {
    if (selectedIds.length === images.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(images.map((img) => img.id))
    }
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    )
  }

  const handleConfirm = () => {
    onConfirm(selectedIds)
    onOpenChange(false)
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {icon === "export" && <Download className="h-5 w-5 text-primary" />}
            {icon === "delete" && <Trash2 className="h-5 w-5 text-destructive" />}
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <div className="flex items-center justify-between mb-4 bg-secondary/20 p-2 rounded-lg">
            <span className="text-sm font-medium">
              已选择 <span className="text-primary">{selectedIds.length}</span> / {images.length} 张图片
            </span>
            <Button variant="ghost" size="sm" onClick={toggleSelectAll} className="h-8">
              {selectedIds.length === images.length ? "取消全选" : "全选所有"}
            </Button>
          </div>

          <ScrollArea className="h-[350px] pr-4">
            <div className="grid grid-cols-3 gap-4">
              {images.map((img) => (
                <div
                  key={img.id}
                  className={`relative group cursor-pointer rounded-lg border-2 transition-all hover:shadow-md ${
                    selectedIds.includes(img.id) ? "border-primary bg-primary/5" : "border-border"
                  }`}
                  onClick={() => toggleSelect(img.id)}
                >
                  <div className="aspect-video relative overflow-hidden rounded-t-md bg-black/5">
                    <img
                      src={img.processed || img.original}
                      alt=""
                      className="h-full w-full object-contain"
                    />
                    {selectedIds.includes(img.id) && (
                      <div className="absolute inset-0 bg-primary/10 flex items-center justify-center">
                        <div className="bg-primary text-primary-foreground rounded-full p-1 shadow-lg scale-110">
                          <Check className="h-4 w-4" />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="p-2 flex items-center justify-between bg-card rounded-b-md">
                    <span className="text-[10px] font-medium text-muted-foreground truncate max-w-[100px]">
                      {img.processed ? "✨ 已处理" : "📄 原图"}
                    </span>
                    <Checkbox
                      checked={selectedIds.includes(img.id)}
                      onCheckedChange={() => {}} // 已经在 div onClick 中处理
                    />
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            variant={confirmVariant}
            onClick={handleConfirm}
            disabled={selectedIds.length === 0}
            className="min-w-[100px]"
          >
            {confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


