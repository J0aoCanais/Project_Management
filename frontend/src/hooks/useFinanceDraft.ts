import { useEffect, useState } from "react";

import type { ExtraCost } from "../api/opportunitiesApi";

/** Valores de um formulário financeiro e os "Outros custos". `V` muda entre oportunidades e operações. */
export interface FinanceDraft<V> {
  values: V;
  extras: ExtraCost[];
}

/** Alterações por guardar de um formulário financeiro. Sem edições, mostra sempre o que está guardado. */
export function useFinanceDraft<V>(saved: FinanceDraft<V>) {
  const [draft, setDraft] = useState<FinanceDraft<V> | null>(null);

  const current = draft ?? saved;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved);

  // A navegação dentro da aplicação é bloqueada com o useBlocker (no detalhe); isto cobre recarregar e fechar o separador.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return {
    current,
    dirty,
    setValues: (values: V) => setDraft((previous) => ({ ...(previous ?? saved), values })),
    setExtras: (extras: ExtraCost[]) => setDraft((previous) => ({ ...(previous ?? saved), extras })),
    discard: () => setDraft(null),
    /** Depois de guardar: mantém o que tiver sido escrito entretanto. */
    markSaved: (sent: FinanceDraft<V>) => setDraft((previous) => (previous === sent ? null : previous)),
  };
}
