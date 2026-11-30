import type { DataController } from "../../content/privacyPolicy";
import RecordFields from "../ui/RecordFields";

interface Props {
  controller: DataController;
}

/** Secção 1: identificação do responsável pelo tratamento. */
function DataControllerBlock({ controller }: Props) {
  return (
    <RecordFields
      title="1. Identificação do responsável pelo tratamento"
      fields={[
        { label: "Denominação", value: controller.name, wide: true },
        { label: "Sede", value: controller.address, wide: true },
        { label: "NIPC", value: controller.nipc },
        { label: "Telefone", value: controller.phone },
        { label: "Email", value: controller.email },
      ]}
    />
  );
}

export default DataControllerBlock;
