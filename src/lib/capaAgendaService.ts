import { supabase, isSupabaseConfigured } from './supabase';
import {
  EscalaItem,
  ProcessoItem,
  UserProfile,
  isUserDiretor,
  isUserMaster,
  resolveEffectiveTipoUsuario,
} from '../types';

export type CapaAgendaEscopo = 'INDIVIDUAL' | 'COLETIVA';

export type CapaAgendaCategoriaIndividual =
  | 'VISTORIA'
  | 'REUNIAO'
  | 'PRAZO'
  | 'PLANTAO'
  | 'TAREFA'
  | 'OUTRO';

export type CapaAgendaCategoriaColetiva =
  | 'PLANTAO'
  | 'MUTIRAO'
  | 'REUNIAO_GERAL'
  | 'EVENTO'
  | 'ANIVERSARIO'
  | 'FERIADO'
  | 'FACULTATIVO'
  | 'AVISO_COLETIVO';

export type CapaAgendaStatus = 'PENDENTE' | 'EM_ANDAMENTO' | 'CONCLUIDO';

export interface CapaAgendaItem {
  id: string;
  escopo: CapaAgendaEscopo;
  titulo: string;
  data: string; // YYYY-MM-DD
  hora_inicio?: string; // HH:MM
  hora_fim?: string; // HH:MM
  categoria: string;
  status: CapaAgendaStatus;
  local?: string;
  numero_pasta?: string;
  observacoes?: string;
  // Escopo INDIVIDUAL
  servidor_id?: string;
  servidor_email?: string;
  servidor_nome?: string;
  // Escopo COLETIVA
  setor_alvo?: string;
  servidores_envolvidos?: string[];
  publicar_na_escala?: boolean;
  escala_id?: string;
  criado_por_id?: string;
  criado_por_nome?: string;
  criado_por_cargo?: string;
  criado_em: string;
  atualizado_em: string;
}

export const LS_CAPA_AGENDA_KEY = 'visa_capa_agenda_itens_v1';
export const LS_CAPA_AGENDA_SYNCED_IDS_KEY = 'visa_capa_agenda_synced_ids_v1';
export const CAPA_AGENDA_EVENT = 'visa_capa_agenda_updated';

export interface CapaAgendaSyncResult {
  items: CapaAgendaItem[];
  syncedSupabase: boolean;
  missingTable: boolean;
  errorMessage?: string;
}

export const INDIVIDUAL_CATEGORIAS: { value: CapaAgendaCategoriaIndividual; label: string }[] = [
  { value: 'VISTORIA', label: 'Vistoria' },
  { value: 'PRAZO', label: 'Retorno / Prazo' },
  { value: 'REUNIAO', label: 'Reunião' },
  { value: 'PLANTAO', label: 'Plantão' },
  { value: 'TAREFA', label: 'Tarefa interna' },
  { value: 'OUTRO', label: 'Compromisso' },
];

export const COLETIVA_CATEGORIAS: { value: CapaAgendaCategoriaColetiva; label: string }[] = [
  { value: 'PLANTAO', label: 'Plantão operacional' },
  { value: 'MUTIRAO', label: 'Mutirão / Operação conjunta' },
  { value: 'REUNIAO_GERAL', label: 'Reunião geral' },
  { value: 'EVENTO', label: 'Evento / Capacitação' },
  { value: 'ANIVERSARIO', label: 'Aniversário de servidor' },
  { value: 'FERIADO', label: 'Feriado' },
  { value: 'FACULTATIVO', label: 'Ponto facultativo' },
  { value: 'AVISO_COLETIVO', label: 'Prazo / Comunicado coletivo' },
];

export const SETORES_COLETIVA_OPCOES = [
  'TODOS OS SERVIDORES',
  'VIGILÂNCIA SANITÁRIA',
  'ALIMENTOS',
  'SAÚDE',
  'HABITE-SE E ENGENHARIA',
  'SANEAMENTO E AMBIENTAL',
  'LABORATÓRIO',
  'CCPU',
  'FEIRAS E EVENTOS',
  'ADMINISTRATIVO',
];

export function canUserManageCollectiveAgenda(user: UserProfile | null | undefined): boolean {
  return isUserMaster(user) || isUserDiretor(user);
}

export function normalizeTextMatch(value?: string | null): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function doesServerMatchUser(
  targetText: string | undefined | null,
  user: UserProfile | null | undefined
): boolean {
  if (!user) return false;
  const hay = normalizeTextMatch(targetText);
  if (!hay) return false;
  if (hay.includes('todos') || hay.includes('toda a equipe') || hay === 'geral') return true;

  const fullName = normalizeTextMatch(user.nome_completo);
  const email = normalizeTextMatch(user.email);
  if (fullName && hay.includes(fullName)) return true;
  if (email && hay.includes(email)) return true;

  const parts = fullName.split(/\s+/).filter((p) => p.length >= 3);
  if (parts.length >= 2) {
    const first = parts[0];
    const last = parts[parts.length - 1];
    if (hay.includes(first) && hay.includes(last)) return true;
  } else if (parts.length === 1 && hay.includes(parts[0])) {
    return true;
  }
  return false;
}

export function isIndividualItemOwnedByUser(
  item: CapaAgendaItem,
  user: UserProfile | null | undefined
): boolean {
  if (item.escopo !== 'INDIVIDUAL' || !user) return false;
  if (item.servidor_id && user.id && item.servidor_id === user.id) return true;
  const itemEmail = normalizeTextMatch(item.servidor_email);
  const userEmail = normalizeTextMatch(user.email);
  if (itemEmail && userEmail && itemEmail === userEmail) return true;
  const itemName = normalizeTextMatch(item.servidor_nome);
  const userName = normalizeTextMatch(user.nome_completo);
  if (itemName && userName && itemName === userName) return true;
  return false;
}

export function loadCapaAgendaItens(): CapaAgendaItem[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_CAPA_AGENDA_KEY) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistCapaAgendaItens(items: CapaAgendaItem[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_CAPA_AGENDA_KEY, JSON.stringify(items));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CAPA_AGENDA_EVENT));
    }
  } catch (err) {
    console.warn('Erro ao salvar agenda no armazenamento local:', err);
  }
}

function loadSyncedIds(): Set<string> {
  try {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(LS_CAPA_AGENDA_SYNCED_IDS_KEY)
        : null;
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function persistSyncedIds(ids: Set<string>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_CAPA_AGENDA_SYNCED_IDS_KEY, JSON.stringify(Array.from(ids)));
    }
  } catch {}
}

function isMissingSupabaseTableError(err: any): boolean {
  if (!err) return false;
  const msg = String(err.message || '');
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('Could not find the table')
  );
}

function mapRowFromSupabase(row: any): CapaAgendaItem {
  const escopo: CapaAgendaEscopo = row.escopo === 'COLETIVA' ? 'COLETIVA' : 'INDIVIDUAL';
  const servidoresArr = Array.isArray(row.servidores_envolvidos)
    ? row.servidores_envolvidos.map(String)
    : [];
  const now = new Date().toISOString();
  return {
    id: String(row.id),
    escopo,
    titulo: String(row.titulo || ''),
    data: String(row.data || '').slice(0, 10),
    hora_inicio: row.hora_inicio || undefined,
    hora_fim: row.hora_fim || undefined,
    categoria: String(row.categoria || 'OUTRO'),
    status: (row.status || 'PENDENTE') as CapaAgendaStatus,
    local: row.local || undefined,
    numero_pasta: row.numero_pasta || undefined,
    observacoes: row.observacoes || undefined,
    servidor_id: row.servidor_id || undefined,
    servidor_email: row.servidor_email || undefined,
    servidor_nome: row.servidor_nome || undefined,
    setor_alvo: row.setor_alvo || undefined,
    servidores_envolvidos: servidoresArr.length > 0 ? servidoresArr : undefined,
    publicar_na_escala: Boolean(row.publicar_na_escala),
    escala_id: row.escala_id || undefined,
    criado_por_id: row.criado_por_id || undefined,
    criado_por_nome: row.criado_por_nome || undefined,
    criado_por_cargo: row.criado_por_cargo || undefined,
    criado_em: row.criado_em || now,
    atualizado_em: row.atualizado_em || now,
  };
}

function mapItemToSupabasePayload(item: CapaAgendaItem) {
  const now = new Date().toISOString();
  return {
    id: item.id,
    escopo: item.escopo,
    titulo: item.titulo,
    data: item.data,
    hora_inicio: item.hora_inicio || null,
    hora_fim: item.hora_fim || null,
    categoria: item.categoria,
    status: item.status || 'PENDENTE',
    local: item.local || null,
    numero_pasta: item.numero_pasta || null,
    observacoes: item.observacoes || null,
    servidor_id: item.servidor_id || null,
    servidor_email: item.servidor_email || null,
    servidor_nome: item.servidor_nome || null,
    setor_alvo: item.setor_alvo || null,
    servidores_envolvidos: Array.isArray(item.servidores_envolvidos)
      ? item.servidores_envolvidos
      : [],
    publicar_na_escala: Boolean(item.publicar_na_escala),
    escala_id: item.escala_id || null,
    criado_por_id: item.criado_por_id || null,
    criado_por_nome: item.criado_por_nome || null,
    criado_por_cargo: item.criado_por_cargo || null,
    criado_em: item.criado_em || now,
    atualizado_em: item.atualizado_em || now,
  };
}

export function upsertCapaAgendaItem(item: CapaAgendaItem): CapaAgendaItem[] {
  const current = loadCapaAgendaItens();
  const idx = current.findIndex((x) => x.id === item.id);
  const now = new Date().toISOString();
  const normalized: CapaAgendaItem = {
    ...item,
    criado_em: item.criado_em || now,
    atualizado_em: now,
  };
  const updated =
    idx >= 0
      ? current.map((x, i) => (i === idx ? normalized : x))
      : [normalized, ...current];
  persistCapaAgendaItens(updated);
  return updated;
}

export function deleteCapaAgendaItem(itemId: string): CapaAgendaItem[] {
  const current = loadCapaAgendaItens();
  const updated = current.filter((x) => x.id !== itemId);
  persistCapaAgendaItens(updated);
  return updated;
}

function isTransientFetchError(errOrMsg: unknown): boolean {
  const msg = String(
    (errOrMsg as any)?.message ?? errOrMsg ?? ''
  ).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('aborterror') ||
    msg.includes('aborted')
  );
}

let inFlightAgendaSync: Promise<CapaAgendaSyncResult> | null = null;
let lastAgendaSyncAt = 0;

export async function syncCapaAgendaFromSupabase(force = false): Promise<CapaAgendaSyncResult> {
  if (inFlightAgendaSync) {
    return inFlightAgendaSync;
  }

  const nowTs = Date.now();
  if (!force && nowTs - lastAgendaSyncAt < 1500) {
    return {
      items: loadCapaAgendaItens(),
      syncedSupabase: true,
      missingTable: false,
    };
  }

  const run = async (): Promise<CapaAgendaSyncResult> => {
    const localItems = loadCapaAgendaItens();
    if (!isSupabaseConfigured || !supabase) {
      return {
        items: localItems,
        syncedSupabase: false,
        missingTable: false,
        errorMessage: 'Supabase não configurado no ambiente.',
      };
    }

    try {
      const { data, error } = await supabase
        .from('agenda_itens')
        .select('*')
        .order('data', { ascending: true });

      if (error) {
        return {
          items: localItems,
          syncedSupabase: false,
          missingTable: isMissingSupabaseTableError(error),
          errorMessage: error.message,
        };
      }

      const remoteItems = Array.isArray(data) ? data.map(mapRowFromSupabase) : [];
      const remoteMap = new Map<string, CapaAgendaItem>(remoteItems.map((r) => [r.id, r]));
      const syncedIds = loadSyncedIds();

      const unsyncedLocals: CapaAgendaItem[] = [];
      const mergedMap = new Map<string, CapaAgendaItem>();

      // Itens remotos são a base autoritativa; preserva versão local se mais recente
      for (const r of remoteItems) {
        const localMatch = localItems.find((l) => l.id === r.id);
        if (
          localMatch &&
          localMatch.atualizado_em &&
          r.atualizado_em &&
          localMatch.atualizado_em > r.atualizado_em
        ) {
          mergedMap.set(r.id, localMatch);
          if (!localMatch.id.startsWith('aniv-')) {
            unsyncedLocals.push(localMatch);
          }
        } else {
          mergedMap.set(r.id, r);
        }
      }

      // Itens locais criados offline ou antes da criação da tabela no Supabase sobem automaticamente
      for (const loc of localItems) {
        if (!loc.id || loc.id.startsWith('aniv-')) continue;
        if (!remoteMap.has(loc.id) && !syncedIds.has(loc.id)) {
          mergedMap.set(loc.id, loc);
          unsyncedLocals.push(loc);
        }
      }

      let upsertSucceeded = true;
      if (unsyncedLocals.length > 0) {
        const payloads = unsyncedLocals.map(mapItemToSupabasePayload);
        const { error: upErr } = await supabase
          .from('agenda_itens')
          .upsert(payloads, { onConflict: 'id' });
        if (upErr) {
          upsertSucceeded = false;
          if (!isTransientFetchError(upErr)) {
            console.warn('Erro ao enviar pendências locais da agenda para o Supabase:', upErr.message);
          }
        }
      }

      const mergedList = Array.from(mergedMap.values());
      persistCapaAgendaItens(mergedList);
      if (upsertSucceeded) {
        persistSyncedIds(new Set(mergedList.map((i) => i.id)));
      } else {
        const failedIds = new Set(unsyncedLocals.map((i) => i.id));
        persistSyncedIds(new Set(mergedList.filter((i) => !failedIds.has(i.id)).map((i) => i.id)));
      }

      lastAgendaSyncAt = Date.now();
      return {
        items: mergedList,
        syncedSupabase: upsertSucceeded,
        missingTable: false,
      };
    } catch (err: any) {
      if (!isTransientFetchError(err)) {
        console.warn('Erro ao sincronizar agenda com Supabase:', err);
      }
      return {
        items: localItems,
        syncedSupabase: false,
        missingTable: false,
        errorMessage: err?.message || 'Erro de conexão com Supabase',
      };
    } finally {
      inFlightAgendaSync = null;
    }
  };

  inFlightAgendaSync = run();
  return inFlightAgendaSync;
}

export async function upsertCapaAgendaItemWithSync(
  item: CapaAgendaItem
): Promise<CapaAgendaSyncResult> {
  const now = new Date().toISOString();
  const normalized: CapaAgendaItem = {
    ...item,
    criado_em: item.criado_em || now,
    atualizado_em: now,
  };
  const updated = upsertCapaAgendaItem(normalized);

  if (!isSupabaseConfigured || !supabase) {
    return {
      items: updated,
      syncedSupabase: false,
      missingTable: false,
      errorMessage: 'Supabase não configurado no ambiente.',
    };
  }

  try {
    const payload = mapItemToSupabasePayload(normalized);
    const { error } = await supabase
      .from('agenda_itens')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      return {
        items: updated,
        syncedSupabase: false,
        missingTable: isMissingSupabaseTableError(error),
        errorMessage: error.message,
      };
    }

    const syncedIds = loadSyncedIds();
    syncedIds.add(normalized.id);
    persistSyncedIds(syncedIds);

    return {
      items: updated,
      syncedSupabase: true,
      missingTable: false,
    };
  } catch (err: any) {
    return {
      items: updated,
      syncedSupabase: false,
      missingTable: false,
      errorMessage: err?.message || 'Erro inesperado ao salvar no Supabase.',
    };
  }
}

export async function deleteCapaAgendaItemWithSync(
  itemId: string
): Promise<CapaAgendaSyncResult> {
  const updated = deleteCapaAgendaItem(itemId);

  if (!isSupabaseConfigured || !supabase) {
    return {
      items: updated,
      syncedSupabase: false,
      missingTable: false,
      errorMessage: 'Supabase não configurado no ambiente.',
    };
  }

  try {
    const { error } = await supabase.from('agenda_itens').delete().eq('id', itemId);
    if (error) {
      return {
        items: updated,
        syncedSupabase: false,
        missingTable: isMissingSupabaseTableError(error),
        errorMessage: error.message,
      };
    }

    const syncedIds = loadSyncedIds();
    syncedIds.delete(itemId);
    persistSyncedIds(syncedIds);

    return {
      items: updated,
      syncedSupabase: true,
      missingTable: false,
    };
  } catch (err: any) {
    return {
      items: updated,
      syncedSupabase: false,
      missingTable: false,
      errorMessage: err?.message || 'Erro inesperado ao remover do Supabase.',
    };
  }
}

export function subscribeCapaAgendaRealtime(onSync?: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => {};
  try {
    const channel = supabase
      .channel('public:agenda_itens')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'agenda_itens' },
        () => {
          syncCapaAgendaFromSupabase()
            .then(() => onSync?.())
            .catch(() => {});
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  } catch {
    return () => {};
  }
}

export function getCategoriaLabel(escopo: CapaAgendaEscopo, categoria: string): string {
  const list = escopo === 'INDIVIDUAL' ? INDIVIDUAL_CATEGORIAS : COLETIVA_CATEGORIAS;
  return list.find((c) => c.value === categoria)?.label || categoria;
}

export function mapColetivaCategoriaToEscalaTipo(
  categoria: string
): EscalaItem['tipo'] {
  if (categoria === 'PLANTAO') return 'PLANTAO';
  if (categoria === 'FERIADO') return 'FERIADO';
  if (categoria === 'FACULTATIVO') return 'FACULTATIVO';
  return 'EVENTO';
}

export function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseUserBirthMonthDay(
  dataNascimento?: string | null
): { month: string; day: string } | null {
  if (!dataNascimento) return null;
  const raw = dataNascimento.trim();
  if (!raw) return null;

  let monthNum = 0;
  let dayNum = 0;

  const datePart = raw.includes('T') ? raw.split('T')[0] : raw;
  if (datePart.includes('-')) {
    const parts = datePart.split('-');
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        monthNum = parseInt(parts[1], 10);
        dayNum = parseInt(parts[2], 10);
      } else {
        dayNum = parseInt(parts[0], 10);
        monthNum = parseInt(parts[1], 10);
      }
    }
  } else if (datePart.includes('/')) {
    const parts = datePart.split('/');
    if (parts.length >= 2) {
      dayNum = parseInt(parts[0], 10);
      monthNum = parseInt(parts[1], 10);
    }
  }

  if (
    !Number.isFinite(monthNum) ||
    !Number.isFinite(dayNum) ||
    monthNum < 1 ||
    monthNum > 12 ||
    dayNum < 1 ||
    dayNum > 31
  ) {
    return null;
  }

  return {
    month: String(monthNum).padStart(2, '0'),
    day: String(dayNum).padStart(2, '0'),
  };
}

export function buildBirthdaysCollectiveItems(
  users: UserProfile[],
  referenceDate = new Date()
): CapaAgendaItem[] {
  const year = referenceDate.getFullYear();
  const seen = new Set<string>();
  const nowIso = referenceDate.toISOString();
  const items: CapaAgendaItem[] = [];

  for (const u of users) {
    if (resolveEffectiveTipoUsuario(u) !== 'SERVIDOR') continue;
    const birth = parseUserBirthMonthDay(u.data_nascimento);
    if (!birth || !u.nome_completo) continue;

    const dedupKey = normalizeTextMatch(u.email || u.id || u.nome_completo);
    if (!dedupKey || seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    items.push({
      id: `aniv-${u.id || dedupKey}`,
      escopo: 'COLETIVA',
      titulo: `Aniversário de ${u.nome_completo}`,
      data: `${year}-${birth.month}-${birth.day}`,
      categoria: 'ANIVERSARIO',
      status: 'PENDENTE',
      setor_alvo: u.setor || 'TODOS OS SERVIDORES',
      servidores_envolvidos: [u.nome_completo],
      observacoes: `${u.cargo || 'Servidor VISA'} · Data comemorativa (${birth.day}/${birth.month})`,
      criado_por_nome: 'Cadastro de Servidores',
      criado_em: nowIso,
      atualizado_em: nowIso,
    });
  }

  return items.sort((a, b) => a.data.localeCompare(b.data));
}

export interface AgendaHojeSummary {
  todayIso: string;
  tomorrowIso: string;
  individualHojeCount: number;
  vistoriasHojeCount: number;
  coletivaHojeCount: number;
  aniversariosHojeNomes: string[];
  totalHoje: number;
  temCompromissoHoje: boolean;
  individualAmanhaCount: number;
  vistoriasAmanhaCount: number;
  coletivaAmanhaCount: number;
  aniversariosAmanhaNomes: string[];
  totalAmanha: number;
  temCompromissoAmanha: boolean;
}

function computeAgendaDayMetrics(params: {
  targetIso: string;
  referenceDate: Date;
  currentUser: UserProfile | null;
  users: UserProfile[];
  processos: ProcessoItem[];
  escala: EscalaItem[];
  agendaItens: CapaAgendaItem[];
  linkedEscalaIds: Set<string>;
}) {
  const {
    targetIso,
    referenceDate,
    currentUser,
    users,
    processos,
    escala,
    agendaItens,
    linkedEscalaIds,
  } = params;

  const individualCount = agendaItens.filter(
    (item) =>
      isIndividualItemOwnedByUser(item, currentUser) &&
      item.data === targetIso &&
      item.status !== 'CONCLUIDO'
  ).length;

  const vistoriasCount = processos.filter((p) => {
    if (p.status === 'DEFERIDO' || p.status === 'INDEFERIDO') return false;
    if (p.status !== 'VISTORIA AGENDADA' && !p.agendado_para) return false;
    const targetDate = (p.agendado_para || p.prazo_vistoria || '').trim().slice(0, 10);
    if (targetDate !== targetIso) return false;
    return doesServerMatchUser(p.fiscal_responsavel, currentUser);
  }).length;

  const coletivosManualCount = agendaItens.filter(
    (item) =>
      item.escopo === 'COLETIVA' &&
      item.data === targetIso &&
      item.status !== 'CONCLUIDO'
  ).length;

  const escalasCount = escala.filter(
    (e) => !linkedEscalaIds.has(String(e.id)) && (e.data || '').slice(0, 10) === targetIso
  ).length;

  const aniversarios = buildBirthdaysCollectiveItems(users, referenceDate).filter(
    (a) => a.data === targetIso
  );

  const aniversariosNomes = aniversarios
    .map((a) => a.servidores_envolvidos?.[0] || a.titulo.replace('Aniversário de ', ''))
    .filter(Boolean);

  const coletivaCount = coletivosManualCount + escalasCount + aniversarios.length;
  const total = individualCount + vistoriasCount + coletivaCount;

  return {
    individualCount,
    vistoriasCount,
    coletivaCount,
    aniversariosNomes,
    total,
  };
}

export function getAgendaHojeSummary(params: {
  currentUser: UserProfile | null;
  users: UserProfile[];
  processos: ProcessoItem[];
  escala: EscalaItem[];
  agendaItens?: CapaAgendaItem[];
}): AgendaHojeSummary {
  const todayRef = new Date();
  const tomorrowRef = new Date();
  tomorrowRef.setDate(tomorrowRef.getDate() + 1);

  const todayIso = getLocalIsoDate(0);
  const tomorrowIso = getLocalIsoDate(1);
  const { currentUser, users, processos, escala } = params;
  const agendaItens = params.agendaItens ?? loadCapaAgendaItens();

  const linkedEscalaIds = new Set(
    agendaItens
      .filter((item) => item.escopo === 'COLETIVA')
      .map((c) => c.escala_id)
      .filter(Boolean) as string[]
  );

  const hoje = computeAgendaDayMetrics({
    targetIso: todayIso,
    referenceDate: todayRef,
    currentUser,
    users,
    processos,
    escala,
    agendaItens,
    linkedEscalaIds,
  });

  const amanha = computeAgendaDayMetrics({
    targetIso: tomorrowIso,
    referenceDate: tomorrowRef,
    currentUser,
    users,
    processos,
    escala,
    agendaItens,
    linkedEscalaIds,
  });

  return {
    todayIso,
    tomorrowIso,
    individualHojeCount: hoje.individualCount,
    vistoriasHojeCount: hoje.vistoriasCount,
    coletivaHojeCount: hoje.coletivaCount,
    aniversariosHojeNomes: hoje.aniversariosNomes,
    totalHoje: hoje.total,
    temCompromissoHoje: hoje.total > 0,
    individualAmanhaCount: amanha.individualCount,
    vistoriasAmanhaCount: amanha.vistoriasCount,
    coletivaAmanhaCount: amanha.coletivaCount,
    aniversariosAmanhaNomes: amanha.aniversariosNomes,
    totalAmanha: amanha.total,
    temCompromissoAmanha: amanha.total > 0,
  };
}
