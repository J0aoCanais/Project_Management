import { useEffect, useState, type FormEvent } from "react";

import type { Lead } from "../../api/leadsApi";
import type { CompactPropertyValues } from "../../api/propertiesApi";
import { useContacts, useContactTypeOptions } from "../../hooks/useContacts";
import { useCreateLead, useLeadSources, useUpdateLead } from "../../hooks/useLeads";
import { useZones } from "../../hooks/useZones";
import { contactErrors } from "../../lib/contactRules";
import { contactToForm, emptyContactForm, formToContactInput, type ContactFormValues } from "../../lib/contactForm";
import { LEAD_TEXT_LIMITS } from "../../lib/leadRules";
import { compactPropertyErrors } from "../../lib/propertyRules";
import { leadStatusOptions } from "../../temp";
import Button from "../ui/Button";
import Drawer from "../ui/Drawer";
import FormField from "../ui/FormField";
import Notice from "../ui/Notice";
import Select from "../ui/Select";
import SegmentedChoice from "../ui/SegmentedChoice";
import ContactForm from "../contacts/ContactForm";
import PropertyForm from "../properties/PropertyForm";
import { inputClasses } from "../ui/inputClasses";

interface Props {
  onClose: () => void;
  lead?: Lead;
  onCreated?: (lead: Lead) => void;
}

const FORM_ID = "lead-form";
const emptyProperty: CompactPropertyValues = {
  propertyType: "",
  saleMotive: "",
  zoneId: "",
  contactOwns: "",
  typology: "",
  address: "",
  district: "",
  askingPrice: 0,
  vvr: 0,
  firstProposal: 0,
  maxProposal: 0,
};
const emptyNewContact: ContactFormValues = { ...emptyContactForm, type: "" };

function NewLeadDrawer({ onClose, lead, onCreated }: Props) {
  const sourcesQuery = useLeadSources();
  const contactsQuery = useContacts();
  const contactTypesQuery = useContactTypeOptions();
  const zonesQuery = useZones();
  const create = useCreateLead();
  const update = useUpdateLead(lead?.id ?? 0);
  const [mode, setMode] = useState<"existing" | "new">(lead ? "existing" : "new");
  const [contactId, setContactId] = useState(lead ? String(lead.contactId) : "");
  const [contactValues, setContactValues] = useState<ContactFormValues>(lead
    ? { ...emptyContactForm, name: lead.contactName, phone: lead.phone }
    : emptyNewContact);
  const [propertyValues, setPropertyValues] = useState<CompactPropertyValues>(
    lead?.property
      ? {
          ...emptyProperty,
          propertyType: lead.property.propertyType,
          saleMotive: lead.property.saleMotive,
          zoneId: String(lead.property.zoneId),
          contactOwns: lead.property.contactOwns === undefined ? "" : lead.property.contactOwns ? "Sim" : "Não",
          typology: lead.property.typology ?? "",
          address: lead.property.address ?? "",
          district: lead.property.district ?? "",
          askingPrice: lead.property.askingPrice ?? 0,
          vvr: lead.property.vvr ?? 0,
          firstProposal: lead.property.firstProposal ?? 0,
          maxProposal: lead.property.maxProposal ?? 0,
        }
      : emptyProperty,
  );
  const [sourceId, setSourceId] = useState(lead ? String(lead.sourceId) : "");
  const [consultantId, setConsultantId] = useState(lead?.consultant ? String(lead.consultant.id) : "");
  const [message, setMessage] = useState(lead?.message ?? "");
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    const contact = contactsQuery.data?.find((item) => item.id === lead?.contactId);
    if (lead && contact) setContactValues(contactToForm(contact));
  }, [contactsQuery.data, lead]);

  const contacts = contactsQuery.data ?? [];
  const consultants = contacts.filter((contact) => contact.roles.some((role) => role.toLowerCase() === "consultor"));
  const zones = zonesQuery.data ?? [];
  const propertyZones = lead?.property && !zones.some((zone) => zone.id === lead.property?.zoneId)
    ? [...zones, { id: lead.property.zoneId, name: lead.property.zone }]
    : zones;
  const sources = sourcesQuery.data ?? [];
  const sourceOptions = lead && !sources.some((source) => source.id === lead.sourceId)
    ? [...sources, { id: lead.sourceId, name: lead.source }]
    : sources;
  const contactZoneOptions = zones.map((zone) => zone.name);
  const consultantOptions = lead?.consultant && !consultants.some((contact) => contact.id === lead.consultant?.id)
    ? [...consultants, { id: lead.consultant.id, name: lead.consultant.name }]
    : consultants;
  const selectedContact = contacts.find((contact) => contact.id === Number(contactId));
  const typeOptions = contactTypesQuery.data ?? [];
  const typeError = !contactValues.type || !typeOptions.includes(contactValues.type)
    ? "Escolha o tipo de contacto."
    : undefined;
  const errors = {
    // A editar, os dados do contacto e do imóvel também se podem mudar (e são validados).
    contact: lead || mode === "new" ? contactErrors(contactValues) : contactId && selectedContact ? {} : { name: "Escolha o contacto." },
    type: !lead && mode === "new" ? typeError : undefined,
    property: lead && !lead.property ? {} : compactPropertyErrors(propertyValues, propertyZones.map((zone) => zone.id)),
    source: sourceOptions.some((source) => source.id === Number(sourceId)) ? undefined : "Indique a origem.",
    consultant: consultantId && !consultants.some((contact) => contact.id === Number(consultantId)) ? "Escolha um consultor válido." : undefined,
    message: message.length > LEAD_TEXT_LIMITS.message ? `Máximo de ${LEAD_TEXT_LIMITS.message} caracteres.` : undefined,
  };
  const mutation = lead ? update : create;
  const submitDisabled =
    mutation.isPending ||
    sourcesQuery.isLoading ||
    (!lead && zonesQuery.isLoading) ||
    (mode === "new" && contactTypesQuery.isLoading) ||
    sourcesQuery.isError ||
    (!lead && zonesQuery.isError) ||
    ((!!lead || mode === "existing") && (contactsQuery.isLoading || contactsQuery.isError)) ||
    (mode === "new" && contactTypesQuery.isError);
  const serverError = mutation.error instanceof Error ? mutation.error.message : undefined;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setShowErrors(true);
    if (
      Object.keys(errors.contact).length ||
      errors.type ||
      Object.keys(errors.property).length ||
      errors.source ||
      errors.consultant ||
      errors.message
    ) return;

    const property = {
      propertyType: propertyValues.propertyType,
      saleMotive: propertyValues.saleMotive,
      zoneId: Number(propertyValues.zoneId),
      contactOwns: propertyValues.contactOwns === "Sim",
      typology: propertyValues.typology || undefined,
      address: propertyValues.address.trim() || undefined,
      district: propertyValues.district || undefined,
      askingPrice: propertyValues.askingPrice || undefined,
      vvr: propertyValues.vvr || undefined,
      firstProposal: propertyValues.firstProposal || undefined,
      maxProposal: propertyValues.maxProposal || undefined,
    };
    const leadSourceId = Number(sourceId);
    const selectedConsultantId = consultantId ? Number(consultantId) : null;
    if (lead) {
      const currentContact = contacts.find((item) => item.id === lead.contactId);
      update.mutate(
        {
          leadSourceId,
          consultantId: selectedConsultantId,
          message: message.trim(),
          contact: { id: lead.contactId, changes: formToContactInput(contactValues, currentContact) },
          property: lead.property ? { id: lead.property.id, changes: property } : undefined,
        },
        { onSuccess: onClose },
      );
      return;
    }

    create.mutate(
      mode === "existing"
        ? {
            leadSourceId,
            consultantId: selectedConsultantId ?? undefined,
            message: message.trim(),
            property,
            contactId: Number(contactId),
          }
        : {
            leadSourceId,
            consultantId: selectedConsultantId ?? undefined,
            message: message.trim(),
            property,
            newContact: formToContactInput(contactValues),
          },
      {
        onSuccess: (createdLead) => {
          onCreated?.(createdLead);
          onClose();
        },
      },
    );
  };

  return (
    <Drawer
      title={lead ? "Editar lead" : "Nova lead"}
      subtitle={lead ? "Atualize o contacto, o imóvel e os dados da lead." : `A lead será criada com o estado ${leadStatusOptions[0]}.`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form={FORM_ID} disabled={submitDisabled}>
            {mutation.isPending ? "A guardar…" : lead ? "Guardar alterações" : "Criar lead"}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={handleSubmit} className="grid gap-4">
        {serverError && <Notice tone="warning">{serverError}</Notice>}
        {(sourcesQuery.isError || (!lead && zonesQuery.isError) || (mode === "new" && contactTypesQuery.isError)) && (
          <Notice tone="warning">Não foi possível carregar as opções necessárias. Tente novamente.</Notice>
        )}

        {!lead && (
          <SegmentedChoice
            label="Contacto da lead"
            value={mode}
            onChange={(value) => {
              setMode(value);
              setContactId("");
              setContactValues(emptyNewContact);
            }}
            options={[
              { value: "existing", label: "Contacto existente" },
              { value: "new", label: "Novo contacto" },
            ]}
          />
        )}

        <section className="grid gap-3 rounded-panel border border-line bg-white p-3.5">
          <h2 className="text-sm font-semibold">Contacto</h2>
          {mode === "existing" && !lead ? (
            <FormField label="Contacto" error={showErrors ? errors.contact.name : undefined}>
              <Select
                value={contactId}
                onChange={setContactId}
                options={contacts.map((contact) => ({
                  value: String(contact.id),
                  label: contact.phone ? `${contact.name} · ${contact.phone}` : contact.name,
                }))}
                placeholder={contactsQuery.isLoading ? "A carregar contactos…" : "Selecionar contacto…"}
                disabled={contactsQuery.isLoading || contactsQuery.isError}
                invalid={showErrors && !!errors.contact.name}
              />
              {contactsQuery.isError && <span className="mt-1 block text-xs text-danger">Não foi possível carregar os contactos.</span>}
            </FormField>
          ) : (
            <ContactForm
              embedded
              values={contactValues}
              onChange={setContactValues}
              errors={contactErrors(contactValues)}
              showErrors={showErrors}
              typeOptions={lead ? undefined : typeOptions}
              typeError={errors.type}
              showType={!lead}
              zoneOptions={contactZoneOptions}
            />
          )}
        </section>

        <section className="grid gap-3 rounded-panel border border-line bg-white p-3.5">
          <h2 className="text-sm font-semibold">Imóvel</h2>
          {lead && !lead.property ? (
            <Notice tone="warning">Esta lead não tem um imóvel associado e não pode ser editada com o novo formulário.</Notice>
          ) : (
            <PropertyForm
              variant="compact"
              values={propertyValues}
              onChange={setPropertyValues}
              showErrors={showErrors}
              zones={propertyZones}
            />
          )}
        </section>

        <section className="grid gap-3 rounded-panel border border-line bg-white p-3.5 min-[721px]:grid-cols-2">
          <h2 className="text-sm font-semibold min-[721px]:col-span-2">Dados da lead</h2>
          <FormField label="Origem" error={showErrors ? errors.source : undefined}>
            <Select
              value={sourceId}
              onChange={setSourceId}
              options={sourceOptions.map((source) => ({ value: String(source.id), label: source.name }))}
              placeholder="Selecionar origem…"
              invalid={showErrors && !!errors.source}
            />
          </FormField>
          <FormField label="Consultor">
            <Select
              value={consultantId}
              onChange={setConsultantId}
              options={consultantOptions.map((contact) => ({ value: String(contact.id), label: contact.name }))}
              placeholder="Sem consultor"
              invalid={showErrors && !!errors.consultant}
            />
            {showErrors && errors.consultant && <span className="mt-1 block text-xs text-danger">{errors.consultant}</span>}
          </FormField>
          <FormField label="Mensagem recebida (opcional)" error={showErrors ? errors.message : undefined} className="min-[721px]:col-span-2">
            <textarea
              className={`${inputClasses} resize-none wrap-anywhere`}
              rows={3}
              value={message}
              maxLength={LEAD_TEXT_LIMITS.message}
              onChange={(event) => setMessage(event.target.value)}
            />
          </FormField>
        </section>
      </form>
    </Drawer>
  );
}

export default NewLeadDrawer;
