import { useLocation, useNavigate } from "react-router-dom";

import type { OpportunityCard } from "../../api/opportunitiesApi";
import { formatMoney } from "../../lib/format";
import { formatStalledDuration, isStalled, OPPORTUNITY_PHASES, type Phase } from "../../lib/phases";
import Table, { type TableColumn } from "../ui/Table";

interface Props {
  cards: OpportunityCard[];
  phases?: Phase[];
}

function OpportunitiesTable({ cards, phases = OPPORTUNITY_PHASES }: Props) {
  const columns: TableColumn<OpportunityCard>[] = [
    { key: "property", header: "Imóvel / Zona", render: (card) => (
      <span className="block max-w-[320px] wrap-anywhere whitespace-normal">
        {card.title} · {card.zone}
      </span>
    ),
  },
  { key: "typology", header: "Tipologia", render: (card) => card.typology },
  { key: "asking", header: "Preço pedido", align: "right", render: (card) => formatMoney(card.askingPrice) },
  { key: "vvr", header: "VVR", align: "right", render: (card) => formatMoney(card.vvr) },
  { key: "margin", header: "Margem do investidor ativo", align: "right", render: (card) => (card.activeInvestorMargin === null ? "—" : formatMoney(card.activeInvestorMargin)) },
  { key: "phase", header: "Fase", render: (card) => phases[card.phaseIndex]?.name ?? "—" },
  {
    key: "days",
    header: "Tempo na fase",
    render: (card) => (
      <span className={isStalled(phases[card.phaseIndex], card.daysInPhase) ? "font-semibold text-warning" : ""}>
        {isStalled(phases[card.phaseIndex], card.daysInPhase) ? `Parada há ${formatStalledDuration(card.daysInPhase)}` : `${formatStalledDuration(card.daysInPhase)} nesta fase`}
      </span>
    ),
  },
  ];
  const navigate = useNavigate();
  const { search } = useLocation();
  return (
    <Table
      columns={columns}
      rows={cards}
      getRowKey={(card) => card.id}
      onRowClick={(card) => navigate(`/oportunidades/${card.id}`, { state: { listSearch: search } })}
    />
  );
}

export default OpportunitiesTable;
