import * as React from "react";
import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface ConfirmActionDialogProps {
  contentClassName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  withReason?: boolean;
  reasonRequired?: boolean;
  defaultReason?: string;
  maxReasonLength?: number;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  onReasonChange?: (value: string) => void;
  isSubmitting?: boolean;
  onConfirm: (reason?: string) => void | Promise<void>;
}

export function ConfirmActionDialog({
  contentClassName,
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "确认执行",
  cancelLabel = "取消",
  destructive = false,
  withReason = false,
  reasonRequired = false,
  defaultReason = "",
  maxReasonLength = 2000,
  reasonLabel = "操作原因（可选，将记录至审计日志）",
  reasonPlaceholder = "如：新员工入职审核通过 / 员工离职停用 / 调整职责...",
  onReasonChange,
  isSubmitting = false,
  onConfirm,
}: ConfirmActionDialogProps) {
  const [reason, setReason] = React.useState(defaultReason);
  const [reasonError, setReasonError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setReason(defaultReason);
      setReasonError(null);
    } else {
      setReason("");
      setReasonError(null);
    }
  }, [open, defaultReason]);

  const handleConfirm = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (isSubmitting) return;
    const trimmed = reason.trim();
    if (withReason && reasonRequired) {
      if (!trimmed) {
        setReasonError("请填写操作原因（1~500 字，不能为空）");
        return;
      }
      if (trimmed.length > maxReasonLength) {
        setReasonError(`操作原因不能超过 ${maxReasonLength} 字`);
        return;
      }
    }
    setReasonError(null);
    await onConfirm(withReason ? (trimmed ? trimmed : undefined) : undefined);
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!isSubmitting) {
          onOpenChange(next);
        }
      }}
    >
      <AlertDialogContent className={contentClassName}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="text-sm text-slate-600 leading-relaxed space-y-2">
              {description}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>

        {withReason && (
          <div className="space-y-2 py-1">
            <Label
              htmlFor="confirm-action-reason"
              className="text-xs text-slate-600"
            >
              {reasonLabel}
            </Label>
            <Textarea
              id="confirm-action-reason"
              value={reason}
              onChange={(e) => {
                const val = e.target.value;
                setReason(val);
                if (reasonError) setReasonError(null);
                onReasonChange?.(val);
              }}
              placeholder={reasonPlaceholder}
              maxLength={maxReasonLength}
              disabled={isSubmitting}
              className="min-h-[76px] resize-none text-sm"
            />
            {reasonError && (
              <p className="text-xs text-rose-600">{reasonError}</p>
            )}
          </div>
        )}

        <AlertDialogFooter>
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="sm:h-9 sm:min-h-0"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            data-confirm-action={destructive ? "destructive" : "primary"}
            size="touch"
            className="sm:h-9 sm:min-h-0"
            disabled={isSubmitting}
            onClick={handleConfirm}
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
