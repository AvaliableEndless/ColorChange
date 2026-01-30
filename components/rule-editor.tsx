"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Pipette, Lock, ArrowRightLeft } from "lucide-react"
import { toast } from "sonner"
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

interface RuleEditorProps {
  onAdd: (rule: any) => void
  onCancel: () => void
  onPickColorMode: (isActive: boolean, colorTarget: 1 | 2 | null) => void
  isPickingColor?: boolean
  colorTarget?: 1 | 2 | null
  onSwapDraftChange?: (draft: any | null) => void
  syncRulesToAll?: boolean
  onSyncRulesToAllChange?: (checked: boolean) => void
  isLargeImage?: boolean
  disableLivePreview?: boolean
  onDisableLivePreviewChange?: (disabled: boolean) => void
}

export function RuleEditor({
  onAdd,
  onCancel,
  onPickColorMode,
  isPickingColor,
  colorTarget,
  onSwapDraftChange,
  syncRulesToAll,
  onSyncRulesToAllChange,
  isLargeImage,
  disableLivePreview,
  onDisableLivePreviewChange,
}: RuleEditorProps) {
  const [ruleType, setRuleType] = useState<"lock" | "swap">("lock")
  const [color1, setColor1] = useState("#000000")
  const [color2, setColor2] = useState("#ffffff")
  // 互换模式参数（百分比进度条）
  const [tolerancePct, setTolerancePct] = useState<number[]>([20])
  const [softnessPct, setSoftnessPct] = useState<number[]>([15])
  const [openLargeImgDialog, setOpenLargeImgDialog] = useState(false)

  // 实时预览：把互换规则作为“草稿规则”上报给父层
  useEffect(() => {
    if (ruleType !== "swap" || disableLivePreview) {
      onSwapDraftChange?.(null)
      return
    }
    const tolerance = (tolerancePct[0] / 100) * 0.6
    const softness = (softnessPct[0] / 100) * 0.3
    onSwapDraftChange?.({ type: "swap", color1, color2, tolerance, softness, __draft: true })
  }, [ruleType, color1, color2, tolerancePct, softnessPct, onSwapDraftChange])

  // 当选择“改变颜色/交换颜色”且图片过大时，提示关闭实时预览
  useEffect(() => {
    if (ruleType !== "swap") return
    if (!isLargeImage) return
    if (disableLivePreview) return
    setOpenLargeImgDialog(true)
  }, [ruleType, isLargeImage, disableLivePreview])

  const handlePickColor1 = () => {
    const newState = colorTarget !== 1
    onPickColorMode(newState, newState ? 1 : null)
  }

  const handlePickColor2 = () => {
    const newState = colorTarget !== 2
    onPickColorMode(newState, newState ? 2 : null)
  }

  useEffect(() => {
    const handleColorPick = (e: CustomEvent) => {
      if (colorTarget === 1) {
        setColor1(e.detail.color)
      } else if (colorTarget === 2) {
        setColor2(e.detail.color)
      }
      onPickColorMode(false, null)
    }

    window.addEventListener("colorPicked" as any, handleColorPick)
    return () => window.removeEventListener("colorPicked" as any, handleColorPick)
  }, [colorTarget, onPickColorMode])

  const handleSubmit = () => {
    toast("已添加规则", {
      duration: 3000,
    })
    
    if (ruleType === "lock") {
      onAdd({ type: "lock", color1: color1 })
    } else {
      // WebGL：distance(color.rgb, target) 通常在 0~1.x，这里给一个合理的映射范围
      const tolerance = (tolerancePct[0] / 100) * 0.6
      const softness = (softnessPct[0] / 100) * 0.3
      onAdd({ type: "swap", color1: color1, color2: color2, tolerance, softness })
    }
  }

  return (
    <div className="space-y-4">
      <AlertDialog open={openLargeImgDialog} onOpenChange={setOpenLargeImgDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>当前图片大于 10MB</AlertDialogTitle>
            <AlertDialogDescription>
              出于性能考虑，不再实时渲染预览，只在“添加规则”后渲染一次。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onDisableLivePreviewChange?.(true)
                setOpenLargeImgDialog(false)
                onSwapDraftChange?.(null)
              }}
            >
              确定
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <RadioGroup value={ruleType} onValueChange={(value) => setRuleType(value as "lock" | "swap")}>
        <div className="flex items-center space-x-2">
          <RadioGroupItem value="lock" id="lock" />
          <Label htmlFor="lock" className="flex items-center gap-2 cursor-pointer">
            <Lock className="h-4 w-4" />
            固定颜色（保持不变）
          </Label>
        </div>
        <div className="flex items-center space-x-2">
          <RadioGroupItem value="swap" id="swap" />
          <div className="flex flex-1 items-center justify-between">
          <Label htmlFor="swap" className="flex items-center gap-2 cursor-pointer">
            <ArrowRightLeft className="h-4 w-4" />
              改变颜色
          </Label>
            {typeof syncRulesToAll === "boolean" && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">添加到全局</span>
                <Switch checked={syncRulesToAll} onCheckedChange={(v) => onSyncRulesToAllChange?.(v)} />
              </div>
            )}
          </div>
        </div>
      </RadioGroup>

      {/* 颜色选择 */}
      <div className="space-y-3">
        <div className="space-y-2">
          <Label>{ruleType === "lock" ? "保持的颜色" : "原始颜色"}</Label>
          <div className="flex gap-2">
            <input
              type="color"
              value={color1}
              onChange={(e) => setColor1(e.target.value)}
              className="h-10 w-20 rounded border border-border cursor-pointer"
            />
            <Button
              type="button"
              variant={colorTarget === 1 ? "default" : "outline"}
              size="sm"
              onClick={handlePickColor1}
              className="flex-1"
            >
              <Pipette className="mr-2 h-4 w-4" />
              {colorTarget === 1 ? "点击左侧图片吸色..." : "从图片吸色"}
            </Button>
          </div>
        </div>

        {ruleType === "swap" && (
          <div className="space-y-2">
            <Label>目标颜色</Label>
            <div className="flex gap-2">
              <input
                type="color"
                value={color2}
                onChange={(e) => setColor2(e.target.value)}
                className="h-10 w-20 rounded border border-border cursor-pointer"
              />
              <Button
                type="button"
                variant={colorTarget === 2 ? "default" : "outline"}
                size="sm"
                onClick={handlePickColor2}
                className="flex-1"
              >
                <Pipette className="mr-2 h-4 w-4" />
                {colorTarget === 2 ? "点击左侧图片吸色..." : "从图片吸色"}
              </Button>
            </div>
          </div>
        )}

        {/* 互换模式高级参数 */}
        {ruleType === "swap" && (
          <div className="space-y-4 rounded-lg border border-border bg-secondary/10 p-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">识别容差</Label>
                <span className="text-xs font-mono text-muted-foreground">{tolerancePct[0]}%</span>
              </div>
              <Slider value={tolerancePct} onValueChange={setTolerancePct} min={0} max={100} step={1} />
              <p className="text-[11px] text-muted-foreground">容差越大，越容易把“相近色”也识别为目标色。</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">边缘识别</Label>
                <span className="text-xs font-mono text-muted-foreground">{softnessPct[0]}%</span>
              </div>
              <Slider value={softnessPct} onValueChange={setSoftnessPct} min={0} max={100} step={1} />
              <p className="text-[11px] text-muted-foreground">越高边缘越柔和（羽化更明显），越低边缘越“硬”。</p>
            </div>
          </div>
        )}
      </div>

      {/* 操作按钮 */}
      <div className="flex gap-2 pt-2">
        <Button onClick={handleSubmit} className="flex-1">
          添加规则
        </Button>
      </div>
    </div>
  )
}
