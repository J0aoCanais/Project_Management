interface Props {
  items: { label: string; value: string }[];
}

function ReportKpis({ items }: Props) {
  return (
    <section className="grid grid-cols-2 border-t border-l border-line min-[721px]:grid-cols-3 print:grid-cols-3">
      {items.map((item) => (
        <div key={item.label} className="border-r border-b border-line px-3.5 py-3">
          <span className="block text-[10px] text-muted">{item.label}</span>
          <strong className="text-[19px] tracking-[-0.3px] tabular-nums">{item.value}</strong>
        </div>
      ))}
    </section>
  );
}

export default ReportKpis;
