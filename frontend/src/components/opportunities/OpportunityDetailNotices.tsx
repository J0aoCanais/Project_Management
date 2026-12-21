import type { OpportunityDetail } from "../../api/opportunitiesApi";
import { formatIsoDate } from "../../lib/format";
import Notice from "../ui/Notice";

interface Props {
  rejection: OpportunityDetail["rejection"];
  moveFailed: boolean;
}

/** Avisos no topo do detalhe: oportunidade rejeitada e falhas ao mudar de fase ou converter. */
function OpportunityDetailNotices({ rejection, moveFailed }: Props) {
  return (
    <>
      {rejection && (
        <div className="mb-3">
          <Notice tone="warning">
            Marcada como rejeitada/perdida em {formatIsoDate(rejection.date)}. Motivo: {rejection.reason}
          </Notice>
        </div>
      )}
      {moveFailed && (
        <div role="alert" className="mb-3">
          <Notice tone="warning">Não foi possível mudar a fase. A oportunidade voltou à fase anterior.</Notice>
        </div>
      )}
    </>
  );
}

export default OpportunityDetailNotices;
