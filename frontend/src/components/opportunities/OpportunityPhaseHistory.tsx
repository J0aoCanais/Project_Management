import type { OpportunityDetail } from "../../api/opportunitiesApi";
import PhaseHistoryTable from "./PhaseHistoryTable";

interface Props {
  detail: OpportunityDetail;
  /** Mantido por compatibilidade: as notas mostram-se, mas já não se editam (pedido do cliente). */
  editable?: boolean;
}

/** Separador "Histórico de fases": a tabela com as notas de cada mudança, só de leitura. */
function OpportunityPhaseHistory({ detail }: Props) {
  return <PhaseHistoryTable history={detail.phaseHistory} />;
}

export default OpportunityPhaseHistory;
