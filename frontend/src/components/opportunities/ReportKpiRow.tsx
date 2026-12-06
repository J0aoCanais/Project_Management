export interface Kpi {
  label: string;
  value: string;
}

interface Props {
  kpis: Kpi[];
  /** Colunas da grelha por largura (ex.: "grid-cols-2 min-[721px]:grid-cols-3"). */
  className: string;
}

/** Uma linha de indicadores do relatório de oportunidade, em células com borda. */
function ReportKpiRow({ kpis, className }: Props) {
  return (
    <section className={`grid border-l border-line ${className}`}>
      {kpis.map((kpi) => (
        <div key={kpi.label} className="border-r border-b border-line px-3.5 py-3">
          <span className="block text-[10px] text-muted">{kpi.label}</span>
          <strong className="text-[19px] tracking-[-0.3px] tabular-nums">{kpi.value}</strong>
        </div>
      ))}
    </section>
  );
}

export default ReportKpiRow;
