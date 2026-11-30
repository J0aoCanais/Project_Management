import { useEffect, useState } from "react";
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

/**
 * Aviso por cima da página toda quando se carrega num botão de uma parte que ainda usa dados de teste
 * (rotas em `simulatedFeature` ou blocos com `data-simulated`), ou quando um pedido não tem endpoint.
 */
function BackendNotice() {
  const { pathname } = useLocation();
  const [notice, setNotice] = useState<BackendNoticeDetail | null>(null);

  useEffect(() => {
    const show = (event: Event) => setNotice((event as CustomEvent<BackendNoticeDetail>).detail);
    window.addEventListener(BACKEND_NOTICE_EVENT, show);
    return () => window.removeEventListener(BACKEND_NOTICE_EVENT, show);
  }, []);

  // Ao entrar numa área com dados de teste (pelo menu ou por um link), avisa logo; a página abre na mesma por baixo.
  // Só quando se muda de área: navegar dentro de Operações (lista → detalhe) não repete o aviso.
  const area = simulatedFeature(pathname);
  useEffect(() => {
    if (area) notifyNotConnected(area, false, true);
  }, [area]);

  // Esc fecha o aviso, sem fechar também o drawer que está por baixo.
  useEffect(() => {
    if (!notice) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      setNotice(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [notice]);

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
  const close = () => setNotice(null);
  return (
    // Por cima da página toda (e dos drawers): escurece o fundo e o aviso fica ao centro, bem destacado.
    <div data-backend-notice className="fixed inset-0 z-[70] grid place-items-center bg-backdrop p-4 backdrop-blur-[2px]" onMouseDown={close}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="backend-notice-title"
        onMouseDown={(event) => event.stopPropagation()}
        className="w-full max-w-[460px] overflow-hidden rounded-panel border-2 border-accent bg-white shadow-[0_24px_70px_var(--color-shadow)]"
      >
        <div className="flex items-center gap-3 bg-accent px-5 py-4 text-white">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15">
            <Icon name="lock" size={20} />
          </span>
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold tracking-[.6px] uppercase opacity-85">{notice.feature}</span>
            <strong id="backend-notice-title" className="block text-[17px] leading-tight">
              Ainda não está ligado ao backend
            </strong>
          </div>
        </div>
        <div className="grid gap-4 px-5 py-4 text-[13px]">
          <p className="leading-relaxed text-ink">
            {notice.blocked
              ? "Esta ação ainda não tem endpoint no servidor, por isso não foi feita."
              : notice.page
                ? "Pode ver e experimentar esta página, mas ainda usa dados de teste: o que alterar não fica guardado e desaparece ao recarregar a página."
                : "Esta parte da aplicação ainda usa dados de teste: pode experimentar, mas as alterações não ficam guardadas e desaparecem ao recarregar a página."}
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              autoFocus
              onClick={close}
              className="h-[36px] rounded-control bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-dark"
            >
              {notice.page ? "Continuar para a página" : "Entendi"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BackendNotice;
