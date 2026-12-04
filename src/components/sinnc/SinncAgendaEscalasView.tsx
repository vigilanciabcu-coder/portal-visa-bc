import React, { useEffect, useMemo, useState } from 'react';
import { EscalaItem, ProcessoItem, UserProfile } from '../../types';
import {
  CAPA_AGENDA_EVENT,
  CapaAgendaCategoriaIndividual,
  CapaAgendaItem,
  CapaAgendaStatus,
  INDIVIDUAL_CATEGORIAS,
  buildBirthdaysCollectiveItems,
  canUserManageCollectiveAgenda,
  deleteCapaAgendaItemWithSync,
  doesServerMatchUser,
  getAgendaHojeSummary,
  getCategoriaLabel,
  getLocalIsoDate,
  isIndividualItemOwnedByUser,
  loadCapaAgendaItens,
  normalizeTextMatch,
  syncCapaAgendaFromSupabase,
  upsertCapaAgendaItemWithSync,
} from '../../lib/capaAgendaService';
import { diffDaysFromToday, formatShortBrDate } from './sinncTypes';
import {
  Cake,
  Calendar,
  Check,
  Clock,
  Edit2,
  Lock,
  MapPin,
  Plus,
  Search,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';

interface SinncAgendaEscalasViewProps {
  currentUser: UserProfile | null;
  users?: UserProfile[];
  processos: ProcessoItem[];
  escala: EscalaItem[];
  onSelectProcesso: (proc: ProcessoItem) => void;
  onOpenConfigAgendaColetiva: () => void;
  compactDensity: boolean;
}

type AgendaSubTab = 'individual' | 'coletiva';
type PeriodoFilter = 'ATIVOS' | 'HOJE' | 'AMANHA' | 'SEMANA' | 'CONCLUIDOS' | 'TODOS';
type ColetivaTipoFilter =
  | 'TODOS'
  | 'PLANTAO'
  | 'MUTIRAO'
  | 'REUNIAO_GERAL'
  | 'EVENTO'
  | 'ANIVERSARIO'
  | 'FERIADO';

export const SinncAgendaEscalasView: React.FC<SinncAgendaEscalasViewProps> = ({
  currentUser,
  users = [],
  processos,
  escala,
  onSelectProcesso,
  onOpenConfigAgendaColetiva,
  compactDensity,
}) => {
  const canManageCollective = canUserManageCollectiveAgenda(currentUser);

  const [subTab, setSubTab] = useState<AgendaSubTab>('individual');
  const [agendaItens, setAgendaItens] = useState<CapaAgendaItem[]>(() => loadCapaAgendaItens());

  // Filtros - Agenda Individual
  const [indSearch, setIndSearch] = useState('');
  const [periodoFilter, setPeriodoFilter] = useState<PeriodoFilter>('ATIVOS');
  const [showUnassignedVistorias, setShowUnassignedVistorias] = useState(false);

  // Formulário - Agenda Individual
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CapaAgendaItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [missingSupabaseTable, setMissingSupabaseTable] = useState(false);

  const [titulo, setTitulo] = useState('');
  const [data, setData] = useState(() => getLocalIsoDate(0));
  const [horaInicio, setHoraInicio] = useState('');
  const [categoria, setCategoria] = useState<CapaAgendaCategoriaIndividual>('VISTORIA');
  const [localCampo, setLocalCampo] = useState('');
  const [numeroPasta, setNumeroPasta] = useState('');
  const [observacoes, setObservacoes] = useState('');

  // Filtros - Agenda Coletiva
  const [colSearch, setColSearch] = useState('');
  const [colTipoFilter, setColTipoFilter] = useState<ColetivaTipoFilter>('TODOS');

  useEffect(() => {
    void syncCapaAgendaFromSupabase().then((res) => {
      setAgendaItens(res.items);
      if (res.missingTable) setMissingSupabaseTable(true);
    });
    const sync = () => setAgendaItens(loadCapaAgendaItens());
    window.addEventListener(CAPA_AGENDA_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CAPA_AGENDA_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const resetForm = () => {
    setEditingItem(null);
    setTitulo('');
    setData(getLocalIsoDate(0));
    setHoraInicio('');
    setCategoria('VISTORIA');
    setLocalCampo('');
    setNumeroPasta('');
    setObservacoes('');
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (item: CapaAgendaItem) => {
    setEditingItem(item);
    setTitulo(item.titulo);
    setData(item.data || getLocalIsoDate(0));
    setHoraInicio(item.hora_inicio || '');
    setCategoria((item.categoria as CapaAgendaCategoriaIndividual) || 'OUTRO');
    setLocalCampo(item.local || '');
    setNumeroPasta(item.numero_pasta || '');
    setObservacoes(item.observacoes || '');
    setFormOpen(true);
  };

  const handleSaveIndividual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !titulo.trim() || !data) return;

    const now = new Date().toISOString();
    const payload: CapaAgendaItem = {
      id: editingItem?.id || `ind-${Date.now()}`,
      escopo: 'INDIVIDUAL',
      titulo: titulo.trim(),
      data,
      hora_inicio: horaInicio.trim() || undefined,
      categoria,
      status: editingItem?.status || 'PENDENTE',
      local: localCampo.trim() || undefined,
      numero_pasta: numeroPasta.trim() || undefined,
      observacoes: observacoes.trim() || undefined,
      servidor_id: editingItem?.servidor_id || currentUser.id,
      servidor_email: editingItem?.servidor_email || currentUser.email,
      servidor_nome: editingItem?.servidor_nome || currentUser.nome_completo,
      criado_por_id: editingItem?.criado_por_id || currentUser.id,
      criado_por_nome: editingItem?.criado_por_nome || currentUser.nome_completo,
      criado_em: editingItem?.criado_em || now,
      atualizado_em: now,
    };

    setFormOpen(false);
    resetForm();
    const res = await upsertCapaAgendaItemWithSync(payload);
    setAgendaItens(res.items);
    if (res.missingTable) {
      setMissingSupabaseTable(true);
      showToast('Salvo localmente. Execute o script supabase_agenda.sql no Supabase para sincronizar na nuvem.');
    } else {
      setMissingSupabaseTable(false);
      showToast(
        editingItem
          ? 'Compromisso individual atualizado no Supabase.'
          : 'Compromisso salvo na sua agenda individual e sincronizado no Supabase.'
      );
    }
  };

  const handleToggleStatus = async (item: CapaAgendaItem) => {
    const nextStatus: CapaAgendaStatus =
      item.status === 'CONCLUIDO' ? 'PENDENTE' : 'CONCLUIDO';
    const res = await upsertCapaAgendaItemWithSync({
      ...item,
      status: nextStatus,
    });
    setAgendaItens(res.items);
    if (res.missingTable) setMissingSupabaseTable(true);
  };

  const handleDeleteIndividual = async (id: string) => {
    setConfirmDeleteId(null);
    const res = await deleteCapaAgendaItemWithSync(id);
    setAgendaItens(res.items);
    if (res.missingTable) setMissingSupabaseTable(true);
    showToast('Compromisso removido da sua agenda.');
  };

  // =========================================================================
  // DADOS DA AGENDA INDIVIDUAL DO SERVIDOR LOGADO
  // =========================================================================
  const meusCompromissosBase = useMemo(() => {
    return agendaItens
      .filter((item) => isIndividualItemOwnedByUser(item, currentUser))
      .sort((a, b) => {
        if (a.status === 'CONCLUIDO' && b.status !== 'CONCLUIDO') return 1;
        if (a.status !== 'CONCLUIDO' && b.status === 'CONCLUIDO') return -1;
        return `${a.data} ${a.hora_inicio || '23:59'}`.localeCompare(
          `${b.data} ${b.hora_inicio || '23:59'}`
        );
      });
  }, [agendaItens, currentUser]);

  const meusCompromissosFiltrados = useMemo(() => {
    const q = normalizeTextMatch(indSearch);
    const hojeIso = getLocalIsoDate(0);
    const amanhaIso = getLocalIsoDate(1);

    return meusCompromissosBase.filter((item) => {
      if (periodoFilter === 'ATIVOS' && item.status === 'CONCLUIDO') return false;
      if (periodoFilter === 'CONCLUIDOS' && item.status !== 'CONCLUIDO') return false;
      if (periodoFilter === 'HOJE' && item.data !== hojeIso) return false;
      if (periodoFilter === 'AMANHA' && item.data !== amanhaIso) return false;
      if (periodoFilter === 'SEMANA') {
        const diff = diffDaysFromToday(item.data);
        if (diff === null || diff < 0 || diff > 7) return false;
      }
      if (!q) return true;
      return (
        normalizeTextMatch(item.titulo).includes(q) ||
        normalizeTextMatch(item.local).includes(q) ||
        normalizeTextMatch(item.numero_pasta).includes(q) ||
        normalizeTextMatch(item.observacoes).includes(q) ||
        normalizeTextMatch(getCategoriaLabel('INDIVIDUAL', item.categoria)).includes(q)
      );
    });
  }, [meusCompromissosBase, indSearch, periodoFilter]);

  const minhasVistorias = useMemo(() => {
    const todasAgendadas = processos.filter(
      (p) => p.status === 'VISTORIA AGENDADA' || Boolean(p.agendado_para)
    );
    const atribuidasAMim = todasAgendadas.filter((p) => {
      if (doesServerMatchUser(p.fiscal_responsavel, currentUser)) return true;
      if (showUnassignedVistorias && !p.fiscal_responsavel?.trim()) return true;
      return false;
    });
    return atribuidasAMim.sort((a, b) =>
      (a.agendado_para || a.prazo_vistoria || '9999-12-31').localeCompare(
        b.agendado_para || b.prazo_vistoria || '9999-12-31'
      )
    );
  }, [processos, currentUser, showUnassignedVistorias]);

  const vistoriasSemFiscalCount = useMemo(
    () =>
      processos.filter(
        (p) =>
          (p.status === 'VISTORIA AGENDADA' || Boolean(p.agendado_para)) &&
          !p.fiscal_responsavel?.trim()
      ).length,
    [processos]
  );

  // =========================================================================
  // DADOS UNIFICADOS DA AGENDA COLETIVA (Configurações + Escala + Aniversários)
  // =========================================================================
  const aniversariosColetivos = useMemo(() => buildBirthdaysCollectiveItems(users), [users]);

  const hojeSummary = useMemo(
    () =>
      getAgendaHojeSummary({
        currentUser,
        users,
        processos,
        escala,
        agendaItens,
      }),
    [currentUser, users, processos, escala, agendaItens]
  );

  const itensColetivosUnificados = useMemo(() => {
    const coletivosCapa = agendaItens.filter((item) => item.escopo === 'COLETIVA');
    const linkedEscalaIds = new Set(
      coletivosCapa.map((c) => c.escala_id).filter(Boolean) as string[]
    );

    const escalaConvertida = escala
      .filter((e) => !linkedEscalaIds.has(e.id))
      .map((e) => ({
        id: `esc-${e.id}`,
        origem: 'ESCALA' as const,
        data: e.data,
        hora: e.periodo || '',
        tipo: e.tipo,
        tipoLabel:
          e.tipo === 'PLANTAO'
            ? 'Plantão operacional'
            : e.tipo === 'FERIADO'
            ? 'Feriado'
            : e.tipo === 'FACULTATIVO'
            ? 'Ponto facultativo'
            : 'Evento / Escala',
        titulo: e.descricao || e.tipo,
        setor: 'ESCALA OPERACIONAL',
        servidores: e.servidores || 'Equipe',
        local: '',
        descricao: '',
        autor: 'Diretoria / Escala',
        atribuidoAMim: doesServerMatchUser(e.servidores, currentUser),
      }));

    const userSetorNorm = normalizeTextMatch(currentUser?.setor);
    const userNivelNorm = normalizeTextMatch(currentUser?.nivel_acesso);

    const capaMapeada = coletivosCapa.map((c) => {
      const setorAlvoNorm = normalizeTextMatch(c.setor_alvo);
      const matchesSector =
        (!c.servidores_envolvidos || c.servidores_envolvidos.length === 0) &&
        Boolean(setorAlvoNorm) &&
        ((userSetorNorm &&
          (userSetorNorm.includes(setorAlvoNorm) || setorAlvoNorm.includes(userSetorNorm))) ||
          (userNivelNorm && userNivelNorm.includes(setorAlvoNorm)));

      return {
        id: c.id,
        origem: 'COLETIVA' as const,
        data: c.data,
        hora: c.hora_inicio || '',
        tipo: c.categoria,
        tipoLabel: getCategoriaLabel('COLETIVA', c.categoria),
        titulo: c.titulo,
        setor: c.setor_alvo || 'TODOS OS SERVIDORES',
        servidores:
          c.servidores_envolvidos && c.servidores_envolvidos.length > 0
            ? c.servidores_envolvidos.join(' · ')
            : c.setor_alvo || 'Toda a equipe',
        local: c.local || '',
        descricao: c.observacoes || '',
        autor: c.criado_por_nome || 'Diretoria / Admin',
        atribuidoAMim:
          (c.servidores_envolvidos || []).some((s) => doesServerMatchUser(s, currentUser)) ||
          (c.setor_alvo || '').toUpperCase().includes('TODOS') ||
          Boolean(matchesSector),
      };
    });

    const aniversariosMapeados = aniversariosColetivos.map((a) => ({
      id: a.id,
      origem: 'ANIVERSARIO' as const,
      data: a.data,
      hora: '',
      tipo: 'ANIVERSARIO',
      tipoLabel: 'Aniversário de servidor',
      titulo: a.titulo,
      setor: a.setor_alvo || 'SERVIDORES',
      servidores: (a.servidores_envolvidos || []).join(' · '),
      local: '',
      descricao: a.observacoes || '',
      autor: 'Cadastro de Servidores',
      atribuidoAMim:
        a.data === hojeSummary.todayIso ||
        a.data === hojeSummary.tomorrowIso ||
        (a.servidores_envolvidos || []).some((s) => doesServerMatchUser(s, currentUser)),
    }));

    return [...capaMapeada, ...escalaConvertida, ...aniversariosMapeados].sort((a, b) =>
      `${a.data} ${a.hora || '00:00'}`.localeCompare(`${b.data} ${b.hora || '00:00'}`)
    );
  }, [agendaItens, escala, aniversariosColetivos, currentUser, hojeSummary.todayIso, hojeSummary.tomorrowIso]);

  const minhasEscalasDesignadas = useMemo(
    () =>
      itensColetivosUnificados.filter((item) => {
        if (item.origem === 'ANIVERSARIO') {
          return (
            item.data === hojeSummary.todayIso ||
            item.data === hojeSummary.tomorrowIso ||
            item.atribuidoAMim
          );
        }
        return item.atribuidoAMim;
      }),
    [itensColetivosUnificados, hojeSummary.todayIso, hojeSummary.tomorrowIso]
  );

  const itensColetivosFiltrados = useMemo(() => {
    const q = normalizeTextMatch(colSearch);
    return itensColetivosUnificados.filter((item) => {
      if (colTipoFilter !== 'TODOS') {
        if (colTipoFilter === 'FERIADO') {
          if (item.tipo !== 'FERIADO' && item.tipo !== 'FACULTATIVO') return false;
        } else if (item.tipo !== colTipoFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        normalizeTextMatch(item.titulo).includes(q) ||
        normalizeTextMatch(item.servidores).includes(q) ||
        normalizeTextMatch(item.setor).includes(q) ||
        normalizeTextMatch(item.local).includes(q) ||
        normalizeTextMatch(item.tipoLabel).includes(q) ||
        normalizeTextMatch(item.descricao).includes(q)
      );
    });
  }, [itensColetivosUnificados, colSearch, colTipoFilter]);

  // Métricas rápidas da Agenda Individual
  const stats = useMemo(() => {
    const pendentes = meusCompromissosBase.filter((i) => i.status !== 'CONCLUIDO');
    const hojeCount = hojeSummary.individualHojeCount + hojeSummary.vistoriasHojeCount;
    const semanaCount = pendentes.filter((i) => {
      const d = diffDaysFromToday(i.data);
      return d !== null && d >= 0 && d <= 7;
    }).length;
    const concluidosCount = meusCompromissosBase.filter((i) => i.status === 'CONCLUIDO').length;
    return {
      hojeCount,
      semanaCount,
      vistoriasCount: minhasVistorias.length,
      concluidosCount,
    };
  }, [meusCompromissosBase, minhasVistorias, hojeSummary]);

  const rowPad = compactDensity ? 'py-2 px-3.5' : 'py-2.5 px-4';

  const getPrazoTextClass = (dateStr?: string, concluded?: boolean) => {
    if (concluded) return 'text-slate-400';
    const d = diffDaysFromToday(dateStr);
    if (d === null) return 'text-slate-600';
    if (d < 0) return 'text-[#a13c46] font-semibold';
    if (d === 0) return 'text-[#DC2626] font-semibold';
    if (d === 1) return 'text-[#EA580C] font-semibold';
    return 'text-slate-700';
  };

  return (
    <div className="space-y-4 text-left">
      {/* Cabeçalho da Seção */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/80">
        <div>
          <h1 className="text-[17px] font-semibold text-slate-800 tracking-tight">
            Agenda Individual &amp; Escala Coletiva
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {subTab === 'individual'
              ? `Agenda pessoal de ${currentUser?.nome_completo || 'Servidor'} · compromissos individuais, vistorias e escalas atribuídas`
              : 'Programação coletiva da Vigilância Sanitária gerida exclusivamente por Admin ou Diretor em Configurações'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {subTab === 'individual' ? (
            <button
              type="button"
              onClick={openCreateForm}
              className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo compromisso individual</span>
            </button>
          ) : canManageCollective ? (
            <button
              type="button"
              onClick={onOpenConfigAgendaColetiva}
              className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Gerir Agenda Coletiva em Configurações</span>
            </button>
          ) : null}
        </div>
      </div>

      {feedback && (
        <div className="px-3.5 py-2 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {missingSupabaseTable && (
        <div className="px-3.5 py-2.5 rounded-md border border-amber-300 bg-amber-50 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            A tabela <span className="font-mono font-semibold">public.agenda_itens</span> ainda não foi criada no seu Supabase. Execute o arquivo <span className="font-mono font-semibold">supabase_agenda.sql</span> no SQL Editor do Supabase para salvar agendas individuais e coletivas na nuvem.
          </span>
          {canManageCollective && (
            <button
              type="button"
              onClick={onOpenConfigAgendaColetiva}
              className="font-semibold text-[#285277] hover:underline whitespace-nowrap cursor-pointer text-left sm:text-right shrink-0"
            >
              Ver SQL em Configurações
            </button>
          )}
        </div>
      )}

      {hojeSummary.temCompromissoHoje && (
        <div className="px-4 py-2.5 rounded-lg border border-rose-200 bg-rose-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="text-slate-800 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-[#DC2626] tabular-nums">
              Hoje ({formatShortBrDate(hojeSummary.todayIso)})
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="tabular-nums">
              {hojeSummary.totalHoje} registro(s): {hojeSummary.individualHojeCount} compromisso(s) individual(is),{' '}
              {hojeSummary.vistoriasHojeCount} vistoria(s), {hojeSummary.coletivaHojeCount} evento(s) coletivo(s)
            </span>
            {hojeSummary.aniversariosHojeNomes.length > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-[#DC2626]">
                  <Cake className="w-3.5 h-3.5 shrink-0" />
                  <span>Aniversário hoje: {hojeSummary.aniversariosHojeNomes.join(', ')}</span>
                </span>
              </>
            )}
          </div>
          {hojeSummary.coletivaHojeCount > 0 && subTab !== 'coletiva' && (
            <button
              type="button"
              onClick={() => setSubTab('coletiva')}
              className="text-xs font-semibold text-[#DC2626] hover:underline whitespace-nowrap cursor-pointer text-left sm:text-right shrink-0"
            >
              Ver programação coletiva de hoje
            </button>
          )}
        </div>
      )}

      {hojeSummary.temCompromissoAmanha && (
        <div className="px-4 py-2.5 rounded-lg border border-orange-200 bg-orange-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="text-slate-800 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-[#EA580C] tabular-nums">
              Amanhã ({formatShortBrDate(hojeSummary.tomorrowIso)})
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="tabular-nums">
              {hojeSummary.totalAmanha} registro(s): {hojeSummary.individualAmanhaCount} compromisso(s) individual(is),{' '}
              {hojeSummary.vistoriasAmanhaCount} vistoria(s), {hojeSummary.coletivaAmanhaCount} evento(s) coletivo(s)
            </span>
            {hojeSummary.aniversariosAmanhaNomes.length > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-[#EA580C]">
                  <Cake className="w-3.5 h-3.5 shrink-0" />
                  <span>Aniversário amanhã: {hojeSummary.aniversariosAmanhaNomes.join(', ')}</span>
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {(hojeSummary.individualAmanhaCount > 0 || hojeSummary.vistoriasAmanhaCount > 0) && (
              <button
                type="button"
                onClick={() => {
                  setSubTab('individual');
                  setPeriodoFilter('AMANHA');
                }}
                className="text-xs font-semibold text-[#EA580C] hover:underline whitespace-nowrap cursor-pointer"
              >
                Filtrar amanhã
              </button>
            )}
            {hojeSummary.coletivaAmanhaCount > 0 && subTab !== 'coletiva' && (
              <button
                type="button"
                onClick={() => setSubTab('coletiva')}
                className="text-xs font-semibold text-[#EA580C] hover:underline whitespace-nowrap cursor-pointer"
              >
                Ver programação coletiva de amanhã
              </button>
            )}
          </div>
        </div>
      )}

      {/* Seletor: Minha Agenda Individual vs Agenda Coletiva */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md w-fit">
          <button
            type="button"
            onClick={() => setSubTab('individual')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'individual'
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-[#3b6d96]" />
            <span>Minha Agenda Individual</span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              ({meusCompromissosBase.filter((i) => i.status !== 'CONCLUIDO').length + minhasVistorias.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('coletiva')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'coletiva'
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[#3b6d96]" />
            <span>Agenda Coletiva</span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              ({itensColetivosUnificados.length})
            </span>
          </button>
        </div>

        {subTab === 'individual' && currentUser && (
          <div className="text-[11px] text-slate-500">
            Titular da agenda: <span className="font-medium text-slate-700">{currentUser.nome_completo}</span>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* ABA 1: MINHA AGENDA INDIVIDUAL DO SERVIDOR                          */}
      {/* =================================================================== */}
      {subTab === 'individual' && (
        <div className="space-y-4">
          {/* Resumo operacional */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
              <div className="text-[11px] text-slate-500">Compromissos hoje</div>
              <div className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                {stats.hojeCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
              <div className="text-[11px] text-slate-500">Próximos 7 dias</div>
              <div className="text-xl font-semibold text-[#285277] tabular-nums mt-0.5">
                {stats.semanaCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
              <div className="text-[11px] text-slate-500">Minhas vistorias agendadas</div>
              <div className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                {stats.vistoriasCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
              <div className="text-[11px] text-slate-500">Concluídos</div>
              <div className="text-xl font-semibold text-emerald-700 tabular-nums mt-0.5">
                {stats.concluidosCount}
              </div>
            </div>
          </div>

          {/* Formulário inline de Novo / Editar Compromisso Individual */}
          {formOpen && (
            <form
              onSubmit={handleSaveIndividual}
              className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <h2 className="text-xs font-semibold text-slate-800">
                  {editingItem ? 'Editar Compromisso Individual' : 'Novo Compromisso na Minha Agenda Individual'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    resetForm();
                  }}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Título do compromisso *
                  </label>
                  <input
                    type="text"
                    required
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ex: Retorno de vistoria / Reunião técnica"
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Horário
                  </label>
                  <input
                    type="time"
                    value={horaInicio}
                    onChange={(e) => setHoraInicio(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tipo
                  </label>
                  <select
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value as CapaAgendaCategoriaIndividual)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    {INDIVIDUAL_CATEGORIAS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Local / Estabelecimento
                  </label>
                  <input
                    type="text"
                    value={localCampo}
                    onChange={(e) => setLocalCampo(e.target.value)}
                    placeholder="Opcional"
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nº Pasta / Processo
                  </label>
                  <input
                    type="text"
                    value={numeroPasta}
                    onChange={(e) => setNumeroPasta(e.target.value)}
                    placeholder="Ex: 001420 ou 1042/2024"
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Observações
                  </label>
                  <input
                    type="text"
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    placeholder="Anotação privada da sua agenda"
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    resetForm();
                  }}
                  className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  {editingItem ? 'Salvar alterações' : 'Salvar na minha agenda'}
                </button>
              </div>
            </form>
          )}

          {/* Barra de filtro da agenda individual */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={indSearch}
                onChange={(e) => setIndSearch(e.target.value)}
                placeholder="Filtrar minha agenda por título, local, pasta ou anotação..."
                className="w-full !pl-8 !py-1.5 !px-3 !text-xs !font-normal !rounded-md !border-slate-300 !bg-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-md">
              {[
                { id: 'ATIVOS', label: 'Em aberto' },
                { id: 'HOJE', label: 'Hoje' },
                { id: 'AMANHA', label: 'Amanhã' },
                { id: 'SEMANA', label: '7 dias' },
                { id: 'CONCLUIDOS', label: 'Concluídos' },
                { id: 'TODOS', label: 'Todos' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriodoFilter(opt.id as PeriodoFilter)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    periodoFilter === opt.id
                      ? 'bg-[#3b6d96] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Coluna Principal: Compromissos Pessoais do Servidor */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 tabular-nums">
                  Meus compromissos individuais ({meusCompromissosFiltrados.length})
                </span>
                <span className="text-[11px] text-slate-500">
                  Visível e editável apenas para sua conta
                </span>
              </div>
              <div className="divide-y divide-slate-200/70">
                {meusCompromissosFiltrados.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="text-xs text-slate-500">
                      Nenhum compromisso individual encontrado para este filtro.
                    </p>
                    <button
                      type="button"
                      onClick={openCreateForm}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar compromisso pessoal</span>
                    </button>
                  </div>
                ) : (
                  meusCompromissosFiltrados.map((item) => {
                    const concluded = item.status === 'CONCLUIDO';
                    return (
                      <div
                        key={item.id}
                        className={`${rowPad} flex items-start justify-between gap-3 text-xs hover:bg-[#f8fafc]`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(item)}
                            title={concluded ? 'Reabrir compromisso' : 'Marcar como concluído'}
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                              concluded
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 bg-white hover:border-[#3b6d96]'
                            }`}
                          >
                            {concluded && <Check className="w-3 h-3" />}
                          </button>

                          <div className="min-w-0 space-y-0.5">
                            <div
                              className={`font-medium ${
                                concluded ? 'line-through text-slate-400' : 'text-slate-800'
                              }`}
                            >
                              {item.titulo}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-1.5">
                              <span className="font-medium text-[#285277]">
                                {getCategoriaLabel('INDIVIDUAL', item.categoria)}
                              </span>
                              {item.numero_pasta && (
                                <span className="font-mono tabular-nums">· Pasta {item.numero_pasta}</span>
                              )}
                              {item.local && <span>· {item.local}</span>}
                            </div>
                            {item.observacoes && (
                              <div className="text-[11px] text-slate-500">{item.observacoes}</div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right font-mono tabular-nums">
                            <div className={`text-xs ${getPrazoTextClass(item.data, concluded)}`}>
                              {!concluded && item.data === hojeSummary.todayIso
                                ? `Hoje · ${formatShortBrDate(item.data)}`
                                : !concluded && item.data === hojeSummary.tomorrowIso
                                ? `Amanhã · ${formatShortBrDate(item.data)}`
                                : formatShortBrDate(item.data)}
                            </div>
                            {item.hora_inicio && (
                              <div className="text-[10.5px] text-slate-500">{item.hora_inicio}</div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            title="Editar compromisso"
                            className="p-1 text-slate-400 hover:text-[#285277] cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {confirmDeleteId === item.id ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteIndividual(item.id)}
                              className="px-2 py-0.5 rounded bg-[#a13c46] text-white text-[11px] font-medium cursor-pointer whitespace-nowrap"
                            >
                              Confirmar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              title="Excluir compromisso"
                              className="p-1 text-slate-400 hover:text-[#a13c46] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Coluna Lateral: Vistorias Agendadas & Escalas Designadas para o Servidor */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 tabular-nums">
                    Minhas inspeções agendadas ({minhasVistorias.length})
                  </span>
                  {vistoriasSemFiscalCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowUnassignedVistorias((prev) => !prev)}
                      className="text-[11px] font-medium text-[#285277] hover:underline cursor-pointer"
                    >
                      {showUnassignedVistorias
                        ? 'Ocultar sem fiscal'
                        : `+ ${vistoriasSemFiscalCount} sem fiscal`}
                    </button>
                  )}
                </div>
                <div className="divide-y divide-slate-200/70">
                  {minhasVistorias.length === 0 ? (
                    <p className="text-xs text-slate-400 p-6 text-center">
                      Nenhuma inspeção atribuída diretamente ao seu usuário.
                    </p>
                  ) : (
                    minhasVistorias.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectProcesso(p)}
                        className="w-full px-4 py-2.5 hover:bg-[#f8fafc] flex items-center justify-between gap-3 text-left text-xs cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 truncate">{p.razao_social}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {p.endereco || 'Endereço não informado'}
                            {p.bairro ? ` · ${p.bairro}` : ''} · {p.fiscal_responsavel || 'Sem fiscal atribuído'}
                          </div>
                        </div>
                        <span
                          className={`font-mono tabular-nums shrink-0 ${getPrazoTextClass(
                            p.agendado_para || p.prazo_vistoria
                          )}`}
                        >
                          {formatShortBrDate(p.agendado_para || p.prazo_vistoria)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 tabular-nums">
                    Minhas escalas e eventos coletivos ({minhasEscalasDesignadas.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubTab('coletiva')}
                    className="text-[11px] font-medium text-[#285277] hover:underline cursor-pointer"
                  >
                    Ver agenda coletiva
                  </button>
                </div>
                <div className="divide-y divide-slate-200/70">
                  {minhasEscalasDesignadas.length === 0 ? (
                    <p className="text-xs text-slate-400 p-6 text-center">
                      Você não possui plantões ou escalas coletivas designadas no momento.
                    </p>
                  ) : (
                    minhasEscalasDesignadas.slice(0, 12).map((item) => (
                      <div
                        key={item.id}
                        className="px-4 py-2.5 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 truncate">{item.titulo}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {item.tipoLabel} · {item.servidores}
                          </div>
                        </div>
                        <span className={`font-mono tabular-nums shrink-0 ${getPrazoTextClass(item.data)}`}>
                          {item.data === hojeSummary.todayIso
                            ? `Hoje · ${formatShortBrDate(item.data)}`
                            : item.data === hojeSummary.tomorrowIso
                            ? `Amanhã · ${formatShortBrDate(item.data)}`
                            : formatShortBrDate(item.data)}
                          {item.hora ? ` · ${item.hora}` : ''}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ABA 2: AGENDA COLETIVA (LEITURA PARA SERVIDORES / GESTÃO EM CONFIG) */}
      {/* =================================================================== */}
      {subTab === 'coletiva' && (
        <div className="space-y-4">
          <div className="bg-[#f8fafc] border border-slate-200 rounded-lg px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700">
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>
                {canManageCollective
                  ? 'A inclusão, edição e exclusão de itens da Agenda Coletiva são realizadas no módulo Configurações (perfil Admin ou Diretor).'
                  : 'Agenda Coletiva em modo consulta. Somente Admin (Master) ou Diretor podem cadastrar ou alterar esta programação em Configurações.'}
              </span>
            </div>
            {canManageCollective && (
              <button
                type="button"
                onClick={onOpenConfigAgendaColetiva}
                className="text-xs font-semibold text-[#285277] hover:underline whitespace-nowrap cursor-pointer text-left sm:text-right"
              >
                Abrir Configurações &rarr; Agenda Coletiva
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={colSearch}
                onChange={(e) => setColSearch(e.target.value)}
                placeholder="Buscar na agenda coletiva por título, servidor, setor ou local..."
                className="w-full !pl-8 !py-1.5 !px-3 !text-xs !font-normal !rounded-md !border-slate-300 !bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-md">
              {[
                { id: 'TODOS', label: 'Todos' },
                { id: 'PLANTAO', label: 'Plantões' },
                { id: 'MUTIRAO', label: 'Mutirões' },
                { id: 'REUNIAO_GERAL', label: 'Reuniões' },
                { id: 'EVENTO', label: 'Eventos' },
                { id: 'ANIVERSARIO', label: `Aniversários (${aniversariosColetivos.length})` },
                { id: 'FERIADO', label: 'Feriados' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setColTipoFilter(opt.id as ColetivaTipoFilter)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    colTipoFilter === opt.id
                      ? 'bg-[#3b6d96] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Data / Hora</th>
                    <th className="py-2.5 px-3.5">Tipo</th>
                    <th className="py-2.5 px-3.5">Programação / Orientação</th>
                    <th className="py-2.5 px-3.5">Servidores / Setor</th>
                    <th className="py-2.5 px-3.5">Publicado por</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-xs">
                  {itensColetivosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        Nenhum evento coletivo ou escala localizado para os filtros aplicados.
                      </td>
                    </tr>
                  ) : (
                    itensColetivosFiltrados.map((item) => {
                      const isToday = item.data === hojeSummary.todayIso;
                      const isTomorrow = !isToday && item.data === hojeSummary.tomorrowIso;
                      return (
                        <tr
                          key={item.id}
                          className={`transition-colors ${
                            isToday
                              ? 'bg-rose-50/40 hover:bg-rose-50/70'
                              : isTomorrow
                              ? 'bg-orange-50/40 hover:bg-orange-50/70'
                              : 'hover:bg-[#f8fafc]'
                          }`}
                        >
                          <td className={`${rowPad} font-mono tabular-nums whitespace-nowrap`}>
                            <div className={getPrazoTextClass(item.data)}>
                              {isToday
                                ? `Hoje · ${formatShortBrDate(item.data)}`
                                : isTomorrow
                                ? `Amanhã · ${formatShortBrDate(item.data)}`
                                : formatShortBrDate(item.data)}
                            </div>
                            {item.hora && (
                              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>{item.hora}</span>
                              </div>
                            )}
                          </td>
                          <td
                            className={`${rowPad} whitespace-nowrap font-medium ${
                              item.tipo === 'ANIVERSARIO' ? 'text-[#a13c46]' : 'text-[#285277]'
                            }`}
                          >
                            {item.tipoLabel}
                          </td>
                          <td className={`${rowPad} max-w-[340px]`}>
                            <div className="font-medium text-slate-800">{item.titulo}</div>
                            {item.local && (
                              <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span className="truncate">{item.local}</span>
                              </div>
                            )}
                            {item.descricao && (
                              <div className="text-[11px] text-slate-500 mt-0.5">{item.descricao}</div>
                            )}
                          </td>
                          <td className={`${rowPad} text-slate-700`}>
                            <div className="font-medium">{item.servidores}</div>
                            <div className="text-[11px] text-slate-500">{item.setor}</div>
                          </td>
                          <td className={`${rowPad} text-[11px] text-slate-500 whitespace-nowrap`}>
                            {item.autor}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
