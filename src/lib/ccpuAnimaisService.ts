import {
  CcpuAnimalCondicao,
  CcpuAnimalDestinacao,
  CcpuAnimalRecolhidoItem,
  CcpuAnimalStatus,
  CcpuOcorrenciaItem,
} from '../types';
import { isSupabaseConfigured, supabase } from './supabase';

const LS_ANIMAIS_KEY = 'visa_ccpu_animais_recolhidos';

export const DESTINACOES_ANIMAIS_CCPU: Array<{
  id: CcpuAnimalDestinacao;
  label: string;
  statusResultante: CcpuAnimalStatus;
}> = [
  { id: 'EM_OBSERVACAO', label: 'Em Observação / Guarda CCPU', statusResultante: 'RECOLHIDO_EM_GUARDA' },
  { id: 'LACEN_EXAME', label: 'LACEN / Laboratório (Zoonoses)', statusResultante: 'ENCAMINHADO' },
  { id: 'CANIL_ABRIGO', label: 'Canil / Abrigo Municipal', statusResultante: 'ENCAMINHADO' },
  { id: 'CETAS_AMBIENTAL', label: 'CETAS / Polícia Ambiental', statusResultante: 'ENCAMINHADO' },
  { id: 'DEVOLVIDO_TUTOR', label: 'Devolvido ao Tutor / Responsável', statusResultante: 'DEVOLVIDO' },
  { id: 'SOLTURA_SEGURA', label: 'Soltura em Área Segura', statusResultante: 'ENCAMINHADO' },
  { id: 'DESCARTE_SANITARIO', label: 'Descarte / Incineração Sanitária', statusResultante: 'OBITO_DESCARTADO' },
];

export function getDestinacaoLabel(destinacao: CcpuAnimalDestinacao): string {
  return DESTINACOES_ANIMAIS_CCPU.find((d) => d.id === destinacao)?.label || destinacao;
}

export function getStatusResultantePorDestinacao(destinacao: CcpuAnimalDestinacao): CcpuAnimalStatus {
  return DESTINACOES_ANIMAIS_CCPU.find((d) => d.id === destinacao)?.statusResultante || 'RECOLHIDO_EM_GUARDA';
}

export function loadLocalAnimaisRecolhidos(): CcpuAnimalRecolhidoItem[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_ANIMAIS_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('Erro ao ler animais recolhidos locais:', e);
  }
  return [];
}

export function saveLocalAnimaisRecolhidos(itens: CcpuAnimalRecolhidoItem[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_ANIMAIS_KEY, JSON.stringify(itens));
      window.dispatchEvent(new Event('visa_ccpu_animais_updated'));
    }
  } catch (e) {
    console.warn('Erro ao salvar animais recolhidos locais:', e);
  }
}

export function gerarProtocoloAnimalRecolhido(): string {
  const ano = new Date().getFullYear();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `ANI-${ano}-${suffix}`;
}

export function criarRegistroAnimalDeOcorrencia(
  ocorrencia: CcpuOcorrenciaItem,
  destinacao: CcpuAnimalDestinacao = 'EM_OBSERVACAO',
  localDestino = '',
  identificacao = ''
): CcpuAnimalRecolhidoItem {
  const condicao: CcpuAnimalCondicao =
    ocorrencia.statusEspecime === 'MORTO' ? 'MORTO' : 'VIVO';
  const status =
    condicao === 'MORTO' && destinacao === 'DESCARTE_SANITARIO'
      ? 'OBITO_DESCARTADO'
      : getStatusResultantePorDestinacao(destinacao);

  return {
    id: `ani-oc-${ocorrencia.id}`,
    protocolo: gerarProtocoloAnimalRecolhido(),
    ocorrencia_id: ocorrencia.id,
    ocorrencia_protocolo: ocorrencia.protocolo,
    dataHora: ocorrencia.dataHora || new Date().toISOString().slice(0, 16),
    tipoAnimal: ocorrencia.tipoPraga,
    especieDescricao: ocorrencia.subtipoEspecie || String(ocorrencia.tipoPraga),
    quantidade: Math.max(1, Number(ocorrencia.quantidade) || 1),
    condicao,
    identificacao: identificacao.trim() || undefined,
    bairro: ocorrencia.bairro || 'Centro',
    endereco: `${ocorrencia.endereco || ''}${ocorrencia.numero ? `, ${ocorrencia.numero}` : ''}`.trim() || 'Não informado',
    localRecolhimento: ocorrencia.identificacaoBueiroLocal || ocorrencia.tipoLocal,
    destinacao,
    localDestino: localDestino.trim() || undefined,
    responsavel: ocorrencia.servidorResponsavel || 'Equipe CCPU',
    status,
    observacoes: ocorrencia.observacoes || ocorrencia.medidasAdotadas || '',
    createdAt: new Date().toISOString(),
  };
}

export async function fetchAnimaisRecolhidos(): Promise<CcpuAnimalRecolhidoItem[]> {
  const local = loadLocalAnimaisRecolhidos();
  if (!isSupabaseConfigured || !supabase) return local;

  try {
    const { data, error } = await supabase
      .from('ccpu_animais_recolhidos')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);

    if (error || !Array.isArray(data)) return local;

    const mapped: CcpuAnimalRecolhidoItem[] = data.map((r: any) => ({
      id: String(r.id),
      protocolo: String(r.protocolo || ''),
      ocorrencia_id: r.ocorrencia_id || undefined,
      ocorrencia_protocolo: r.ocorrencia_protocolo || undefined,
      dataHora: String(r.data_hora || r.created_at || ''),
      tipoAnimal: r.tipo_animal || 'OUTROS',
      especieDescricao: String(r.especie_descricao || ''),
      quantidade: Number(r.quantidade) || 1,
      condicao: (r.condicao || 'VIVO') as CcpuAnimalCondicao,
      identificacao: r.identificacao || undefined,
      bairro: String(r.bairro || 'Centro'),
      endereco: String(r.endereco || ''),
      localRecolhimento: r.local_recolhimento || undefined,
      destinacao: (r.destinacao || 'EM_OBSERVACAO') as CcpuAnimalDestinacao,
      localDestino: r.local_destino || undefined,
      responsavel: String(r.responsavel || 'Equipe CCPU'),
      status: (r.status || 'RECOLHIDO_EM_GUARDA') as CcpuAnimalStatus,
      observacoes: r.observacoes || '',
      createdAt: String(r.created_at || new Date().toISOString()),
    }));

    if (mapped.length > 0) {
      const mergedMap = new Map<string, CcpuAnimalRecolhidoItem>();
      local.forEach((l) => mergedMap.set(l.id, l));
      mapped.forEach((m) => mergedMap.set(m.id, m));
      const merged = Array.from(mergedMap.values()).sort((a, b) =>
        (b.createdAt || b.dataHora).localeCompare(a.createdAt || a.dataHora)
      );
      saveLocalAnimaisRecolhidos(merged);
      return merged;
    }
    return local;
  } catch {
    return local;
  }
}

export async function saveAnimalRecolhido(
  item: CcpuAnimalRecolhidoItem
): Promise<CcpuAnimalRecolhidoItem[]> {
  const atuais = loadLocalAnimaisRecolhidos();
  const next = [item, ...atuais.filter((a) => a.id !== item.id)];
  saveLocalAnimaisRecolhidos(next);

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('ccpu_animais_recolhidos').upsert(
        {
          id: item.id,
          protocolo: item.protocolo,
          ocorrencia_id: item.ocorrencia_id || null,
          ocorrencia_protocolo: item.ocorrencia_protocolo || null,
          data_hora: item.dataHora,
          tipo_animal: item.tipoAnimal,
          especie_descricao: item.especieDescricao,
          quantidade: item.quantidade,
          condicao: item.condicao,
          identificacao: item.identificacao || null,
          bairro: item.bairro,
          endereco: item.endereco,
          local_recolhimento: item.localRecolhimento || null,
          destinacao: item.destinacao,
          local_destino: item.localDestino || null,
          responsavel: item.responsavel,
          status: item.status,
          observacoes: item.observacoes || '',
          created_at: item.createdAt || new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
    } catch {
      // fallback local permanece íntegro caso tabela opcional não exista
    }
  }

  return next;
}

export async function atualizarDestinacaoAnimal(
  id: string,
  destinacao: CcpuAnimalDestinacao,
  localDestino?: string,
  observacoesExtra?: string
): Promise<CcpuAnimalRecolhidoItem[]> {
  const atuais = loadLocalAnimaisRecolhidos();
  const alvo = atuais.find((a) => a.id === id);
  if (!alvo) return atuais;

  const atualizado: CcpuAnimalRecolhidoItem = {
    ...alvo,
    destinacao,
    localDestino: localDestino?.trim() || alvo.localDestino,
    status: getStatusResultantePorDestinacao(destinacao),
    observacoes: observacoesExtra
      ? [alvo.observacoes, observacoesExtra].filter(Boolean).join('\n')
      : alvo.observacoes,
  };

  return saveAnimalRecolhido(atualizado);
}

export async function deleteAnimalRecolhido(id: string): Promise<CcpuAnimalRecolhidoItem[]> {
  const atuais = loadLocalAnimaisRecolhidos();
  const next = atuais.filter((a) => a.id !== id);
  saveLocalAnimaisRecolhidos(next);

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('ccpu_animais_recolhidos').delete().eq('id', id);
    } catch {
      // ignore
    }
  }

  return next;
}
