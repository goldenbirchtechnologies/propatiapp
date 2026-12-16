"use client"

import * as React from "react"
import { TriangleAlertIcon } from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"

export interface Dialog3Props {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  title?: React.ReactNode
  description?: React.ReactNode
  triggerLabel?: string
  confirmLabel?: string
  cancelLabel?: string
  acknowledgementLabel?: string
  onConfirm?: () => void
}

const DEFAULT_DESCRIPTION = (
  <>
    This action is permanent and cannot be undone. All associated data will be
    removed forever.
  </>
)

/** Reusable destructive confirmation dialog for PropatiBox workflows. */
export function Dialog3({
  open,
  onOpenChange,
  title = "Delete this workspace?",
  description = DEFAULT_DESCRIPTION,
  triggerLabel = "Alert Dialog Destructive",
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  acknowledgementLabel = "I understand that this action is irreversible",
  onConfirm,
}: Dialog3Props) {
  const [acknowledged, setAcknowledged] = React.useState(false)
  const checkboxId = React.useId()
  const isControlled = open !== undefined

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setAcknowledged(false)
    onOpenChange?.(nextOpen)
  }

  React.useEffect(() => {
    if (open === false) setAcknowledged(false)
  }, [open])

  return (
    <AlertDialog {...(isControlled ? { open } : {})} onOpenChange={handleOpenChange}>
      {!isControlled && (
        <AlertDialogTrigger asChild>
          <Button
            variant="outline"
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-6 py-2 font-medium text-zinc-800 shadow-sm transition-all hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            {triggerLabel}
          </Button>
        </AlertDialogTrigger>
      )}
      <AlertDialogContent className="border-border/40 rounded-xl border bg-white p-7 shadow-xl dark:border-border/60 dark:bg-neutral-900">
        <AlertDialogHeader className="place-items-start text-left">
          <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
            <TriangleAlertIcon aria-hidden="true" className="size-6 text-red-600 dark:text-red-400" />
          </div>
          <AlertDialogTitle className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm text-neutral-600 dark:text-neutral-300">
            {description}
            <span className="mt-5 flex items-center justify-start gap-3">
              <Checkbox
                id={checkboxId}
                checked={acknowledged}
                onCheckedChange={(checked) => setAcknowledged(checked === true)}
                aria-label={acknowledgementLabel}
                className="border-neutral-400 bg-white data-checked:border-red-600 data-checked:bg-red-600 data-checked:text-white dark:border-neutral-500 dark:bg-neutral-800 dark:data-checked:border-red-500 dark:data-checked:bg-red-500"
              />
              <Label htmlFor={checkboxId} className="text-sm text-neutral-700 dark:text-neutral-200">
                {acknowledgementLabel}
              </Label>
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mx-0 justify-end bg-transparent px-0 pt-4 pb-2">
          <AlertDialogCancel className="rounded-xl border-border/30 border bg-neutral-100 text-neutral-700 transition hover:bg-neutral-200 dark:border-border/50 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700">
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={!acknowledged}
            onClick={onConfirm}
            className="rounded-xl bg-red-600 px-6 py-2 font-semibold text-white shadow transition hover:bg-red-700 dark:bg-red-500 dark:text-white dark:hover:bg-red-600"
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export const DestructiveAlertDialog = Dialog3

export default Dialog3
