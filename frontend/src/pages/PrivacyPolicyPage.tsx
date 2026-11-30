import DataControllerBlock from "../components/legal/DataControllerBlock";
import PolicySectionBlock from "../components/legal/PolicySectionBlock";
import PublicLayout from "../components/legal/PublicLayout";
import Panel from "../components/ui/Panel";
import { dataController, privacyPolicy } from "../content/privacyPolicy";
import { formatIsoDate } from "../lib/format";

/** Página pública, fora do AuthGate. */
function PrivacyPolicyPage() {
  return (
    <PublicLayout>
      <h1 className="text-[22px] font-bold tracking-[-0.35px]">Política de Privacidade</h1>
      <p className="mt-1 mb-4 text-[11px] text-muted">
        Versão {privacyPolicy.version} · Atualizada em {formatIsoDate(privacyPolicy.updatedAt)}
      </p>
      <div className="grid gap-3.5">
        <DataControllerBlock controller={dataController} />
        <Panel className="grid gap-5 p-4 min-[721px]:p-6">
          {privacyPolicy.sections.map((section, index) => (
            <PolicySectionBlock key={section.id} number={index + 2} section={section} />
          ))}
        </Panel>
      </div>
    </PublicLayout>
  );
}

export default PrivacyPolicyPage;
