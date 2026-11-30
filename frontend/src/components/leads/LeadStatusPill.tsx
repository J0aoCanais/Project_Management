import type { LeadStatus } from "../../api/leadsApi";
import Pill from "../ui/Pill";

interface Props {
  status: LeadStatus;
}

function LeadStatusPill({ status }: Props) {
  const tone = {
    Nova: "neutral",
    Contactada: "amber",
    Qualificada: "brand",
    Convertida: "green",
    Descartada: "red",
  } as const;
  return <Pill tone={tone[status]}>{status}</Pill>;
}

export default LeadStatusPill;
