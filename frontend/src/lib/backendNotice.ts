// Aviso "ainda não ligado ao backend": as partes da aplicação que ainda usam dados de teste mostram-no
// quando se carrega num botão de ação, para ninguém pensar que a alteração ficou guardada.

export const BACKEND_NOTICE_EVENT = "backend-notice";

export interface BackendNoticeDetail {
  /** Área ou funcionalidade, ex.: "Operações" ou "Notas do histórico de fases". */
  feature: string;
  /** Com `blocked`, a ação não foi feita (não há onde a guardar). Sem ele, foi feita só nos dados de teste. */
  blocked?: boolean;
  /** Com `page`, o aviso aparece ao entrar na página (pelo menu), antes de se carregar em qualquer botão. */
  page?: boolean;
}

export function notifyNotConnected(feature: string, blocked = false, page = false): void {
  window.dispatchEvent(new CustomEvent<BackendNoticeDetail>(BACKEND_NOTICE_EVENT, { detail: { feature, blocked, page } }));
}

/** Rotas que ainda funcionam só com dados de teste (src/temp.tsx). */
const SIMULATED_ROUTES: [RegExp, string][] = [
  [/^\/operacoes/, "Operações"],
  [/^\/obras/, "Obras"],
  [/^\/investidores/, "Investidores"],
  [/^\/financas/, "Finanças"],
  [/^\/documentos/, "Documentos"],
  [/^\/definicoes/, "Definições"],
];

export function simulatedFeature(pathname: string): string | undefined {
  return SIMULATED_ROUTES.find(([pattern]) => pattern.test(pathname))?.[1];
}
