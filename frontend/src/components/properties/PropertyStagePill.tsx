import { PROPERTY_STAGE_LABELS, type PropertyStage } from "../../api/propertiesApi";
import Pill, { type PillTone } from "../ui/Pill";

const tones: Record<PropertyStage, PillTone> = { lead: "neutral", opportunity: "blue", operation: "green" };

interface Props {
  stage: PropertyStage;
  /** Fase da oportunidade ou da operação, ex.: "Proposta". */
  phase?: string | null;
}

/** Em que ponto do processo está o imóvel: Lead, Oportunidade · fase ou Operação · fase. */
function PropertyStagePill({ stage, phase }: Props) {
  return <Pill tone={tones[stage]}>{[PROPERTY_STAGE_LABELS[stage], phase].filter(Boolean).join(" · ")}</Pill>;
}

export default PropertyStagePill;
