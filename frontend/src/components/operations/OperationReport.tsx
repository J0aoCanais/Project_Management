import { createPortal } from "react-dom";

import type { OperationDetail } from "../../api/operationsApi";
import { calculateInvestorReturn, calculateIrcBreakdown, IRC_RATE_PERCENT } from "../../lib/taxRules";
import { formatDate, formatMoney, formatPercent } from "../../lib/format";
import Button from "../ui/Button";
import Table, { type TableColumn } from "../ui/Table";
import { useEscape } from "../ui/useEscape";
import ReportCostTable from "../reports/ReportCostTable";
import ReportKpis from "../reports/ReportKpis";

interface Props {
  operation: OperationDetail;
  onClose: () => void;
}

const heading = "mb-2 text-[13px] font-bold text-brand-dark";

function OperationReport({ operation, onClose }: Props) {
  useEscape(onClose);
  const tax = calculateIrcBreakdown(operation.expectedPrice - operation.realPurchasePrice);
  const investorReturns = operation.investments.map((investment) => ({
    ...investment,
    estimatedReturn: calculateInvestorReturn(investment, tax.afterIrcMargin),
  }));
  const totalInvestorReturn = investorReturns.reduce((total, investment) => total + investment.estimatedReturn, 0);
  const totalBudgetedWorks = operation.constructionWorks.reduce((total, work) => total + work.budget, 0);
  const totalSpentWorks = operation.constructionWorks.reduce((total, work) => total + work.spent, 0);
  const expectedCostRows = [
    { label: "Preço de compra real", value: operation.realPurchasePrice },
    ...operation.constructionWorks.map((work) => ({ label: `${work.name} · previsto`, value: work.budget })),
  ];
  const actualCostRows = [
    { label: "Preço de compra real", value: operation.realPurchasePrice },
    ...operation.constructionWorks.map((work) => ({ label: `${work.name} · executado`, value: work.spent })),
  ];
  const kpis = [
    { label: "Preço previsto", value: formatMoney(operation.expectedPrice) },
    { label: "Margem antes de IRC", value: formatMoney(tax.preTaxMargin) },
    { label: `IRC (${IRC_RATE_PERCENT}%)`, value: formatMoney(tax.irc) },
    { label: "Margem prevista após IRC", value: formatMoney(tax.afterIrcMargin) },
    { label: "Retorno estimado dos investidores", value: operation.investments.length ? formatMoney(totalInvestorReturn) : "—" },
    { label: "Obra orçamentada / executada", value: `${formatMoney(totalBudgetedWorks)} / ${formatMoney(totalSpentWorks)}` },
  ];
  const investorColumns: TableColumn<(typeof investorReturns)[number]>[] = [
    { key: "investor", header: "Investidor", render: (item) => item.investor },
    { key: "amount", header: "Investido", align: "right", render: (item) => formatMoney(item.amount) },
    { key: "share", header: "Participação", align: "right", render: (item) => formatPercent(item.sharePercent) },
    { key: "method", header: "Retorno", render: (item) => `${item.returnType} · ${formatPercent(item.rate)}` },
    { key: "estimated", header: "Retorno estimado", align: "right", render: (item) => formatMoney(item.estimatedReturn) },
  ];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Relatório de operação"
      className="fixed inset-0 z-[200] overflow-auto bg-line px-4 pb-10 print:static print:overflow-visible print:bg-white print:p-0"
    >
      <div className="sticky top-0 z-10 -mx-4 mb-5 flex flex-wrap items-center gap-2 border-b border-line bg-white px-5 py-2.5 print:hidden">
        <div className="max-[720px]:w-full min-[721px]:mr-auto">
          <strong className="block text-sm">Relatório de operação</strong>
          <span className="block text-[11px] text-muted">Resumo financeiro, obra e retorno dos investidores</span>
        </div>
        <Button autoFocus className="max-[720px]:flex-1" onClick={onClose}>Fechar</Button>
        <Button variant="primary" icon="download" className="max-[720px]:flex-1" onClick={() => window.print()}>
          Imprimir / guardar PDF
        </Button>
      </div>

      <article className="mx-auto max-w-[820px] border border-line bg-white px-4 py-5 text-ink min-[721px]:px-10 min-[721px]:py-9 print:max-w-none print:border-0 print:p-0">
        <header className="flex flex-col items-start justify-between gap-5 border-b-2 border-brand pb-4 min-[721px]:flex-row print:flex-row">
          <div>
            <span className="text-[10px] font-bold tracking-[1px] text-brand uppercase">ImoVentures · Relatório de operação</span>
            <h1 className="mt-1.5 mb-1 text-[26px] font-bold tracking-[-0.5px] wrap-anywhere">{operation.title}</h1>
            <p className="text-[13px] text-muted">{operation.code} · {operation.typology} · {operation.zone} · {operation.areaM2} m²</p>
          </div>
          <div className="shrink-0 min-[721px]:text-right print:text-right">
            <small className="block text-[10px] text-muted">Data do relatório</small>
            <strong className="text-[13px]">{formatDate(new Date())}</strong>
          </div>
        </header>

        <div className="mt-[18px]"><ReportKpis items={kpis} /></div>

        <div className="mt-[22px] grid gap-5 min-[721px]:grid-cols-2 print:grid-cols-2 print:gap-7">
          <section>
            <h2 className={heading}>Custos previstos</h2>
            <ReportCostTable
              rows={expectedCostRows}
              totalLabel="Total previsto"
              total={operation.realPurchasePrice + totalBudgetedWorks}
            />
          </section>
          <section>
            <h2 className={heading}>Custos reais</h2>
            <ReportCostTable
              rows={actualCostRows}
              totalLabel="Total executado"
              total={operation.realPurchasePrice + totalSpentWorks}
            />
          </section>
        </div>

        <section className="mt-[18px]">
          <h2 className={heading}>Estado da obra</h2>
          {operation.constructionWorks.length ? (
            <div className="grid gap-2 min-[721px]:grid-cols-2">
              {operation.constructionWorks.map((work) => (
                <div key={work.id} className="rounded-control border border-line px-3 py-2.5 text-xs">
                  <strong className="block">{work.name}</strong>
                  <span className="text-muted">{work.status} · previsto {formatMoney(work.budget)} · executado {formatMoney(work.spent)}</span>
                </div>
              ))}
            </div>
          ) : <p className="text-xs text-muted">Ainda não há obras associadas à operação.</p>}
        </section>

        <section className="mt-[18px]">
          <h2 className={heading}>Retorno dos investidores</h2>
          {investorReturns.length ? (
            <div className="overflow-x-auto">
              <Table columns={investorColumns} rows={investorReturns} getRowKey={(item) => item.investorId} />
            </div>
          ) : <p className="text-xs text-muted">Ainda não há investimentos associados à operação.</p>}
        </section>

        <footer className="mt-[18px] border-t border-line pt-3 text-[10px] text-muted">
          O IRC é estimado à taxa de {IRC_RATE_PERCENT}% sobre margem positiva. O retorno dos investidores é indicativo e depende das condições registadas para cada investimento.
        </footer>
      </article>
    </div>,
    document.body,
  );
}

export default OperationReport;
