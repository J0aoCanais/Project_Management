import { useState } from "react";

import type { PropertyDetail } from "../../api/propertiesApi";
import NewOpportunityDrawer from "../opportunities/NewOpportunityDrawer";
import Button from "../ui/Button";
import NewPropertyDrawer from "./NewPropertyDrawer";

interface Props {
  property: PropertyDetail;
}

function PropertyActions({ property }: Props) {
  const [open, setOpen] = useState<"edit" | "opportunity" | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <Button onClick={() => setOpen("edit")}>Editar</Button>
      {property.stage === "lead" && (
        <Button variant="primary" icon="target" onClick={() => setOpen("opportunity")}>
          Criar oportunidade
        </Button>
      )}
      {open === "edit" && <NewPropertyDrawer property={property} onClose={close} />}
      {open === "opportunity" && (
        <NewOpportunityDrawer
          onClose={close}
          initial={{
            title: property.address || undefined,
            typology: property.typology || undefined,
            zone: property.zone || undefined,
            askingPrice: property.askingPrice ?? undefined,
            vvr: property.vvr ?? undefined,
            leadId: property.leadId,
            propertyId: property.id,
          }}
        />
      )}
    </>
  );
}

export default PropertyActions;
