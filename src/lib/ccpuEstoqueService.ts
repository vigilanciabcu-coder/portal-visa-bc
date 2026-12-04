import { supabase, isSupabaseConfigured } from './supabase';
import {
  ALMOXARIFADO_SETORES_PADRAO,
  CcpuEstoqueCategoria,
  CcpuEstoqueItem,
  CcpuEstoqueMovimentacao,
  CcpuEstoqueUnidade,
  CcpuInsumoId,
  CcpuOcorrenciaItem
} from '../types';

const LS_ITENS_KEY = 'visa_ccpu_estoque_itens';
const LS_MOVS_KEY = 'visa_ccpu_estoque_movimentacoes';
const LS_SETORES_LISTA_KEY = 'visa_almoxarifado_setores';
const LS_ITENS_SETORES_KEY = 'visa_almoxarifado_itens_setores';

const CONFIG_ALMOX_SETORES_LISTA_ID = 'SISTEMA_ALMOXARIFADO_SETORES_LISTA';
const CONFIG_ALMOX_ITENS_SETORES_ID = 'SISTEMA_ALMOXARIFADO_ITENS_SETORES';

export function normalizeSetorAlmoxarifado(val: unknown): string {
  const cleaned = String(val || '').trim().toUpperCase();
  return cleaned || 'CCPU';
}

function getLocalCustomSetores(): string[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_SETORES_LISTA_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((s) => normalizeSetorAlmoxarifado(s)).filter(Boolean);
      }
    }
  } catch {}
  return [];
}

function saveLocalCustomSetores(list: string[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const unique = Array.from(new Set(list.map((s) => normalizeSetorAlmoxarifado(s))));
      localStorage.setItem(LS_SETORES_LISTA_KEY, JSON.stringify(unique));
      window.dispatchEvent(new Event('visa_ccpu_estoque_updated'));
    }
  } catch {}
}

function getLocalItensSetoresMap(): Record<string, string> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_ITENS_SETORES_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return {};
}

function saveLocalItensSetoresMap(map: Record<string, string>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_ITENS_SETORES_KEY, JSON.stringify(map));
    }
  } catch {}
}

async function fetchAlmoxMetadataFromSupabase<T>(id: string): Promise<T | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase
      .from('modelos_alvara_docs')
      .select('template_texto')
      .eq('id', id)
      .maybeSingle();
    if (error || !data?.template_texto) return null;
    return JSON.parse(data.template_texto) as T;
  } catch {
    return null;
  }
}

async function saveAlmoxMetadataToSupabase(id: string, nome: string, value: unknown): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    await supabase.from('modelos_alvara_docs').upsert(
      {
        id,
        nome,
        autor: 'MASTER',
        docs_url: 'https://visa.bc.sc.gov.br/almoxarifado-setores',
        template_texto: JSON.stringify(value),
        is_ativo: false,
        atualizado_em: new Date().toISOString()
      },
      { onConflict: 'id' }
    );
  } catch {
    // ignore metadata sync errors
  }
}

export function getAlmoxarifadoSetoresDisponiveis(itens?: CcpuEstoqueItem[]): string[] {
  const custom = getLocalCustomSetores();
  const fromItens = (itens || []).map((i) => normalizeSetorAlmoxarifado(i.setor));
  const combined = [...ALMOXARIFADO_SETORES_PADRAO, ...custom, ...fromItens];
  const unique: string[] = [];
  combined.forEach((s) => {
    const norm = normalizeSetorAlmoxarifado(s);
    if (norm && norm !== 'TODOS' && norm !== 'TODOS OS SETORES' && !unique.includes(norm)) {
      unique.push(norm);
    }
  });
  return unique;
}

export async function adicionarSetorAlmoxarifado(nomeSetor: string): Promise<string[]> {
  const norm = normalizeSetorAlmoxarifado(nomeSetor);
  if (!norm || norm === 'TODOS' || norm === 'TODOS OS SETORES') {
    return getAlmoxarifadoSetoresDisponiveis();
  }
  const atual = getLocalCustomSetores();
  if (!atual.includes(norm)) {
    const proximo = [...atual, norm];
    saveLocalCustomSetores(proximo);
    await saveAlmoxMetadataToSupabase(
      CONFIG_ALMOX_SETORES_LISTA_ID,
      'Lista de Setores do Almoxarifado VISA',
      proximo
    );
  }
  return getAlmoxarifadoSetoresDisponiveis();
}

export const DEFAULT_CCPU_ESTOQUE_ITENS: CcpuEstoqueItem[] = [
  {
    id: 'PARAFINADO',
    nome: 'Parafinado',
    categoria: 'ISCA_RATICIDA',
    setor: 'CCPU',
    unidade: 'unidade',
    quantidade_atual: 0,
    estoque_minimo: 50,
    observacoes: 'Bloco parafinado para raticida / áreas úmidas',
    atualizado_em: new Date().toISOString()
  },
  {
    id: 'COLANTE',
    nome: 'Colante',
    categoria: 'ISCA_RATICIDA',
    setor: 'CCPU',
    unidade: 'unidade',
    quantidade_atual: 0,
    estoque_minimo: 30,
    observacoes: 'Placa / armadilha colante',
    atualizado_em: new Date().toISOString()
  },
  {
    id: 'EXTRUSADO',
    nome: 'Extrusado',
    categoria: 'ISCA_RATICIDA',
    setor: 'CCPU',
    unidade: 'unidade',
    quantidade_atual: 0,
    estoque_minimo: 50,
    observacoes: 'Isca extrusada em unidade',
    atualizado_em: new Date().toISOString()
  },
  {
    id: 'ISCA_FRESCA',
    nome: 'Isca Fresca',
    categoria: 'ISCA_RATICIDA',
    setor: 'CCPU',
    unidade: 'unidade',
    quantidade_atual: 0,
    estoque_minimo: 40,
    observacoes: 'Isca fresca / sachê em unidade',
    atualizado_em: new Date().toISOString()
  },
  {
    id: 'GRANULADO',
    nome: 'Granulado',
    categoria: 'INSUMO_QUIMICO',
    setor: 'CCPU',
    unidade: 'unidade',
    quantidade_atual: 0,
    estoque_minimo: 40,
    observacoes: 'Insumo granulado em unidade',
    atualizado_em: new Date().toISOString()
  },
  {
    id: 'GEL',
    nome: 'Gel',
    categoria: 'INSUMO_QUIMICO',
    setor: 'CCPU',
    unidade: 'unidade',
    quantidade_atual: 0,
    estoque_minimo: 20,
    observacoes: 'Aplicador / seringa em gel em unidade',
    atualizado_em: new Date().toISOString()
  },
  {
    id: 'PO',
    nome: 'Pó',
    categoria: 'INSUMO_QUIMICO',
    setor: 'CCPU',
    unidade: 'unidade',
    quantidade_atual: 0,
    estoque_minimo: 20,
    observacoes: 'Insumo em pó seco em unidade',
    atualizado_em: new Date().toISOString()
  },
  {
    id: 'LARVICIDA',
    nome: 'Larvicida',
    categoria: 'LARVICIDA',
    setor: 'CCPU',
    unidade: 'litro',
    quantidade_atual: 0,
    estoque_minimo: 5,
    observacoes: 'Larvicida líquido / biológico em litros',
    atualizado_em: new Date().toISOString()
  }
];

const ITEM_ORDER: Record<string, number> = {
  PARAFINADO: 1,
  COLANTE: 2,
  EXTRUSADO: 3,
  ISCA_FRESCA: 4,
  GRANULADO: 5,
  GEL: 6,
  PO: 7,
  LARVICIDA: 8
};

export function formatarSiglaUnidade(unidade: CcpuEstoqueUnidade | string): string {
  switch (unidade) {
    case 'litro':
      return 'L';
    case 'par':
      return 'par';
    case 'caixa':
      return 'cx';
    case 'kg':
      return 'kg';
    case 'pacote':
      return 'pct';
    default:
      return 'un';
  }
}

export function normalizeUnidadeEstoque(val: unknown): CcpuEstoqueUnidade {
  if (val === 'litro' || val === 'par' || val === 'caixa' || val === 'kg' || val === 'pacote') {
    return val;
  }
  return 'unidade';
}

function arredondarSaldo(valor: number, _unidade?: CcpuEstoqueUnidade): number {
  const limpo = Math.max(0, Number(valor) || 0);
  return Math.round(limpo * 100) / 100;
}

function sortItens(itens: CcpuEstoqueItem[]): CcpuEstoqueItem[] {
  return [...itens].sort((a, b) => {
    const orderA = ITEM_ORDER[a.id] ?? (a.categoria === 'EPI' ? 50 : 30);
    const orderB = ITEM_ORDER[b.id] ?? (b.categoria === 'EPI' ? 50 : 30);
    if (orderA !== orderB) return orderA - orderB;
    return (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
  });
}

export function getLocalCcpuEstoqueItens(): CcpuEstoqueItem[] {
  const setoresMap = getLocalItensSetoresMap();
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_ITENS_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Garante que os 8 itens oficiais sempre existam e preserva todos os produtos/EPIs personalizados
        const map = new Map<string, CcpuEstoqueItem>();
        DEFAULT_CCPU_ESTOQUE_ITENS.forEach((d) => map.set(d.id, { ...d }));
        parsed.forEach((item: any) => {
          if (!item?.id) return;
          if (map.has(item.id)) {
            const base = map.get(item.id)!;
            const unid = normalizeUnidadeEstoque(item.unidade_medida || item.unidade || base.unidade);
            map.set(item.id, {
              ...base,
              ...item,
              setor: normalizeSetorAlmoxarifado(item.setor || setoresMap[item.id] || base.setor || 'CCPU'),
              unidade: unid === 'litro' ? 'litro' : 'unidade',
              unidade_medida: unid,
              quantidade_atual: Number(item.quantidade_atual) || 0,
              estoque_minimo: Number(item.estoque_minimo) || base.estoque_minimo
            });
          } else {
            const unid = normalizeUnidadeEstoque(item.unidade_medida || item.unidade);
            map.set(item.id, {
              id: String(item.id),
              nome: String(item.nome || item.id),
              categoria: (item.categoria || 'OUTROS') as CcpuEstoqueCategoria,
              setor: normalizeSetorAlmoxarifado(item.setor || setoresMap[item.id] || 'CCPU'),
              unidade: unid === 'litro' ? 'litro' : 'unidade',
              unidade_medida: unid,
              quantidade_atual: Number(item.quantidade_atual) || 0,
              estoque_minimo: Number(item.estoque_minimo) || 0,
              lote_atual: item.lote_atual || '',
              validade_lote: item.validade_lote || '',
              codigo_ca: item.codigo_ca || '',
              is_custom: true,
              observacoes: item.observacoes || '',
              atualizado_em: item.atualizado_em || new Date().toISOString(),
              atualizado_por: item.atualizado_por || ''
            });
          }
        });
        return sortItens(Array.from(map.values()));
      }
    }
  } catch (e) {
    console.warn('Erro ao ler estoque CCPU local:', e);
  }
  return sortItens(DEFAULT_CCPU_ESTOQUE_ITENS.map((d) => ({ ...d })));
}

export function saveLocalCcpuEstoqueItens(itens: CcpuEstoqueItem[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const normalized = sortItens(
        itens.map((it) => ({
          ...it,
          setor: normalizeSetorAlmoxarifado(it.setor)
        }))
      );
      const setoresMap = getLocalItensSetoresMap();
      normalized.forEach((it) => {
        setoresMap[it.id] = normalizeSetorAlmoxarifado(it.setor);
      });
      saveLocalItensSetoresMap(setoresMap);
      localStorage.setItem(LS_ITENS_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new Event('visa_ccpu_estoque_updated'));
    }
  } catch (e) {
    console.warn('Erro ao salvar estoque CCPU local:', e);
  }
}

export function getLocalCcpuEstoqueMovs(): CcpuEstoqueMovimentacao[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_MOVS_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('Erro ao ler movimentações CCPU local:', e);
  }
  return [];
}

export function saveLocalCcpuEstoqueMovs(movs: CcpuEstoqueMovimentacao[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_MOVS_KEY, JSON.stringify(movs.slice(0, 500)));
    }
  } catch (e) {
    console.warn('Erro ao salvar movimentações CCPU local:', e);
  }
}

export interface FetchCcpuEstoqueResult {
  itens: CcpuEstoqueItem[];
  movimentacoes: CcpuEstoqueMovimentacao[];
  syncedSupabase: boolean;
  missingTables: boolean;
  errorMessage?: string;
}

export async function fetchCcpuEstoque(): Promise<FetchCcpuEstoqueResult> {
  const localItens = getLocalCcpuEstoqueItens();
  const localMovs = getLocalCcpuEstoqueMovs();

  if (!isSupabaseConfigured || !supabase) {
    return {
      itens: localItens,
      movimentacoes: localMovs,
      syncedSupabase: false,
      missingTables: false,
      errorMessage: 'Supabase não configurado no ambiente.'
    };
  }

  try {
    const [itensRes, movsRes, remoteSetoresLista, remoteItensSetores] = await Promise.all([
      supabase.from('ccpu_estoque_itens').select('*'),
      supabase
        .from('ccpu_estoque_movimentacoes')
        .select('*')
        .order('data_hora', { ascending: false })
        .limit(200),
      fetchAlmoxMetadataFromSupabase<string[]>(CONFIG_ALMOX_SETORES_LISTA_ID),
      fetchAlmoxMetadataFromSupabase<Record<string, string>>(CONFIG_ALMOX_ITENS_SETORES_ID)
    ]);

    if (Array.isArray(remoteSetoresLista) && remoteSetoresLista.length > 0) {
      saveLocalCustomSetores([...getLocalCustomSetores(), ...remoteSetoresLista]);
    }
    const mergedItensSetores: Record<string, string> = {
      ...getLocalItensSetoresMap(),
      ...(remoteItensSetores || {})
    };
    saveLocalItensSetoresMap(mergedItensSetores);

    if (itensRes.error) {
      const msg = itensRes.error.message || '';
      const isMissing =
        msg.includes('does not exist') ||
        msg.includes('Could not find the table') ||
        itensRes.error.code === '42P01' ||
        itensRes.error.code === 'PGRST205';

      return {
        itens: localItens,
        movimentacoes: localMovs,
        syncedSupabase: false,
        missingTables: isMissing,
        errorMessage: msg
      };
    }

    let remoteItens = (itensRes.data || []) as any[];

    // Se a tabela existe mas ainda não recebeu os 8 itens iniciais, semeia automaticamente
    if (remoteItens.length < DEFAULT_CCPU_ESTOQUE_ITENS.length) {
      const existingIds = new Set(remoteItens.map((r) => r.id));
      const missingDefaults = DEFAULT_CCPU_ESTOQUE_ITENS.filter((d) => !existingIds.has(d.id));
      if (missingDefaults.length > 0) {
        const seedRows = missingDefaults.map(({ setor: _s, ...rest }) => rest);
        const { error: seedErr } = await supabase
          .from('ccpu_estoque_itens')
          .upsert(seedRows, { onConflict: 'id' });
        if (!seedErr) {
          const retry = await supabase.from('ccpu_estoque_itens').select('*');
          if (!retry.error && retry.data) {
            remoteItens = retry.data;
          }
        }
      }
    }

    const defaultIds = new Set(DEFAULT_CCPU_ESTOQUE_ITENS.map((d) => d.id));
    const mergedMap = new Map<string, CcpuEstoqueItem>();
    localItens.forEach((loc) => mergedMap.set(loc.id, loc));
    remoteItens.forEach((r) => {
      const idStr = String(r.id);
      const localPrev = mergedMap.get(idStr);
      const unid = normalizeUnidadeEstoque(localPrev?.unidade_medida || r.unidade || localPrev?.unidade);
      const setorItem = normalizeSetorAlmoxarifado(
        r.setor || mergedItensSetores[idStr] || localPrev?.setor || 'CCPU'
      );
      mergedMap.set(idStr, {
        id: idStr,
        nome: r.nome || localPrev?.nome || idStr,
        categoria: (r.categoria || localPrev?.categoria || 'ISCA_RATICIDA') as CcpuEstoqueCategoria,
        setor: setorItem,
        unidade: unid === 'litro' ? 'litro' : 'unidade',
        unidade_medida: unid,
        quantidade_atual: Number(r.quantidade_atual) || 0,
        estoque_minimo: Number(r.estoque_minimo) || 0,
        lote_atual: r.lote_atual || localPrev?.lote_atual || '',
        validade_lote: r.validade_lote || localPrev?.validade_lote || '',
        codigo_ca: r.codigo_ca || localPrev?.codigo_ca || '',
        is_custom: !defaultIds.has(idStr),
        observacoes: r.observacoes || localPrev?.observacoes || '',
        atualizado_em: r.atualizado_em || new Date().toISOString(),
        atualizado_por: r.atualizado_por || ''
      });
    });

    const mappedItens: CcpuEstoqueItem[] = sortItens(Array.from(mergedMap.values()));
    const itemSetorLookup = new Map<string, string>();
    mappedItens.forEach((it) => itemSetorLookup.set(it.id, normalizeSetorAlmoxarifado(it.setor)));

    const mappedMovs: CcpuEstoqueMovimentacao[] = Array.isArray(movsRes.data)
      ? movsRes.data.map((m: any) => {
          const movUnid = normalizeUnidadeEstoque(m.unidade_medida || m.unidade);
          return {
            id: m.id,
            item_id: m.item_id as CcpuInsumoId,
            item_nome: m.item_nome,
            setor: normalizeSetorAlmoxarifado(m.setor || itemSetorLookup.get(String(m.item_id)) || 'CCPU'),
            tipo: m.tipo,
            quantidade: Number(m.quantidade) || 0,
            saldo_anterior: Number(m.saldo_anterior) || 0,
            saldo_posterior: Number(m.saldo_posterior) || 0,
            unidade: movUnid === 'litro' ? 'litro' : 'unidade',
            unidade_medida: movUnid,
            motivo: m.motivo,
            protocolo_ocorrencia: m.protocolo_ocorrencia || undefined,
            ocorrencia_id: m.ocorrencia_id || undefined,
            lote: m.lote || undefined,
            responsavel: m.responsavel || 'Servidor CCPU',
            data_hora: m.data_hora
          };
        })
      : localMovs;

    if (mappedItens.length > 0) {
      saveLocalCcpuEstoqueItens(mappedItens);
    }
    if (!movsRes.error && Array.isArray(movsRes.data)) {
      saveLocalCcpuEstoqueMovs(mappedMovs);
    }

    return {
      itens: mappedItens.length > 0 ? mappedItens : localItens,
      movimentacoes: mappedMovs,
      syncedSupabase: true,
      missingTables: false
    };
  } catch (err: any) {
    console.warn('Erro ao buscar estoque CCPU no Supabase:', err);
    return {
      itens: localItens,
      movimentacoes: localMovs,
      syncedSupabase: false,
      missingTables: false,
      errorMessage: err?.message || 'Erro de conexão com Supabase'
    };
  }
}

export interface RegistrarMovimentacaoParams {
  itemId: CcpuInsumoId;
  tipo: 'ENTRADA' | 'SAIDA' | 'AJUSTE';
  quantidade: number; // Na ENTRADA soma; na SAIDA subtrai; no AJUSTE define o novo saldo absoluto
  motivo: string;
  responsavel: string;
  lote?: string;
  validadeLote?: string;
  protocoloOcorrencia?: string;
  ocorrenciaId?: string;
}

export async function registrarMovimentacaoEstoque(
  params: RegistrarMovimentacaoParams
): Promise<{
  ok: boolean;
  syncedSupabase: boolean;
  itens: CcpuEstoqueItem[];
  movimentacoes: CcpuEstoqueMovimentacao[];
  erro?: string;
}> {
  const itensAtuais = getLocalCcpuEstoqueItens();
  const movsAtuais = getLocalCcpuEstoqueMovs();

  const itemIndex = itensAtuais.findIndex((i) => i.id === params.itemId);
  if (itemIndex === -1) {
    return {
      ok: false,
      syncedSupabase: false,
      itens: itensAtuais,
      movimentacoes: movsAtuais,
      erro: 'Item de estoque não encontrado.'
    };
  }

  // Se Supabase estiver disponível, tenta buscar saldo mais recente desse item para evitar divergência entre dispositivos
  let itemAlvo = { ...itensAtuais[itemIndex] };
  if (isSupabaseConfigured && supabase) {
    try {
      const { data: remoteRow, error: remoteErr } = await supabase
        .from('ccpu_estoque_itens')
        .select('*')
        .eq('id', params.itemId)
        .maybeSingle();

      if (!remoteErr && remoteRow) {
        itemAlvo = {
          ...itemAlvo,
          quantidade_atual: Number(remoteRow.quantidade_atual) || 0,
          estoque_minimo: Number(remoteRow.estoque_minimo) || itemAlvo.estoque_minimo,
          lote_atual: remoteRow.lote_atual || itemAlvo.lote_atual,
          validade_lote: remoteRow.validade_lote || itemAlvo.validade_lote
        };
      }
    } catch {
      // usa saldo local
    }
  }

  const saldoAnterior = Number(itemAlvo.quantidade_atual) || 0;
  const qtdInformada = Math.max(0, Number(params.quantidade) || 0);
  let saldoPosterior = saldoAnterior;
  let qtdMovimentada = qtdInformada;

  if (params.tipo === 'ENTRADA') {
    saldoPosterior = arredondarSaldo(saldoAnterior + qtdInformada, itemAlvo.unidade);
  } else if (params.tipo === 'SAIDA') {
    saldoPosterior = arredondarSaldo(Math.max(0, saldoAnterior - qtdInformada), itemAlvo.unidade);
  } else {
    // AJUSTE: quantidade representa o novo saldo físico conferido
    saldoPosterior = arredondarSaldo(qtdInformada, itemAlvo.unidade);
    qtdMovimentada = arredondarSaldo(Math.abs(saldoPosterior - saldoAnterior), itemAlvo.unidade);
  }

  const agoraIso = new Date().toISOString();
  const setorItem = normalizeSetorAlmoxarifado(itemAlvo.setor);
  const itemAtualizado: CcpuEstoqueItem = {
    ...itemAlvo,
    setor: setorItem,
    quantidade_atual: saldoPosterior,
    lote_atual: params.lote !== undefined && params.lote.trim() ? params.lote.trim() : itemAlvo.lote_atual,
    validade_lote:
      params.validadeLote !== undefined && params.validadeLote.trim()
        ? params.validadeLote.trim()
        : itemAlvo.validade_lote,
    atualizado_em: agoraIso,
    atualizado_por: params.responsavel
  };

  const novaMov: CcpuEstoqueMovimentacao = {
    id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    item_id: itemAlvo.id,
    item_nome: itemAlvo.nome,
    setor: setorItem,
    tipo: params.tipo,
    quantidade: qtdMovimentada,
    saldo_anterior: saldoAnterior,
    saldo_posterior: saldoPosterior,
    unidade: itemAlvo.unidade,
    unidade_medida: itemAlvo.unidade_medida || itemAlvo.unidade,
    motivo: params.motivo.trim() || (params.tipo === 'ENTRADA' ? 'Reposição de estoque' : 'Baixa de estoque'),
    protocolo_ocorrencia: params.protocoloOcorrencia,
    ocorrencia_id: params.ocorrenciaId,
    lote: params.lote?.trim() || itemAtualizado.lote_atual || undefined,
    responsavel: params.responsavel || 'Servidor CCPU',
    data_hora: agoraIso
  };

  const novosItens = itensAtuais.map((it, idx) => (idx === itemIndex ? itemAtualizado : it));
  const novasMovs = [novaMov, ...movsAtuais];

  saveLocalCcpuEstoqueItens(novosItens);
  saveLocalCcpuEstoqueMovs(novasMovs);

  let syncedSupabase = false;
  if (isSupabaseConfigured && supabase) {
    try {
      const baseUpsert = {
        id: itemAtualizado.id,
        nome: itemAtualizado.nome,
        categoria: itemAtualizado.categoria,
        unidade: itemAtualizado.unidade,
        quantidade_atual: itemAtualizado.quantidade_atual,
        estoque_minimo: itemAtualizado.estoque_minimo,
        lote_atual: itemAtualizado.lote_atual || null,
        validade_lote: itemAtualizado.validade_lote || null,
        observacoes: itemAtualizado.observacoes || null,
        atualizado_em: itemAtualizado.atualizado_em,
        atualizado_por: itemAtualizado.atualizado_por || null
      };

      let { error: upsertErr } = await supabase
        .from('ccpu_estoque_itens')
        .upsert({ ...baseUpsert, setor: setorItem, codigo_ca: itemAtualizado.codigo_ca || null }, { onConflict: 'id' });

      if (upsertErr) {
        const retryItem = await supabase.from('ccpu_estoque_itens').upsert(baseUpsert, { onConflict: 'id' });
        upsertErr = retryItem.error;
        await saveAlmoxMetadataToSupabase(
          CONFIG_ALMOX_ITENS_SETORES_ID,
          'Mapa de Setores por Item do Almoxarifado VISA',
          getLocalItensSetoresMap()
        );
      }

      if (!upsertErr) {
        const baseMovInsert = {
          id: novaMov.id,
          item_id: novaMov.item_id,
          item_nome: novaMov.item_nome,
          tipo: novaMov.tipo,
          quantidade: novaMov.quantidade,
          saldo_anterior: novaMov.saldo_anterior,
          saldo_posterior: novaMov.saldo_posterior,
          unidade: novaMov.unidade,
          motivo: novaMov.motivo,
          protocolo_ocorrencia: novaMov.protocolo_ocorrencia || null,
          ocorrencia_id: novaMov.ocorrencia_id || null,
          lote: novaMov.lote || null,
          responsavel: novaMov.responsavel,
          data_hora: novaMov.data_hora
        };
        let { error: movErr } = await supabase
          .from('ccpu_estoque_movimentacoes')
          .insert({ ...baseMovInsert, setor: setorItem });

        if (movErr) {
          const retryMov = await supabase.from('ccpu_estoque_movimentacoes').insert(baseMovInsert);
          movErr = retryMov.error;
        }

        if (!movErr) {
          syncedSupabase = true;
        }
      }
    } catch (e) {
      console.warn('Falha ao persistir movimentação CCPU no Supabase:', e);
    }
  }

  return {
    ok: true,
    syncedSupabase,
    itens: novosItens,
    movimentacoes: novasMovs
  };
}

export async function atualizarParametrosItemEstoque(params: {
  itemId: CcpuInsumoId;
  estoque_minimo: number;
  setor?: string;
  lote_atual?: string;
  validade_lote?: string;
  codigo_ca?: string;
  observacoes?: string;
  responsavel: string;
}): Promise<{ ok: boolean; syncedSupabase: boolean; itens: CcpuEstoqueItem[] }> {
  const itensAtuais = getLocalCcpuEstoqueItens();
  const idx = itensAtuais.findIndex((i) => i.id === params.itemId);
  if (idx === -1) {
    return { ok: false, syncedSupabase: false, itens: itensAtuais };
  }

  const agoraIso = new Date().toISOString();
  const setorFinal =
    params.setor !== undefined
      ? normalizeSetorAlmoxarifado(params.setor)
      : normalizeSetorAlmoxarifado(itensAtuais[idx].setor);

  const atualizado: CcpuEstoqueItem = {
    ...itensAtuais[idx],
    setor: setorFinal,
    estoque_minimo: Math.max(0, Number(params.estoque_minimo) || 0),
    lote_atual: params.lote_atual !== undefined ? params.lote_atual.trim() : itensAtuais[idx].lote_atual,
    validade_lote: params.validade_lote !== undefined ? params.validade_lote.trim() : itensAtuais[idx].validade_lote,
    codigo_ca: params.codigo_ca !== undefined ? params.codigo_ca.trim() : itensAtuais[idx].codigo_ca,
    observacoes: params.observacoes !== undefined ? params.observacoes.trim() : itensAtuais[idx].observacoes,
    atualizado_em: agoraIso,
    atualizado_por: params.responsavel
  };

  const novosItens = itensAtuais.map((it, i) => (i === idx ? atualizado : it));
  saveLocalCcpuEstoqueItens(novosItens);

  let syncedSupabase = false;
  if (isSupabaseConfigured && supabase) {
    try {
      const baseUpsert = {
        id: atualizado.id,
        nome: atualizado.nome,
        categoria: atualizado.categoria,
        unidade: atualizado.unidade,
        quantidade_atual: atualizado.quantidade_atual,
        estoque_minimo: atualizado.estoque_minimo,
        lote_atual: atualizado.lote_atual || null,
        validade_lote: atualizado.validade_lote || null,
        observacoes: atualizado.observacoes || null,
        atualizado_em: atualizado.atualizado_em,
        atualizado_por: atualizado.atualizado_por || null
      };
      let { error } = await supabase
        .from('ccpu_estoque_itens')
        .upsert({ ...baseUpsert, setor: setorFinal, codigo_ca: atualizado.codigo_ca || null }, { onConflict: 'id' });
      if (error) {
        const retry = await supabase.from('ccpu_estoque_itens').upsert(baseUpsert, { onConflict: 'id' });
        error = retry.error;
      }
      await saveAlmoxMetadataToSupabase(
        CONFIG_ALMOX_ITENS_SETORES_ID,
        'Mapa de Setores por Item do Almoxarifado VISA',
        getLocalItensSetoresMap()
      );
      if (!error) syncedSupabase = true;
    } catch (e) {
      console.warn('Erro ao atualizar parâmetros no Supabase:', e);
    }
  }

  return { ok: true, syncedSupabase, itens: novosItens };
}

export async function baixarEstoquePorOcorrencia(
  ocorrencia: CcpuOcorrenciaItem,
  responsavel?: string
): Promise<{ totalBaixados: number; syncedSupabase: boolean }> {
  const insumos = ocorrencia.insumosUtilizados || [];
  if (insumos.length === 0) {
    return { totalBaixados: 0, syncedSupabase: true };
  }

  let allSynced = true;
  let count = 0;

  for (const insumo of insumos) {
    if (!insumo || insumo.quantidade <= 0) continue;
    const res = await registrarMovimentacaoEstoque({
      itemId: insumo.id,
      tipo: 'SAIDA',
      quantidade: insumo.quantidade,
      motivo: `Uso em campo (${ocorrencia.bairro} · ${ocorrencia.endereco})`,
      protocoloOcorrencia: ocorrencia.protocolo,
      ocorrenciaId: ocorrencia.id,
      responsavel: responsavel || ocorrencia.servidorResponsavel || 'Agente CCPU'
    });
    if (res.ok) count++;
    if (!res.syncedSupabase) allSynced = false;
  }

  return { totalBaixados: count, syncedSupabase: allSynced };
}

export async function adicionarNovoProdutoEstoque(params: {
  nome: string;
  categoria: CcpuEstoqueCategoria;
  setor?: string;
  unidade: CcpuEstoqueUnidade;
  quantidade_inicial?: number;
  estoque_minimo: number;
  lote_atual?: string;
  validade_lote?: string;
  codigo_ca?: string;
  observacoes?: string;
  responsavel: string;
}): Promise<{
  ok: boolean;
  item?: CcpuEstoqueItem;
  itens: CcpuEstoqueItem[];
  movimentacoes: CcpuEstoqueMovimentacao[];
  syncedSupabase: boolean;
}> {
  const itensAtuais = getLocalCcpuEstoqueItens();
  const movsAtuais = getLocalCcpuEstoqueMovs();
  const setorFinal = normalizeSetorAlmoxarifado(params.setor || 'CCPU');
  await adicionarSetorAlmoxarifado(setorFinal);

  const prefix = params.categoria === 'EPI' ? 'EPI' : 'PROD';
  const slug = params.nome
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  const newId = `${prefix}_${slug || 'ITEM'}_${Date.now().toString(36).toUpperCase()}`;
  const agoraIso = new Date().toISOString();
  const qtdInicial = arredondarSaldo(Math.max(0, Number(params.quantidade_inicial) || 0), params.unidade);

  const novoItem: CcpuEstoqueItem = {
    id: newId,
    nome: params.nome.trim(),
    categoria: params.categoria,
    setor: setorFinal,
    unidade: params.unidade === 'litro' ? 'litro' : 'unidade',
    unidade_medida: params.unidade,
    quantidade_atual: qtdInicial,
    estoque_minimo: Math.max(0, Number(params.estoque_minimo) || 0),
    lote_atual: params.lote_atual?.trim() || '',
    validade_lote: params.validade_lote?.trim() || '',
    codigo_ca: params.codigo_ca?.trim() || '',
    is_custom: true,
    observacoes: params.observacoes?.trim() || '',
    atualizado_em: agoraIso,
    atualizado_por: params.responsavel || 'Almoxarifado'
  };

  const novosItens = sortItens([...itensAtuais, novoItem]);
  let novasMovs = movsAtuais;

  if (qtdInicial > 0) {
    const movInicial: CcpuEstoqueMovimentacao = {
      id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      item_id: novoItem.id,
      item_nome: novoItem.nome,
      setor: setorFinal,
      tipo: 'ENTRADA',
      quantidade: qtdInicial,
      saldo_anterior: 0,
      saldo_posterior: qtdInicial,
      unidade: novoItem.unidade,
      unidade_medida: novoItem.unidade_medida,
      motivo: `Cadastro inicial no Almoxarifado (${setorFinal} · ${novoItem.categoria === 'EPI' ? 'EPI' : 'Produto'})`,
      lote: novoItem.lote_atual || undefined,
      responsavel: params.responsavel || 'Almoxarifado',
      data_hora: agoraIso
    };
    novasMovs = [movInicial, ...movsAtuais];
    saveLocalCcpuEstoqueMovs(novasMovs);
  }

  saveLocalCcpuEstoqueItens(novosItens);

  let syncedSupabase = false;
  if (isSupabaseConfigured && supabase) {
    try {
      const baseUpsert = {
        id: novoItem.id,
        nome: novoItem.nome,
        categoria: novoItem.categoria,
        unidade: novoItem.unidade_medida || novoItem.unidade,
        quantidade_atual: novoItem.quantidade_atual,
        estoque_minimo: novoItem.estoque_minimo,
        lote_atual: novoItem.lote_atual || null,
        validade_lote: novoItem.validade_lote || null,
        observacoes: [novoItem.codigo_ca ? `CA/SKU: ${novoItem.codigo_ca}` : '', novoItem.observacoes || '']
          .filter(Boolean)
          .join(' · ') || null,
        atualizado_em: novoItem.atualizado_em,
        atualizado_por: novoItem.atualizado_por || null
      };

      let { error } = await supabase
        .from('ccpu_estoque_itens')
        .upsert({ ...baseUpsert, setor: setorFinal, codigo_ca: novoItem.codigo_ca || null }, { onConflict: 'id' });

      if (error) {
        const retry = await supabase.from('ccpu_estoque_itens').upsert(baseUpsert, { onConflict: 'id' });
        error = retry.error;
      }

      await saveAlmoxMetadataToSupabase(
        CONFIG_ALMOX_ITENS_SETORES_ID,
        'Mapa de Setores por Item do Almoxarifado VISA',
        getLocalItensSetoresMap()
      );

      if (!error) {
        syncedSupabase = true;
        if (qtdInicial > 0 && novasMovs[0]) {
          const baseMov = {
            id: novasMovs[0].id,
            item_id: novasMovs[0].item_id,
            item_nome: novasMovs[0].item_nome,
            tipo: novasMovs[0].tipo,
            quantidade: novasMovs[0].quantidade,
            saldo_anterior: novasMovs[0].saldo_anterior,
            saldo_posterior: novasMovs[0].saldo_posterior,
            unidade: novasMovs[0].unidade,
            motivo: novasMovs[0].motivo,
            lote: novasMovs[0].lote || null,
            responsavel: novasMovs[0].responsavel,
            data_hora: novasMovs[0].data_hora
          };
          const { error: movErr } = await supabase
            .from('ccpu_estoque_movimentacoes')
            .insert({ ...baseMov, setor: setorFinal });
          if (movErr) {
            await supabase.from('ccpu_estoque_movimentacoes').insert(baseMov);
          }
        }
      }
    } catch (e) {
      console.warn('Falha ao persistir novo produto no Supabase:', e);
    }
  }

  return {
    ok: true,
    item: novoItem,
    itens: novosItens,
    movimentacoes: novasMovs,
    syncedSupabase
  };
}

export async function removerProdutoCustomEstoque(
  itemId: string
): Promise<{ ok: boolean; itens: CcpuEstoqueItem[] }> {
  const defaultIds = new Set<string>(DEFAULT_CCPU_ESTOQUE_ITENS.map((d) => d.id));
  const itensAtuais = getLocalCcpuEstoqueItens();
  if (defaultIds.has(itemId)) {
    return { ok: false, itens: itensAtuais };
  }
  const novos = itensAtuais.filter((i) => i.id !== itemId);
  saveLocalCcpuEstoqueItens(novos);
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('ccpu_estoque_itens').delete().eq('id', itemId);
    } catch {
      // ignore remote deletion failures
    }
  }
  return { ok: true, itens: novos };
}

export async function baixarProdutosDemanda(
  itensConsumidos: Array<{ itemId: string; quantidade: number }>,
  contexto: {
    motivo: string;
    protocolo?: string;
    ocorrenciaId?: string;
    responsavel: string;
  }
): Promise<{
  totalBaixados: number;
  resumoTexto: string;
  itens: CcpuEstoqueItem[];
  movimentacoes: CcpuEstoqueMovimentacao[];
  syncedSupabase: boolean;
}> {
  const validos = itensConsumidos.filter((i) => i.itemId && Number(i.quantidade) > 0);
  if (validos.length === 0) {
    return {
      totalBaixados: 0,
      resumoTexto: '',
      itens: getLocalCcpuEstoqueItens(),
      movimentacoes: getLocalCcpuEstoqueMovs(),
      syncedSupabase: true
    };
  }

  let count = 0;
  let allSynced = true;
  let latestItens = getLocalCcpuEstoqueItens();
  let latestMovs = getLocalCcpuEstoqueMovs();
  const partesResumo: string[] = [];

  for (const cons of validos) {
    const alvo = latestItens.find((it) => it.id === cons.itemId);
    const res = await registrarMovimentacaoEstoque({
      itemId: cons.itemId,
      tipo: 'SAIDA',
      quantidade: Number(cons.quantidade),
      motivo: contexto.motivo,
      protocoloOcorrencia: contexto.protocolo,
      ocorrenciaId: contexto.ocorrenciaId,
      responsavel: contexto.responsavel
    });
    if (res.ok) {
      count++;
      latestItens = res.itens;
      latestMovs = res.movimentacoes;
      if (alvo) {
        partesResumo.push(`${alvo.nome}: ${cons.quantidade} ${formatarSiglaUnidade(alvo.unidade_medida || alvo.unidade)}`);
      }
    }
    if (!res.syncedSupabase) allSynced = false;
  }

  return {
    totalBaixados: count,
    resumoTexto: partesResumo.join('; '),
    itens: latestItens,
    movimentacoes: latestMovs,
    syncedSupabase: allSynced
  };
}

export interface CcpuEstoqueItemAlert {
  diffDiasValidade: number | null;
  isVencido: boolean;
  isVencendoEmBreve: boolean;
  isZerado: boolean;
  isAbaixoMinimo: boolean;
  hasQtyAlert: boolean;
  hasExpiryAlert: boolean;
  hasAnyAlert: boolean;
  severity: 'critical' | 'warning' | 'ok';
}

function parseValidadeDate(value?: string): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const d = new Date(trimmed.slice(0, 10) + 'T12:00:00');
    return isNaN(d.getTime()) ? null : d;
  }
  const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (brMatch) {
    const d = new Date(`${brMatch[3]}-${brMatch[2]}-${brMatch[1]}T12:00:00`);
    return isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(trimmed);
  return isNaN(parsed.getTime()) ? null : parsed;
}

export function getCcpuEstoqueItemAlerts(item: CcpuEstoqueItem, alertWindowDays = 30): CcpuEstoqueItemAlert {
  const validadeDate = parseValidadeDate(item.validade_lote);
  let diffDiasValidade: number | null = null;
  if (validadeDate) {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    diffDiasValidade = Math.round((validadeDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  }

  const isVencido = diffDiasValidade !== null && diffDiasValidade < 0;
  const isVencendoEmBreve = diffDiasValidade !== null && diffDiasValidade >= 0 && diffDiasValidade <= alertWindowDays;
  const isZerado = (Number(item.quantidade_atual) || 0) <= 0;
  const isAbaixoMinimo =
    !isZerado && (Number(item.quantidade_atual) || 0) <= (Number(item.estoque_minimo) || 0);

  const hasQtyAlert = isZerado || isAbaixoMinimo;
  const hasExpiryAlert = isVencido || isVencendoEmBreve;
  const hasAnyAlert = hasQtyAlert || hasExpiryAlert;

  const severity: 'critical' | 'warning' | 'ok' =
    isVencido || isZerado ? 'critical' : hasAnyAlert ? 'warning' : 'ok';

  return {
    diffDiasValidade,
    isVencido,
    isVencendoEmBreve,
    isZerado,
    isAbaixoMinimo,
    hasQtyAlert,
    hasExpiryAlert,
    hasAnyAlert,
    severity
  };
}

export interface CcpuEstoqueAlertsSummary {
  vencidos: CcpuEstoqueItem[];
  vencendoEmBreve: CcpuEstoqueItem[];
  zerados: CcpuEstoqueItem[];
  abaixoMinimo: CcpuEstoqueItem[];
  itensComAlerta: CcpuEstoqueItem[];
  totalAlertasUnicos: number;
  criticosCount: number;
}

export function getCcpuEstoqueAlertsSummary(
  itens: CcpuEstoqueItem[],
  alertWindowDays = 30
): CcpuEstoqueAlertsSummary {
  const vencidos: CcpuEstoqueItem[] = [];
  const vencendoEmBreve: CcpuEstoqueItem[] = [];
  const zerados: CcpuEstoqueItem[] = [];
  const abaixoMinimo: CcpuEstoqueItem[] = [];
  const itensComAlerta: CcpuEstoqueItem[] = [];
  let criticosCount = 0;

  itens.forEach((item) => {
    const st = getCcpuEstoqueItemAlerts(item, alertWindowDays);
    if (st.isVencido) vencidos.push(item);
    if (st.isVencendoEmBreve) vencendoEmBreve.push(item);
    if (st.isZerado) zerados.push(item);
    if (st.isAbaixoMinimo) abaixoMinimo.push(item);
    if (st.hasAnyAlert) {
      itensComAlerta.push(item);
      if (st.severity === 'critical') criticosCount++;
    }
  });

  return {
    vencidos,
    vencendoEmBreve,
    zerados,
    abaixoMinimo,
    itensComAlerta,
    totalAlertasUnicos: itensComAlerta.length,
    criticosCount
  };
}

