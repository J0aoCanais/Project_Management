import type { OpportunityDetail } from "../../api/opportunitiesApi";
import { formatIsoDate } from "../../lib/format";
import Notice from "../ui/Notice";

interface Props {
  rejection: OpportunityDetail["rejection"];
  moveFailed: boolean;
  convertFailed: boolean;
}

/** Avisos no topo do detalhe: oportunidade rejeitada e falhas ao mudar de fase ou converter. */
function OpportunityDetailNotices({ rejection, moveFailed, convertFailed }: Props) {
  return (
    <>
      {rejection && (
        <div className="mb-3">
          <Notice tone="warning">
            Marcada como rejeitada/perdida em {formatIsoDate(rejection.date)}. Motivo: {rejection.reason}
          </Notice>
        </div>
      )}
      {(moveFailed || convertFailed) && (
        <div role="alert" className="mb-3">
          <Notice tone="warning">
            {moveFailed ? "Não foi possível mudar a fase. A oportunidade voltou à fase anterior." : "Não foi possível converter em operação. Tente novamente."}
          </Notice>
        </div>
      )}
    </>
  );
}

export default OpportunityDetailNotices;
