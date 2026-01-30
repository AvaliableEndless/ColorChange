"use client"

import type React from "react"

import { GripVertical, X, Lock, ArrowRightLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface Rule {
  id: number
  type: "lock" | "swap"
  color1: string
  color2?: string
}

interface RuleListProps {
  rules: Rule[]
  onDelete: (id: number) => void
  onReorder: (rules: Rule[]) => void
}

export function RuleList({ rules, onDelete, onReorder }: RuleListProps) {
  const handleDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", index.toString())
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
  }

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault()
    const dragIndex = Number.parseInt(e.dataTransfer.getData("text/plain"))

    if (dragIndex === dropIndex) return

    const newRules = [...rules]
    const [draggedRule] = newRules.splice(dragIndex, 1)
    newRules.splice(dropIndex, 0, draggedRule)

    onReorder(newRules)
  }

  if (rules.length === 0) {
    return (
      <div className="mb-4 rounded-lg border border-dashed border-border bg-secondary/20 px-4 py-12">
        <p className="text-center text-sm text-muted-foreground">
          暂无规则
          <br />
          点击下方按钮添加第一条规则
        </p>
      </div>
    )
  }

  return (
    <div className="mb-4 space-y-2">
      {rules.map((rule, index) => (
        <div
          key={rule.id}
          draggable
          onDragStart={(e) => handleDragStart(e, index)}
          onDragOver={handleDragOver}
          onDrop={(e) => handleDrop(e, index)}
          className={cn(
            "group relative flex items-center gap-3 rounded-lg border border-border bg-secondary/50 p-3",
            "cursor-move transition-all hover:border-primary/50 hover:bg-secondary",
          )}
        >
          {/* Priority Badge */}
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary/10 text-xs font-medium text-primary">
            {index + 1}
          </div>

          {/* Drag Handle */}
          <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" />

          {/* 规则 Content */}
          <div className="flex flex-1 items-center gap-2">
            {rule.type === "lock" ? (
              <>
                <Lock className="h-4 w-4 shrink-0 text-accent" />
                <span className="text-xs text-muted-foreground">固定</span>
                <div
                  className="h-5 w-5 shrink-0 rounded border border-border"
                  style={{ backgroundColor: rule.color1 }}
                />
                <span className="text-xs font-mono text-foreground">{rule.color1}</span>
              </>
            ) : (
              <>
                <ArrowRightLeft className="h-4 w-4 shrink-0 text-chart-3" />
                <div
                  className="h-5 w-5 shrink-0 rounded border border-border"
                  style={{ backgroundColor: rule.color1 }}
                />
                <span className="text-xs font-mono text-muted-foreground">{rule.color1}</span>
                <span className="text-xs text-muted-foreground">→</span>
                <div
                  className="h-5 w-5 shrink-0 rounded border border-border"
                  style={{ backgroundColor: rule.color2 }}
                />
                <span className="text-xs font-mono text-foreground">{rule.color2}</span>
              </>
            )}
          </div>

          {/* Delete Button */}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onDelete(rule.id)}
            className="h-7 w-7 shrink-0 p-0 opacity-0 transition-opacity group-hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      ))}
    </div>
  )
}
