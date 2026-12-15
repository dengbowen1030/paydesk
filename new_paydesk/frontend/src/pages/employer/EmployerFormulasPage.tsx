import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { EmptyState } from "@/components/shared/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { FormulaActions } from "@/features/formulas/FormulaActions";
import { FormulaEditor } from "@/features/formulas/FormulaEditor";
import { FormulaLibrary } from "@/features/formulas/FormulaLibrary";
import { FormulaTrial } from "@/features/formulas/FormulaTrial";
import { useEmployerFormulasData } from "@/features/formulas/useEmployerFormulasData";
import "@/styles/employer-formulas.css";

export function EmployerFormulasPage() {
  const d = useEmployerFormulasData();
  return (
    <div className="pd-formulas desk">
      <FormulaLibrary d={d} />
      <div className="workspace">
        <ErrorNotice error={d.query.error} retry={() => void d.query.refetch()} />
        {d.current || d.editor ? (
          <>
            <FormulaEditor d={d} />
            <FormulaTrial d={d} />
          </>
        ) : d.query.isLoading ? (
          <Skeleton className="h-48" />
        ) : (
          !d.query.error && <EmptyState title="暂无公式版本" />
        )}
      </div>
      {(d.action || d.discard) && <FormulaActions d={d} />}
    </div>
  );
}
