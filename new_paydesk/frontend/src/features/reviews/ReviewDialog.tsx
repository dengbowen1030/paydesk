import { type ReactNode, useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

export function ReviewDialog({
  title,
  close,
  children,
  footer,
  className,
  onKeyDown,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLDialogElement>;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) {
      if (typeof el.showModal === "function") el.showModal();
      else el.open = true;
    }
  }, []);
  return (
    <dialog
      className={className}
      ref={ref}
      aria-labelledby={id}
      onClose={close}
      onKeyDown={onKeyDown}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="row dlgTop">
        <h2 id={id}>{title}</h2>
        <span className="grow" />
        <button type="button" className="bare" aria-label="关闭窗口" onClick={close}>
          <X />
        </button>
      </div>
      <div className="dlgBody">{children}</div>
      {footer && <div className="dlgFoot row">{footer}</div>}
    </dialog>
  );
}
