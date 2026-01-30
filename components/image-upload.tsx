"use client"

import type React from "react"

import { useCallback } from "react"
import { Upload, ImageIcon } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

interface ImageUploadProps {
  uploadedImage: string | null
  onImageUpload: (files: File[]) => void
}

export function ImageUpload({ uploadedImage, onImageUpload }: ImageUploadProps) {
  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files
      if (files && files.length > 0) {
        onImageUpload(Array.from(files).filter((f) => f.type.startsWith("image/")))
      }
    },
    [onImageUpload],
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      const files = e.dataTransfer.files
      if (files && files.length > 0) {
        const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"))
        if (imageFiles.length > 0) {
          onImageUpload(imageFiles)
        }
      }
    },
    [onImageUpload],
  )

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
  }, [])

  return (
    <Card className="overflow-hidden border-2 border-dashed border-border bg-card">
      <div onDrop={handleDrop} onDragOver={handleDragOver} className="relative">
        {!uploadedImage ? (
          <div className="flex flex-col items-center justify-center px-6 py-16">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
              <ImageIcon className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="mb-2 text-base font-medium text-foreground">上传图片</h3>
            <p className="mb-6 text-center text-sm text-muted-foreground">
              拖拽图片到此处或点击按钮选择文件
              <br />
              支持 JPG, PNG, GIF 格式
            </p>
            <label htmlFor="file-upload">
              <Button asChild>
                <span className="cursor-pointer">
                  <Upload className="mr-2 h-4 w-4" />
                  选择图片
                </span>
              </Button>
            </label>
            <input id="file-upload" type="file" accept="image/*" onChange={handleFileChange} className="hidden" multiple />
          </div>
        ) : (
          <div className="relative">
            <img src={uploadedImage || "/placeholder.svg"} alt="Uploaded" className="h-auto w-full" />
            <div className="absolute right-4 top-4">
              <label htmlFor="file-reupload">
                <Button size="sm" variant="secondary" asChild>
                  <span className="cursor-pointer">
                    <Upload className="mr-2 h-3 w-3" />
                    追加上传
                  </span>
                </Button>
              </label>
              <input id="file-reupload" type="file" accept="image/*" onChange={handleFileChange} className="hidden" multiple />
            </div>
          </div>
        )}
      </div>
    </Card>
  )
}
