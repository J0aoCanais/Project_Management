import type { ReactNode } from "react";

import type { Phase } from "../../lib/phases";
import KanbanBoard from "../ui/KanbanBoard";

interface Props<T> {
  items: T[];
  phases: Phase[];
  startAt: number;
  getDotClassName?: (index: number) => string | undefined;
  getItemId: (item: T) => string;
  getPhaseIndex: (item: T) => number;
  isItemStalled?: (item: T, phase: Phase) => boolean;
  renderCard: (item: T) => ReactNode;
  onMove: (itemId: string, phaseIndex: number) => void;
}

function PipelineBoard<T>({ items, phases, startAt, getDotClassName, getItemId, getPhaseIndex, isItemStalled, renderCard, onMove }: Props<T>) {
  return (
    <KanbanBoard
      columns={phases.map((phase, index) => ({
        id: String(index),
        title: phase.name,
        subtitle: index === phases.length - 1 ? "Só as 5 últimas fechadas" : undefined,
        dotClassName: getDotClassName?.(index),
        stalledCount: isItemStalled ? items.filter((item) => getPhaseIndex(item) === index && isItemStalled(item, phase)).length : undefined,
      }))}
      items={items}
      startAt={startAt}
      getItemId={getItemId}
      getColumnId={(item) => String(getPhaseIndex(item))}
      renderCard={renderCard}
      onMove={(itemId, phaseIndex) => onMove(itemId, Number(phaseIndex))}
    />
  );
}

export default PipelineBoard;
