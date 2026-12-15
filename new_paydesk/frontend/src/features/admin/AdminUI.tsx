import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatBeijingDateTime } from "@/lib/format";
import "@/styles/employer-admin.css";

type Icon =
  | "search"
  | "chevron"
  | "lock"
  | "shield"
  | "json"
  | "drive"
  | "history"
  | "cloud-off"
  | "restore"
  | "activity"
  | "read-only"
  | "right"
  | "close"
  | "archive"
  | "validated"
  | "failed"
  | "done"
  | "arrow"
  | "json-detail"
  | "database";
export function AdminIcon({ name }: { name: Icon }) {
  return <img alt="" aria-hidden="true" src={`${import.meta.env.BASE_URL}figma/employer-admin/${name}.svg`} />;
}

export function adminDate(value: string | null, short = false) {
  const formatted = formatBeijingDateTime(value).slice(0, 16).replaceAll("-", ".");
  return short && formatted.length === 16 ? formatted.slice(5) : formatted;
}

export function AdminBadge({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "success" | "error" | "warning" | "muted" | "brand";
}) {
  return (
    <span className="pda-badge" data-tone={tone}>
      {children}
    </span>
  );
}

export function AdminAvatar({ name, system }: { name: string; system?: boolean }) {
  return (
    <span aria-hidden="true" className="pda-avatar" data-system={system}>
      {Array.from(name)[0]}
    </span>
  );
}

export function AdminFilter({
  value,
  options,
  label,
  onChange,
}: {
  value: string;
  label: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <div className="pda-filter" role="group" aria-label={label}>
      {options.map(([key, title]) => (
        <Button
          key={key}
          type="button"
          variant="ghost"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
        >
          {title}
        </Button>
      ))}
    </div>
  );
}

export function AdminDialog({
  title,
  children,
  open,
  close,
  locked,
  variant = "default",
}: {
  title: string;
  children: ReactNode;
  open: boolean;
  close: () => void;
  locked?: boolean;
  variant?: "default" | "settings" | "backup" | "import" | "audit";
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !locked) close();
      }}
    >
      <DialogContent
        className={`pda-dialog pda-dialog-${variant}`}
        aria-describedby={undefined}
        hideCloseButton
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {!locked && (
            <DialogClose aria-label="关闭弹窗" className="absolute right-5 top-4 rounded-lg p-1">
              <AdminIcon name="close" />
            </DialogClose>
          )}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function AdminSteps({ labels, current }: { labels: string[]; current: number }) {
  return (
    <ol className="pda-steps">
      {labels.map((text, index) => (
        <li key={text} aria-current={index === current ? "step" : undefined} data-reached={index <= current}>
          <span>{index + 1}</span>
          {text}
        </li>
      ))}
    </ol>
  );
}
