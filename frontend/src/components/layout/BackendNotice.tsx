import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import { BACKEND_NOTICE_EVENT, notifyNotConnected, simulatedFeature, type BackendNoticeDetail } from "../../lib/backendNotice";
import Icon from "../ui/Icon";

/** Botões que só mudam a vista (separadores, paginação, fechar, cancelar): não são ações e não dão aviso. */
function isViewOnly(button: HTMLElement): boolean {
  const label = (button.getAttribute("aria-label") ?? "").toLowerCase();
  const text = (button.textContent ?? "").trim().toLowerCase();
  return (
    button.getAttribute("role") === "tab" ||
    button.hasAttribute("aria-pressed") ||
    button.closest('nav[aria-label="Paginação"]') !== null ||
    ["fechar", "voltar"].includes(label) ||
    ["cancelar", "anterior", "seguinte", "limpar filtros", "ver", "tentar novamente"].includes(text) ||
    label.startsWith("pré-visualizar")
  );
}

const HIDE_AFTER_MS = 4500;

/**
 * Aviso no canto do ecrã quando se carrega num botão de uma parte que ainda usa dados de teste
 * (rotas em `simulatedFeature` ou blocos com `data-simulated`), ou quando um pedido não tem endpoint.
 */
function BackendNotice() {
  const { pathname } = useLocation();
  const [notice, setNotice] = useState<BackendNoticeDetail | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const show = (event: Event) => {
      setNotice((event as CustomEvent<BackendNoticeDetail>).detail);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setNotice(null), HIDE_AFTER_MS);
    };
    window.addEventListener(BACKEND_NOTICE_EVENT, show);
    return () => {
      window.removeEventListener(BACKEND_NOTICE_EVENT, show);
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    // Fase de captura: o aviso aparece mesmo que o botão pare a propagação. Não impede a ação.
    const onClick = (event: MouseEvent) => {
      const button = (event.target as HTMLElement | null)?.closest<HTMLElement>("button");
      if (!button || button.closest("[data-backend-notice]") || button.closest("aside, header") || isViewOnly(button)) return;
      const area = button.closest<HTMLElement>("[data-simulated]")?.dataset.simulated ?? simulatedFeature(pathname);
      if (area) notifyNotConnected(area);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname]);

  if (!notice) return null;
  return (
    <div
      data-backend-notice
      role="status"
      aria-live="polite"
      // Em baixo à esquerda (ao lado da sidebar) para não tapar o rodapé dos drawers, que abrem à direita.
      className="fixed bottom-4 left-[216px] z-[60] flex max-w-[380px] items-start gap-2.5 rounded-panel border border-accent/40 bg-accent-soft px-3.5 py-3 text-xs text-ink shadow-[0_10px_30px_var(--color-shadow)] max-[720px]:top-2.5 max-[720px]:right-2.5 max-[720px]:bottom-auto max-[720px]:left-2.5 max-[720px]:max-w-none"
    >
      <span className="mt-px text-accent">
        <Icon name="lock" size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <strong className="block text-[13px]">{notice.feature}: ainda não ligado ao backend</strong>
        <span className="text-muted">
          {notice.blocked
            ? "Esta ação ainda não tem endpoint, por isso não foi feita."
            : "Esta parte usa dados de teste: a alteração só fica até recarregar a página."}
        </span>
      </div>
      <button type="button" aria-label="Fechar aviso" onClick={() => setNotice(null)} className="text-muted hover:text-ink">
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}

export default BackendNotice;
