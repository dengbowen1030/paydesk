import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const PageActionTarget = createContext<HTMLDivElement | null>(null);

export function PageActions({ children }: { children: ReactNode }) {
  const target = useContext(PageActionTarget);
  return target ? createPortal(children, target) : <div className="pd-toolbar">{children}</div>;
}
