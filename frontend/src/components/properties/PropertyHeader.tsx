import type { PropertyDetail } from "../../api/propertiesApi";
import EntityHeader from "../ui/EntityHeader";
import Icon from "../ui/Icon";
import PropertyActions from "./PropertyActions";
import PropertyStagePill from "./PropertyStagePill";

interface Props {
  property: PropertyDetail;
  backTo: string;
}

function PropertyHeader({ property, backTo }: Props) {
  const details = [property.propertyType, property.typology, property.areaM2 === null ? "" : `${property.areaM2.toLocaleString("pt-PT")} m²`, property.zone]
    .filter(Boolean)
    .join(" · ");
  return (
    <EntityHeader
      title={property.address || `${property.propertyType || "Imóvel"} · ${property.zone || property.code}`}
      type={`Imóveis · ${property.code}`}
      backTo={backTo}
      media={
        <span className="grid size-11 shrink-0 place-items-center rounded-panel bg-brand-soft text-brand max-[720px]:hidden">
          <Icon name="home" />
        </span>
      }
      meta={
        <div className="flex flex-wrap items-center gap-2">
          <PropertyStagePill stage={property.stage} phase={property.stagePhase} />
          <span className="text-[11px] text-muted">{details}</span>
        </div>
      }
      actions={<PropertyActions property={property} />}
    />
  );
}

export default PropertyHeader;
