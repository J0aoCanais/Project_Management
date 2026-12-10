import { todayIso } from "../../lib/format";
import { planningProgress, type WorkState } from "../../lib/workRules";
import Pill from "../ui/Pill";

interface Props {
  work: {
    plannedStartDate?: string;
    plannedEndDate?: string;
    executedPercent: number;
    state: WorkState;
  };
  /** Versão curta para linhas de tabela. */
  compact?: boolean;
  today?: string;
}

/**
 * Prazo decorrido (barra clara, até hoje) com a execução por cima (barra sólida). Vermelha se a obra está atrasada.
 * A execução é a % concluída das etapas, pesada pelo valor orçamentado (`executedPercent` da obra).
 */
function PlanningBar({ work, compact = false, today = todayIso() }: Props) {
  const progress = planningProgress(work, today);

  if (!progress.hasPlan) {
    return <span className="text-[11px] text-muted">{progress.label}</span>;
  }

  const elapsedTone = progress.isLate ? "bg-danger-soft" : "bg-brand-soft";
  const executedTone = progress.isLate ? "bg-danger" : "bg-brand";

  const track = (
    <div
      role="img"
      aria-label={progress.label}
      title={progress.label}
      className={`relative h-2.5 overflow-hidden rounded-control bg-line ${compact ? "w-20 shrink-0" : "w-full"}`}
    >
      <i className={`absolute inset-y-0 left-0 ${elapsedTone}`} style={{ width: `${progress.isLate ? 100 : progress.elapsedPercent}%` }} />
      <i className={`absolute inset-y-[3px] left-0 rounded-control ${executedTone}`} style={{ width: `${progress.executedPercent}%` }} />
    </div>
  );

  if (compact) {
    return (
      <div className="flex items-center justify-end gap-2">
        {track}
        <span className={`text-[11px] font-semibold tabular-nums ${progress.isLate ? "text-danger" : "text-muted"}`}>
          {progress.isLate ? `+${progress.overdueDays} d` : `${Math.round(progress.executedPercent)}%`}
        </span>
      </div>
    );
  }

  return (
    <div className="grid gap-1.5">
      {track}
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
        {progress.isLate && (
          <Pill tone="red">
            Atrasada {progress.overdueDays} {progress.overdueDays === 1 ? "dia" : "dias"}
          </Pill>
        )}
        <span className="tabular-nums">{progress.detail}</span>
      </div>
    </div>
  );
}

export default PlanningBar;
