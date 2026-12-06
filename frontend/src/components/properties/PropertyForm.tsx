import { useState, type FormEvent } from "react";

import type { CompactPropertyValues, PropertyInput } from "../../api/propertiesApi";
import { AREA, ENERGY_CERTIFICATE_OPTIONS, PROPERTY_CONDITION_OPTIONS, PROPERTY_TEXT_LIMITS, compactPropertyErrors, propertyErrors } from "../../lib/propertyRules";
import { MONEY, TEXT_LIMITS } from "../../lib/opportunityRules";
import { useZones } from "../../hooks/useZones";
import { contactOwnsOptions, districtOptions, leadPropertyTypeOptions, propertyTypeOptions, saleMotiveOptions, typologyOptions } from "../../temp";
import FormField from "../ui/FormField";
import Notice from "../ui/Notice";
import NumberInput from "../ui/NumberInput";
import Select from "../ui/Select";
import { inputClasses } from "../ui/inputClasses";

interface FullProps {
  variant?: "full";
  /** `id` do `<form>`, para o botão de submeter ficar no rodapé do drawer. */
  formId: string;
  initial?: PropertyInput;
  /** Mensagem do servidor quando recusa a gravação. */
  serverError?: string;
  onSubmit: (input: PropertyInput) => void;
}

interface CompactProps {
  variant: "compact";
  values: CompactPropertyValues;
  zones: { id: number; name: string }[];
  onChange: (values: CompactPropertyValues) => void;
  showErrors: boolean;
  disabled?: boolean;
}

type Props = FullProps | CompactProps;

/** Um valor antigo que já não está na lista continua visível até se escolher outro. */
const withCurrent = (options: string[], current: string) => (current && !options.includes(current) ? [...options, current] : options);

const empty: PropertyInput = {
  address: "",
  typology: "",
  zoneId: "",
  propertyType: "",
  saleMotive: "",
  contactOwns: "",
  district: "",
  listedWithAgency: "",
  advertisedOnline: "",
  areaM2: 0,
  askingPrice: 0,
  vvr: 0,
  firstProposal: 0,
  maxProposal: 0,
  condition: "",
  energyCertificate: "",
};

/** Campos do imóvel: completo para editar, compacto dentro da nova lead. */
function PropertyForm(props: Props) {
  const [values, setValues] = useState<PropertyInput>(() => (props.variant === "compact" ? empty : props.initial ?? empty));
  const [showErrors, setShowErrors] = useState(false);
  const zones = useZones();
  const errors = propertyErrors(values, (zones.data ?? []).map((zone) => zone.id));
  const set = <K extends keyof PropertyInput>(key: K, value: PropertyInput[K]) => setValues((previous) => ({ ...previous, [key]: value }));
  const shown = (key: keyof PropertyInput) => (showErrors ? errors[key] : undefined);

  if (props.variant === "compact") {
    const compactErrors = compactPropertyErrors(props.values, props.zones.map((zone) => zone.id));
    const error = (key: keyof CompactPropertyValues) => (props.showErrors ? compactErrors[key] : undefined);
    const setCompact = <K extends keyof CompactPropertyValues>(key: K, value: CompactPropertyValues[K]) =>
      props.onChange({ ...props.values, [key]: value });
    const zoneOptions = props.zones.map((zone) => ({ value: String(zone.id), label: zone.name }));
    return (
      <div className="grid gap-3 min-[721px]:grid-cols-2">
        <FormField label="Tipo de imóvel" error={error("propertyType")}>
          <Select value={props.values.propertyType} onChange={(value) => setCompact("propertyType", value)} options={leadPropertyTypeOptions} placeholder="Selecionar tipo…" disabled={props.disabled} invalid={!!error("propertyType")} />
        </FormField>
        <FormField label="Motivo de venda" error={error("saleMotive")}>
          <Select value={props.values.saleMotive} onChange={(value) => setCompact("saleMotive", value)} options={saleMotiveOptions} placeholder="Selecionar motivo…" disabled={props.disabled} invalid={!!error("saleMotive")} />
        </FormField>
        <FormField label="Zona" error={error("zoneId")}>
          <Select value={props.values.zoneId} onChange={(value) => setCompact("zoneId", value)} options={zoneOptions} placeholder="Selecionar zona…" disabled={props.disabled} invalid={!!error("zoneId")} />
        </FormField>
        <FormField label="É proprietário?" error={error("contactOwns")}>
          <Select value={props.values.contactOwns} onChange={(value) => setCompact("contactOwns", value)} options={contactOwnsOptions} placeholder="Selecionar…" disabled={props.disabled} invalid={!!error("contactOwns")} />
        </FormField>
        <FormField label="Tipologia (opcional)" error={error("typology")}>
          <Select value={props.values.typology} onChange={(value) => setCompact("typology", value)} options={typologyOptions} placeholder="Selecionar tipologia…" disabled={props.disabled} invalid={!!error("typology")} />
        </FormField>
        <FormField label="Distrito (opcional)" error={error("district")}>
          <Select value={props.values.district} onChange={(value) => setCompact("district", value)} options={districtOptions} placeholder="Selecionar distrito…" disabled={props.disabled} invalid={!!error("district")} />
        </FormField>
        {(
          [
            ["askingPrice", "Preço pedido (opcional)"],
            ["vvr", "VVR (opcional)"],
            ["firstProposal", "Primeira proposta (opcional)"],
            ["maxProposal", "Proposta máxima (opcional)"],
          ] as const
        ).map(([key, label]) => (
          <FormField key={key} label={label} error={error(key)}>
            <NumberInput
              min={MONEY.min}
              max={MONEY.max}
              decimals={MONEY.decimals}
              suffix="€"
              value={props.values[key]}
              onChange={(value) => setCompact(key, value)}
              invalid={!!error(key)}
              disabled={props.disabled}
            />
          </FormField>
        ))}
        <FormField label="Morada (opcional)" error={error("address")} className="min-[721px]:col-span-2">
          <input
            className={`${inputClasses} ${error("address") ? "border-danger" : ""}`}
            value={props.values.address}
            maxLength={TEXT_LIMITS.title}
            placeholder="Rua, número, localidade"
            disabled={props.disabled}
            onChange={(event) => setCompact("address", event.target.value)}
          />
        </FormField>
      </div>
    );
  }

  const { formId, serverError, onSubmit } = props;
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    if (Object.keys(errors).length) return;
    onSubmit({ ...values, address: values.address.trim(), sourceUrl: values.sourceUrl?.trim() || undefined, notes: values.notes?.trim() || undefined });
  };
  const zoneSelectOptions = (zones.data ?? []).map((zone) => ({ value: String(zone.id), label: zone.name }));
  const money = (key: "askingPrice" | "vvr" | "firstProposal" | "maxProposal", label: string) => (
    <FormField label={`${label} (opcional)`} error={shown(key)}>
      <NumberInput min={MONEY.min} max={MONEY.max} decimals={MONEY.decimals} suffix="€" value={values[key]} onChange={(value) => set(key, value)} invalid={!!shown(key)} />
    </FormField>
  );
  const choice = (key: "propertyType" | "saleMotive" | "contactOwns" | "district" | "listedWithAgency" | "advertisedOnline" | "typology", label: string, options: string[], placeholder = "Por indicar") => (
    <FormField label={label} error={shown(key)}>
      <Select value={values[key]} onChange={(value) => set(key, value)} options={options} placeholder={placeholder} invalid={!!shown(key)} />
    </FormField>
  );

  return (
    <form id={formId} noValidate onSubmit={handleSubmit} className="grid gap-3 rounded-panel border border-line bg-white p-3.5 min-[721px]:grid-cols-2">
      {serverError && (
        <div className="min-[721px]:col-span-2">
          <Notice tone="warning">{serverError}</Notice>
        </div>
      )}
      <FormField label="Morada (opcional)" error={shown("address")} className="min-[721px]:col-span-2">
        {/* Textarea para a morada passar para a linha de baixo; continua a ser uma só linha de texto. */}
        <textarea
          rows={2}
          autoFocus
          className={`${inputClasses} resize-none wrap-anywhere`}
          value={values.address}
          maxLength={TEXT_LIMITS.title}
          placeholder="Rua da Sofia, 82, Coimbra"
          onChange={(e) => set("address", e.target.value.replace(/[\r\n]+/g, " "))}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }}
        />
      </FormField>
      {choice("propertyType", "Tipo de imóvel", propertyTypeOptions, "Selecionar tipo…")}
      {choice("saleMotive", "Motivo de venda", saleMotiveOptions, "Selecionar motivo…")}
      <FormField label="Zona" error={shown("zoneId")}>
        <Select value={values.zoneId} onChange={(value) => set("zoneId", value)} options={zoneSelectOptions} placeholder={zones.isPending ? "A carregar zonas…" : "Selecionar zona…"} invalid={!!shown("zoneId")} />
      </FormField>
      {choice("contactOwns", "O contacto é proprietário?", contactOwnsOptions, "Selecionar…")}
      {choice("typology", "Tipologia (opcional)", typologyOptions)}
      {choice("district", "Distrito (opcional)", districtOptions)}
      {choice("listedWithAgency", "Listado com imobiliária? (opcional)", contactOwnsOptions)}
      {choice("advertisedOnline", "Anunciado online? (opcional)", contactOwnsOptions)}
      <FormField label="Área (opcional)" error={shown("areaM2")}>
        <NumberInput min={AREA.min} max={AREA.max} decimals={AREA.decimals} suffix="m²" value={values.areaM2} onChange={(value) => set("areaM2", value)} invalid={!!shown("areaM2")} />
      </FormField>
      <FormField label="Ano de construção (opcional)" error={shown("constructionYear")}>
        <input
          type="text"
          inputMode="numeric"
          maxLength={4}
          className={`${inputClasses} tabular-nums ${shown("constructionYear") ? "border-danger" : ""}`}
          value={values.constructionYear ?? ""}
          placeholder="1978"
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "");
            set("constructionYear", digits ? Number(digits) : undefined);
          }}
        />
      </FormField>
      {money("askingPrice", "Preço pedido")}
      {money("vvr", "VVR")}
      {money("firstProposal", "Primeira proposta")}
      {money("maxProposal", "Proposta máxima")}
      <FormField label="Estado de conservação (opcional)" error={shown("condition")}>
        <Select value={values.condition} onChange={(value) => set("condition", value)} options={withCurrent(PROPERTY_CONDITION_OPTIONS, values.condition)} placeholder="Por indicar" invalid={!!shown("condition")} />
      </FormField>
      <FormField label="Certificado energético (opcional)" error={shown("energyCertificate")}>
        <Select value={values.energyCertificate} onChange={(value) => set("energyCertificate", value)} options={withCurrent(ENERGY_CERTIFICATE_OPTIONS, values.energyCertificate)} placeholder="Por indicar" invalid={!!shown("energyCertificate")} />
      </FormField>
      <FormField label="Data de visita (opcional)" error={shown("visitDate")}>
        <input type="date" className={inputClasses} value={values.visitDate ?? ""} onChange={(e) => set("visitDate", e.target.value || undefined)} />
      </FormField>
      <FormField label="URL do anúncio (opcional)" error={shown("sourceUrl")} className="min-[721px]:col-span-2">
        <input
          type="url"
          className={`${inputClasses} ${shown("sourceUrl") ? "border-danger" : ""}`}
          value={values.sourceUrl ?? ""}
          maxLength={PROPERTY_TEXT_LIMITS.sourceUrl}
          placeholder="https://"
          onChange={(e) => set("sourceUrl", e.target.value)}
        />
      </FormField>
      <FormField label="Notas (opcional)" error={shown("notes")} className="min-[721px]:col-span-2">
        <textarea rows={3} className={`${inputClasses} resize-y`} value={values.notes ?? ""} maxLength={PROPERTY_TEXT_LIMITS.notes} onChange={(e) => set("notes", e.target.value)} />
        <span className="mt-1 block text-right text-[11px] text-muted">
          {(values.notes ?? "").length}/{PROPERTY_TEXT_LIMITS.notes}
        </span>
      </FormField>
    </form>
  );
}

export default PropertyForm;
