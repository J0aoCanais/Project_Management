import { useState, type DragEvent, type ReactNode } from "react";

interface Props {
  title: string;
  subtitle?: string;
  count: number;
  stalledCount?: number;
  /** Cor do ponto (classe Tailwind), como "bg-brand". */
  dotClassName?: string;
  onDropItem: (itemId: string) => void;
  children: ReactNode;
}

function KanbanColumn({ title, subtitle, count, stalledCount = 0, dotClassName = "bg-muted", onDropItem, children }: Props) {
  const [over, setOver] = useState(false);
  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const id = e.dataTransfer.getData("text/plain");
    if (id) onDropItem(id);
  };
  return (
    <section
      aria-label={title}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={handleDrop}
      className={`flex h-[calc(100dvh-18rem)] min-h-[240px] w-[calc(100vw-20px)] shrink-0 snap-start flex-col rounded-control p-1.5 min-[721px]:w-[230px] ${over ? "bg-brand-soft" : "bg-line/60"}`}
    >
      <header className="sticky top-0 z-10 flex shrink-0 items-center justify-between bg-line/60 px-[3px] pt-[3px] pb-2.5 text-[11px] font-semibold tracking-[.3px] uppercase">
        <span className="flex items-center gap-[5px]">
          <i className={`size-1.5 rounded-full ${dotClassName}`} />
          <span>{title}{subtitle && <small className="block normal-case tracking-normal">{subtitle}</small>}</span>
        </span>
        <span className="flex items-center gap-1.5">
          {stalledCount !== undefined && <span className="text-warning" aria-label={`${stalledCount} paradas`}>{stalledCount} paradas</span>}
          <b className="grid size-5 place-items-center rounded-full bg-white text-[11px] tabular-nums">{count}</b>
        </span>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-1.5 overflow-y-auto overscroll-y-contain touch-pan-y">{children}</div>
    </section>
  );
}

export default KanbanColumn;
