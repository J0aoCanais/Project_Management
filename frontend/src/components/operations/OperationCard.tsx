import type { OperationCard as OperationCardData } from "../../api/operationsApi";
import type { Phase } from "../../lib/phases";
import PipelineCard from "../pipeline/PipelineCard";

interface Props {
  operation: OperationCardData;
  phases: Phase[];
  onMove: (phaseIndex: number) => void;
  canMove?: boolean;
}

function OperationCard({ operation, phases, onMove, canMove = true }: Props) {
  return (
    <PipelineCard
      href={`/operacoes/${operation.id}`}
      title={operation.code}
      subtitle={`${operation.typology} · ${operation.title} · ${operation.zone}`}
      badge={operation.typology}
      primaryLabel="Preço de compra"
      primaryValue={operation.realPurchasePrice}
      secondaryLabel="Preço previsto"
      secondaryValue={operation.expectedPrice}
      marginLabel="Margem prevista (após IRC)"
      marginValue={operation.expectedMargin}
      phaseIndex={operation.phaseIndex}
      daysInPhase={operation.daysInPhase}
      owner={operation.owner.name}
      phases={phases}
      onMove={onMove}
      canMove={canMove}
    />
  );
}

export default OperationCard;
