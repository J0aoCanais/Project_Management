import type { WorkState } from "../../lib/workRules";
import type { PillTone } from "../ui/Pill";

/** Cor de cada estado de obra: a mesma no `Pill`, na barra de planeamento e no Gantt. */
export const WORK_STATE_TONES: Record<WorkState, PillTone> = {
  Planeada: "neutral",
  "Em curso": "amber",
  Concluída: "green",
  Atrasada: "red",
};
