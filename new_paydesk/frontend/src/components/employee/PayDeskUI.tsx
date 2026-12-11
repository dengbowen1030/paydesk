import { useLayoutEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function usePayDeskTheme(kind: "auth" | "employee") {
  useLayoutEffect(() => {
    document.body.dataset.paydeskTheme = kind;
    return () => {
      delete document.body.dataset.paydeskTheme;
    };
  }, [kind]);
}
export function DesignIcon({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  return (
    <img
      className={`pd-design-icon ${className}`}
      src={`${import.meta.env.BASE_URL}assets/login/${name}.svg`}
      alt=""
      aria-hidden="true"
    />
  );
}
export function SectionState({
  loading,
  error,
  retry,
  children,
}: {
  loading?: boolean;
  error?: unknown;
  retry?: () => void;
  children: ReactNode;
}) {
  if (loading)
    return (
      <Skeleton className="h-24 w-full rounded-xl" aria-label="正在加载" />
    );
  if (error)
    return (
      <div role="alert" className="pd-error">
        <p>{error instanceof Error ? error.message : "暂时无法加载，请重试"}</p>
        {retry && (
          <Button variant="outline" size="sm" onClick={retry}>
            重试
          </Button>
        )}
      </div>
    );
  return <>{children}</>;
}
export function MonthLabel({ month }: { month: string }) {
  return (
    <>
      {month.replace(
        /^(\d{4})-(\d{2})$/,
        (_, year, value) => `${year}年${Number(value)}月`,
      )}
    </>
  );
}
