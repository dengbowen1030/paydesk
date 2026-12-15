import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export function FormulaDialog({
  title,
  onClose,
  children,
  footer,
  locked = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  locked?: boolean;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !locked) onClose();
      }}
    >
      <DialogContent className="pd-formulas formula-dialog" aria-describedby={undefined} hideCloseButton>
        <div className="dhead row">
          <DialogTitle>{title}</DialogTitle>
          <button type="button" className="bare" aria-label="关闭窗口" disabled={locked} onClick={onClose}>
            <X />
          </button>
        </div>
        <div className="dbody">{children}</div>
        {footer && <div className="row dfoot">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}
