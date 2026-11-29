import { ApiError } from "../../api/client";
import { propertyToInput, type PropertyDetail, type PropertyInput } from "../../api/propertiesApi";
import { useUpdateProperty } from "../../hooks/useProperties";
import Button from "../ui/Button";
import Drawer from "../ui/Drawer";
import PropertyForm from "./PropertyForm";

interface Props {
  onClose: () => void;
  /** Imóvel a editar. Os imóveis novos são criados com a lead (página Leads). */
  property: PropertyDetail;
}

const FORM_ID = "imovel";

function serverMessage(error: Error | null): string | undefined {
  if (!error) return undefined;
  if (error instanceof ApiError && (error.status === 400 || error.status === 422)) return error.message;
  return "Não foi possível guardar o imóvel. Tente novamente.";
}

function NewPropertyDrawer({ onClose, property }: Props) {
  const update = useUpdateProperty(property.id);
  const handleSubmit = (input: PropertyInput) => update.mutate(input, { onSuccess: onClose });

  return (
    <Drawer
      title="Editar imóvel"
      subtitle={property.code}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form={FORM_ID} disabled={update.isPending}>
            Guardar alterações
          </Button>
        </>
      }
    >
      <PropertyForm formId={FORM_ID} initial={propertyToInput(property)} serverError={serverMessage(update.error)} onSubmit={handleSubmit} />
    </Drawer>
  );
}

export default NewPropertyDrawer;
