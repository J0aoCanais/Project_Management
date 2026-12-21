import { Link } from "react-router-dom";

import { formatMoney } from "../../lib/format";

interface Props {
  /** Custo calculado pelo backend a partir das obras; `null` quando ainda não há resultados. */
  value: number | null;
}

/** "Custo da obra" só de leitura: vem das obras da operação, não se escreve aqui. */
function OperationWorkCost({ value }: Props) {
  return (
    <div className="min-w-0">
      <span className="mb-1 block text-[11px] text-muted">Custo da obra</span>
      <div className="flex h-[38px] items-center justify-between gap-2 rounded-control border border-line bg-surface px-2.5 text-xs tabular-nums">
        <span>{value === null ? "—" : formatMoney(value)}</span>
        <span className="text-[11px] text-muted">só leitura</span>
      </div>
      <small className="mt-1 block text-[11px] text-muted">
        {value === 0 ? "Ainda não há obras nesta operação. " : "Valor contratado de cada item das obras (ou o orçamentado, sem contratado). "}
        <Link className="text-brand hover:underline" to="?tab=obras">
          Ver obras
        </Link>
      </small>
    </div>
  );
}

export default OperationWorkCost;
