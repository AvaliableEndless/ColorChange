"use client"

import { useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { RuleList } from "@/components/rule-list"
import { RuleEditor } from "@/components/rule-editor"
import { Plus, Settings2, ChevronDown, ChevronUp } from "lucide-react"

interface RulePanelProps {
  rules: any[]
  onRulesChange: (rules: any[]) => void
  onAddRule?: (rule: any) => void
  syncRulesToAll?: boolean
  onSyncRulesToAllChange?: (checked: boolean) => void
  originalImage: string | null
  currentDisplayImage: string | null
  isPickingColor: boolean
  colorTarget: 1 | 2 | null
  onPickColorMode: (isActive: boolean, target: 1 | 2 | null) => void
  setIsPickingColor: (isActive: boolean) => void
  setColorTarget: (target: 1 | 2 | null) => void
  onSwapDraftChange?: (draft: any | null) => void
  isLargeImage?: boolean
  disableLivePreview?: boolean
  onDisableLivePreviewChange?: (disabled: boolean) => void
}

export function RulePanel({
  rules,
  onRulesChange,
  onAddRule,
  syncRulesToAll,
  onSyncRulesToAllChange,
  originalImage,
  currentDisplayImage,
  isPickingColor,
  colorTarget,
  onPickColorMode,
  setIsPickingColor,
  setColorTarget,
  onSwapDraftChange,
  isLargeImage,
  disableLivePreview,
  onDisableLivePreviewChange,
}: RulePanelProps) {
  const [isEditorOpen, setIsEditorOpen] = useState(true)

  const handleAddRule = (rule: any) => {
    if (onAddRule) {
      onAddRule(rule)
      return
    }
    onRulesChange([...rules, { ...rule, id: Date.now() }])
  }

  const handleDeleteRule = (id: number) => {
    onRulesChange(rules.filter((rule) => rule.id !== id))
  }

  const handleReorderRules = (newRules: any[]) => {
    onRulesChange(newRules)
  }

  const handleColorPicked = (color: string) => {
    // 通过 ref 通知 RuleEditor
    if (colorTarget) {
      // 这将在 RuleEditor 中处理
      setIsPickingColor(false)
      setColorTarget(null)
    }
  }

  return (
    <div className="sticky top-8">
      <Card className="border border-border bg-card">
        <div className="border-b border-border bg-secondary/30 px-4 py-3">
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-medium text-foreground">颜色规则</h3>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">按优先级顺序执行，可拖动调整</p>
        </div>

        <div className="p-4 space-y-4">
          <div className="space-y-2">
            <Button
              onClick={() => {
                const next = !isEditorOpen
                setIsEditorOpen(next)
                if (!next) onSwapDraftChange?.(null)
              }}
              className="w-full"
              variant={isEditorOpen ? "secondary" : "outline"}
            >
              <Plus className="mr-2 h-4 w-4" />
              {isEditorOpen ? "收起编辑器" : "添加规则"}
              {isEditorOpen ? <ChevronUp className="ml-auto h-4 w-4" /> : <ChevronDown className="ml-auto h-4 w-4" />}
            </Button>

            {isEditorOpen && (
              <div className="animate-in slide-in-from-top-2 border border-border rounded-lg bg-secondary/20 p-4">
                <RuleEditor
                  onAdd={handleAddRule}
                  onCancel={() => setIsEditorOpen(false)}
                  onPickColorMode={onPickColorMode}
                  isPickingColor={isPickingColor}
                  colorTarget={colorTarget}
                  onSwapDraftChange={isEditorOpen ? onSwapDraftChange : undefined}
                  syncRulesToAll={syncRulesToAll}
                  onSyncRulesToAllChange={onSyncRulesToAllChange}
                  isLargeImage={isLargeImage}
                  disableLivePreview={disableLivePreview}
                  onDisableLivePreviewChange={onDisableLivePreviewChange}
                />
              </div>
            )}
          </div>

          {/* 规则列表 */}
          <RuleList rules={rules} onDelete={handleDeleteRule} onReorder={handleReorderRules} />
        </div>
      </Card>
    </div>
  )
}
