import type { ReactNode } from "react";

import { formatMoney } from "../../lib/format";
import ResultsLine from "./ResultsLine";

/** Uma linha "rótulo · valor em euros" do cartão. */
export interface ResultsItem {
  label: string;
  value: number;
}

interface Props {
  /** Por baixo do título, ex.: "Atualizada em tempo real". */
  subtitle: string;
  totalInvestment: number;
  /** De que é feito o investimento total. */
  breakdown: ResultsItem[];
  marginLabel: string;
  margin: number;
  /** Texto pequeno por baixo da margem. */
  marginNote?: ReactNode;
  /** Como se chega à margem (venda, investimento, comissão, IRC…). */
  marginLines: ResultsItem[];
  /** O que vem depois da margem (divisão entre investidores, ROI…). */
  children?: ReactNode;
}

/** Cartão escuro de resultados (results-card). Só mostra; os números vêm de quem o usa. */
function FinanceResultsCard({ subtitle, totalInvestment, breakdown, marginLabel, margin, marginNote, marginLines, children }: Props) {
  return (
    <aside className="min-w-0 rounded-panel bg-results p-[22px] wrap-anywhere text-white tabular-nums">
      <h2 className="text-sm font-semibold">Análise de rentabilidade</h2>
      <small className="text-[11px] text-results-muted">{subtitle}</small>

      <div className="mt-5">
        <span className="mb-1 block text-[11px] text-results-muted">Investimento total</span>
        <strong className="text-lg">{formatMoney(totalInvestment)}</strong>
      </div>
      <ul className="m-0 mt-3 grid list-none gap-1.5 border-t border-results-line p-0 pt-2.5">
        {breakdown.map((item) => (
          <ResultsLine key={item.label} label={item.label} value={formatMoney(item.value)} />
        ))}
      </ul>

      <div className="mt-5 rounded-panel border border-results-line bg-results-raised p-[15px]">
        <span className="mb-1 block text-[11px] text-results-muted">{marginLabel}</span>
        <strong className="block text-[26px] leading-tight text-results-accent">{formatMoney(margin)}</strong>
        {marginNote && <small className="block text-[11px] text-results-muted">{marginNote}</small>}
        <ul className="m-0 mt-3 grid list-none gap-1.5 border-t border-results-line p-0 pt-2.5">
          {marginLines.map((item) => (
            <ResultsLine key={item.label} label={item.label} value={formatMoney(item.value)} />
          ))}
        </ul>
      </div>

      {children}
    </aside>
  );
}

export default FinanceResultsCard;
