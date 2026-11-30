import { PROPERTY_STAGE_LABELS } from "../../api/propertiesApi";
import { useZones } from "../../hooks/useZones";
import { propertyTypeOptions, saleMotiveOptions, typologyOptions } from "../../temp";
import Filters from "../ui/Filters";

export type PropertyFilterKey = "q" | "zona" | "tipologia" | "tipo" | "motivo" | "fase";

interface Props {
  values: Record<PropertyFilterKey, string>;
  onChange: (key: PropertyFilterKey, value: string) => void;
}

const stageOptions = Object.entries(PROPERTY_STAGE_LABELS).map(([value, label]) => ({ value, label }));

function PropertyFilters({ values, onChange }: Props) {
  const zones = useZones();
  const zoneOptions = (zones.data ?? []).map((zone) => ({ value: String(zone.id), label: zone.name }));
  return (
    <Filters
      search={{ placeholder: "Pesquisar pela morada ou zona...", value: values.q, onChange: (value) => onChange("q", value) }}
      selects={[
        { id: "fase", allLabel: "Todas as fases", options: stageOptions, value: values.fase, onChange: (value) => onChange("fase", value) },
        { id: "zona", allLabel: "Todas as zonas", options: zoneOptions, value: values.zona, onChange: (value) => onChange("zona", value) },
        { id: "tipologia", allLabel: "Todas as tipologias", options: typologyOptions, value: values.tipologia, onChange: (value) => onChange("tipologia", value) },
        { id: "tipo", allLabel: "Todos os tipos de imóvel", options: propertyTypeOptions, value: values.tipo, onChange: (value) => onChange("tipo", value) },
        { id: "motivo", allLabel: "Todos os motivos de venda", options: saleMotiveOptions, value: values.motivo, onChange: (value) => onChange("motivo", value) },
      ]}
    />
  );
}

export default PropertyFilters;
