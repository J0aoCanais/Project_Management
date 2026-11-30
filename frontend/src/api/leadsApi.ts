import { contactInputToApi, updateContact, type ContactInput } from "./contactsApi";
import { apiFetch } from "./client";

export type LeadStatus = "Nova" | "Contactada" | "Qualificada" | "Convertida" | "Descartada";

export interface LeadContactEntry {
  id: number;
  date: string;
  channel: string;
  owner: string;
  result: string;
  note: string;
}

export interface LeadProperty {
  id: number;
  propertyType: string;
  typology?: string;
  zoneId: number;
  zone: string;
  saleMotive: string;
  /** O contacto da lead é o proprietário. */
  contactOwns?: boolean;
  address?: string;
  district?: string;
  areaM2?: number;
  askingPrice?: number;
  vvr?: number;
  firstProposal?: number;
  maxProposal?: number;
}

export interface Lead {
  id: number;
  contactId: number;
  contactName: string;
  phone: string;
  zone: string;
  sourceId: number;
  source: string;
  consultant?: { id: number; name: string };
  property?: LeadProperty;
  status: LeadStatus;
  message?: string;
  discardReason?: string;
  createdAt: string;
  contacts: LeadContactEntry[];
}

export interface LeadSource {
  id: number;
  name: string;
}

export interface LeadFilters {
  query?: string;
  status?: LeadStatus;
  sourceId?: number;
  zoneId?: number;
  consultantId?: number;
  showdiscard?: boolean;
}

export interface NewLeadProperty {
  propertyType: string;
  saleMotive: string;
  zoneId: number;
  contactOwns: boolean;
  typology?: string;
  address?: string;
  district?: string;
  areaM2?: number;
  askingPrice?: number;
  vvr?: number;
  firstProposal?: number;
  maxProposal?: number;
}

export type NewLeadInput = {
  leadSourceId: number;
  consultantId?: number;
  message?: string;
  property: NewLeadProperty;
} & (
  | { contactId: number; newContact?: never }
  | { contactId?: never; newContact: ContactInput }
);

export interface UpdateLeadInput {
  leadSourceId: number;
  consultantId: number | null;
  message: string;
  /** Dados do contacto da lead (PATCH /api/contacts/:id). */
  contact?: { id: number; changes: ContactInput };
  /** Dados do imóvel da lead (PATCH /api/properties/:id). */
  property?: { id: number; changes: NewLeadProperty };
}

interface ApiZone {
  id: number;
  name: string;
}

interface ApiContact {
  id: number;
  name: string;
  phone_number: string | null;
  zone: ApiZone | null;
}

interface ApiLeadSource {
  id: number;
  name: string;
  is_active: boolean;
}

interface ApiProperty {
  id: number;
  property_type: string;
  typology: string | null;
  zone: ApiZone;
  sale_motive: string;
  contact_owns?: boolean | null;
  address: string | null;
  district: string | null;
  area_m2: string | null;
  asking_price: string | null;
  vvr: string | null;
  first_proposal?: string | null;
  max_proposal?: string | null;
}

interface ApiContactLog {
  id: number;
  contacted_at: string;
  channel: string;
  responsible: string;
  result: string;
  notes: string | null;
}

interface ApiLead {
  id: number;
  status: LeadStatus;
  message: string | null;
  discard_reason: string | null;
  created_at: string;
  lead_source_id: number;
  lead_source: ApiLeadSource;
  contact: ApiContact;
  consultant: { id: number; name: string } | null;
  property: ApiProperty | null;
  contact_logs: ApiContactLog[];
}

interface Paginated<T> {
  data: T[];
  pagination: { has_next: boolean };
}

function fromApi(lead: ApiLead): Lead {
  return {
    id: lead.id,
    contactId: lead.contact.id,
    contactName: lead.contact.name,
    phone: lead.contact.phone_number ?? "",
    zone: lead.property?.zone.name ?? lead.contact.zone?.name ?? "",
    sourceId: lead.lead_source_id,
    source: lead.lead_source.name,
    consultant: lead.consultant ?? undefined,
    property: lead.property
      ? {
          id: lead.property.id,
          propertyType: lead.property.property_type,
          typology: lead.property.typology ?? undefined,
          zoneId: lead.property.zone.id,
          zone: lead.property.zone.name,
          saleMotive: lead.property.sale_motive,
          contactOwns: lead.property.contact_owns ?? undefined,
          address: lead.property.address ?? undefined,
          district: lead.property.district ?? undefined,
          areaM2: lead.property.area_m2 === null ? undefined : Number(lead.property.area_m2),
          askingPrice: lead.property.asking_price === null ? undefined : Number(lead.property.asking_price),
          vvr: lead.property.vvr === null ? undefined : Number(lead.property.vvr),
          firstProposal: lead.property.first_proposal == null ? undefined : Number(lead.property.first_proposal),
          maxProposal: lead.property.max_proposal == null ? undefined : Number(lead.property.max_proposal),
        }
      : undefined,
    status: lead.status,
    message: lead.message ?? undefined,
    discardReason: lead.discard_reason ?? undefined,
    createdAt: lead.created_at,
    contacts: lead.contact_logs.map((entry) => ({
      id: entry.id,
      date: entry.contacted_at,
      channel: entry.channel,
      owner: entry.responsible,
      result: entry.result,
      note: entry.notes ?? "",
    })),
  };
}

function queryString(filters: LeadFilters, page: number): string {
  const params = new URLSearchParams({ page: String(page), per_page: "100", showdiscard: String(filters.showdiscard ?? false) });
  if (filters.query?.trim()) params.set("search", filters.query.trim());
  if (filters.status) params.set("status", filters.status);
  if (filters.sourceId) params.set("lead_source_id", String(filters.sourceId));
  if (filters.zoneId) params.set("zone_id", String(filters.zoneId));
  if (filters.consultantId) params.set("consultant_id", String(filters.consultantId));
  return params.toString();
}

export async function listLeads(filters: LeadFilters = {}): Promise<Lead[]> {
  const leads: Lead[] = [];
  for (let page = 1; ; page += 1) {
    const result = await apiFetch<Paginated<ApiLead>>(`/leads/?${queryString(filters, page)}`);
    leads.push(...result.data.map(fromApi));
    if (!result.pagination.has_next) return leads;
  }
}

export async function listLeadSources(): Promise<LeadSource[]> {
  const sources = await apiFetch<ApiLeadSource[]>("/configs/lead-sources");
  return sources.filter((source) => source.is_active).map(({ id, name }) => ({ id, name }));
}

export async function getLead(id: number): Promise<Lead> {
  return fromApi(await apiFetch<ApiLead>(`/leads/${id}`));
}

function toApiProperty(property: NewLeadProperty) {
  return {
    property_type: property.propertyType,
    sale_motive: property.saleMotive,
    zone_id: property.zoneId,
    contact_owns: property.contactOwns,
    typology: property.typology || null,
    address: property.address || null,
    district: property.district || null,
    area_m2: property.areaM2 ?? null,
    asking_price: money(property.askingPrice),
    vvr: money(property.vvr),
    first_proposal: money(property.firstProposal),
    max_proposal: money(property.maxProposal),
  };
}

export async function createLead(input: NewLeadInput): Promise<Lead> {
  const body: Record<string, unknown> = {
    lead_source_id: input.leadSourceId,
    consultant_id: input.consultantId ?? null,
    message: input.message?.trim() || null,
    new_property: toApiProperty(input.property),
  };
  if (input.contactId !== undefined) body.contact_id = input.contactId;
  else body.new_contact = await contactInputToApi(input.newContact);
  return fromApi(await apiFetch<ApiLead>("/leads/add", { method: "POST", body: JSON.stringify(body) }));
}

export async function importLeads(inputs: NewLeadInput[]): Promise<{ created: number; skipped: number }> {
  const existing = await listLeads({ showdiscard: true });
  const names = new Set(existing.map((lead) => lead.contactName.trim().toLocaleLowerCase()));
  let created = 0;
  let skipped = 0;
  for (const input of inputs) {
    if (input.newContact && names.has(input.newContact.name.trim().toLocaleLowerCase())) {
      skipped += 1;
      continue;
    }
    const lead = await createLead(input);
    names.add(lead.contactName.trim().toLocaleLowerCase());
    created += 1;
  }
  return { created, skipped };
}

/** Euros para o backend ("150000.00"); vazio ou 0 fica sem valor (o backend só aceita valores > 0). */
const money = (value: number | undefined) => (value && value > 0 ? value.toFixed(2) : null);

/** Edita tudo o que a lead mostra: o contacto, o imóvel e os dados da própria lead. */
export async function updateLead(id: number, input: UpdateLeadInput): Promise<Lead> {
  if (input.contact) await updateContact(input.contact.id, input.contact.changes);
  if (input.property) {
    const property = input.property.changes;
    await apiFetch(`/properties/${input.property.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        property_type: property.propertyType,
        sale_motive: property.saleMotive,
        zone_id: property.zoneId,
        contact_owns: property.contactOwns,
        typology: property.typology ?? null,
        address: property.address ?? null,
        district: property.district ?? null,
        asking_price: money(property.askingPrice),
        vvr: money(property.vvr),
        first_proposal: money(property.firstProposal),
        max_proposal: money(property.maxProposal),
      }),
    });
  }
  return fromApi(
    await apiFetch<ApiLead>(`/leads/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        lead_source_id: input.leadSourceId,
        consultant_id: input.consultantId,
        message: input.message.trim() || null,
      }),
    }),
  );
}

export async function updateLeadStatus(id: number, status: LeadStatus, discardReason?: string): Promise<Lead> {
  return fromApi(
    await apiFetch<ApiLead>(`/leads/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status, ...(discardReason === undefined ? {} : { discard_reason: discardReason }) }),
    }),
  );
}

export async function addLeadContact(
  id: number,
  entry: Omit<LeadContactEntry, "id">,
): Promise<LeadContactEntry> {
  const result = await apiFetch<ApiContactLog>(`/leads/${id}/contact-logs`, {
    method: "POST",
    body: JSON.stringify({
      channel: entry.channel,
      responsible: entry.owner,
      result: entry.result,
      notes: entry.note || null,
      contacted_at: entry.date,
    }),
  });
  return {
    id: result.id,
    date: result.contacted_at,
    channel: result.channel,
    owner: result.responsible,
    result: result.result,
    note: result.notes ?? "",
  };
}

export async function convertLead(id: number): Promise<Lead> {
  return updateLeadStatus(id, "Convertida");
}
