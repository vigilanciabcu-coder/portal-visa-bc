import React, { useEffect, useMemo, useState } from 'react';
import { EscalaItem, UserProfile } from '../../types';
import {
  CAPA_AGENDA_EVENT,
  COLETIVA_CATEGORIAS,
  CapaAgendaCategoriaColetiva,
  CapaAgendaItem,
  SETORES_COLETIVA_OPCOES,
  buildBirthdaysCollectiveItems,
  canUserManageCollectiveAgenda,
  deleteCapaAgendaItemWithSync,
  getCategoriaLabel,
  getLocalIsoDate,
  loadCapaAgendaItens,
  mapColetivaCategoriaToEscalaTipo,
  normalizeTextMatch,
  syncCapaAgendaFromSupabase,
  upsertCapaAgendaItemWithSync,
} from '../../lib/capaAgendaService';
import { formatShortBrDate } from './sinncTypes';
import {
  Cake,
  Calendar,
  Edit2,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';

interface SinncAgendaColetivaConfigPanelProps {
  currentUser: UserProfile | null;
  users: UserProfile[];
  escala: EscalaItem[];
  onSaveEscalaItem?: (item: EscalaItem) => Promise<EscalaItem | void> | void;
  onDeleteEscalaItem?: (itemId: string) => Promise<void> | void;
  compactDensity: boolean;
}

export const SinncAgendaColetivaConfigPanel: React.FC<SinncAgendaColetivaConfigPanelProps> = ({
  currentUser,
  users,
  escala,
  onSaveEscalaItem,
  onDeleteEscalaItem,
  compactDensity,
}) => {
  const canManage = canUserManageCollectiveAgenda(currentUser);
  const [agendaItens, setAgendaItens] = useState<CapaAgendaItem[]>(() => loadCapaAgendaItens());
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<CapaAgendaItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteEscalaId, setConfirmDeleteEscalaId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [missingSupabaseTable, setMissingSupabaseTable] = useState(false);

  // Campos do formulário coletivo
  const [titulo, setTitulo] = useState('');
  const [data, setData] = useState(() => getLocalIsoDate(0));
  const [horaInicio, setHoraInicio] = useState('');
  const [categoria, setCategoria] = useState<CapaAgendaCategoriaColetiva>('PLANTAO');
  const [setorAlvo, setSetorAlvo] = useState('TODOS OS SERVIDORES');
  const [servidoresSelecionados, setServidoresSelecionados] = useState<string[]>([]);
  const [localCampo, setLocalCampo] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [publicarNaEscala, setPublicarNaEscala] = useState(true);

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
    setTimeout(() => setFeedback(null), 4000);
  };

  const resetForm = () => {
    setEditingItem(null);
    setTitulo('');
    setData(getLocalIsoDate(0));
    setHoraInicio('');
    setCategoria('PLANTAO');
    setSetorAlvo('TODOS OS SERVIDORES');
    setServidoresSelecionados([]);
    setLocalCampo('');
    setObservacoes('');
    setPublicarNaEscala(true);
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (item: CapaAgendaItem) => {
    setEditingItem(item);
    setTitulo(item.titulo);
    setData(item.data || getLocalIsoDate(0));
    setHoraInicio(item.hora_inicio || '');
    setCategoria((item.categoria as CapaAgendaCategoriaColetiva) || 'EVENTO');
    setSetorAlvo(item.setor_alvo || 'TODOS OS SERVIDORES');
    setServidoresSelecionados(item.servidores_envolvidos || []);
    setLocalCampo(item.local || '');
    setObservacoes(item.observacoes || '');
    setPublicarNaEscala(Boolean(item.publicar_na_escala));
    setShowForm(true);
  };

  const toggleServidor = (nome: string) => {
    setServidoresSelecionados((prev) =>
      prev.includes(nome) ? prev.filter((n) => n !== nome) : [...prev, nome]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !titulo.trim() || !data) return;

    const now = new Date().toISOString();
    let escalaId = editingItem?.escala_id;

    if (publicarNaEscala && onSaveEscalaItem) {
      escalaId = escalaId || `esc-${Date.now()}`;
      const escItem: EscalaItem = {
        id: escalaId,
        data,
        tipo: mapColetivaCategoriaToEscalaTipo(categoria),
        servidores:
          servidoresSelecionados.length > 0
            ? servidoresSelecionados.map((s) => s.toUpperCase()).join(' / ')
            : setorAlvo,
        descricao: horaInicio.trim()
          ? `${titulo.trim()} (${horaInicio.trim()})`
          : titulo.trim(),
        periodo: horaInicio.trim() || undefined,
      };
      const savedEscala = await onSaveEscalaItem(escItem);
      if (savedEscala && savedEscala.id) {
        escalaId = String(savedEscala.id);
      }
    } else if (!publicarNaEscala && editingItem?.escala_id && onDeleteEscalaItem) {
      await onDeleteEscalaItem(editingItem.escala_id);
      escalaId = undefined;
    }

    const payload: CapaAgendaItem = {
      id: editingItem?.id || `col-${Date.now()}`,
      escopo: 'COLETIVA',
      titulo: titulo.trim(),
      data,
      hora_inicio: horaInicio.trim() || undefined,
      categoria,
      status: editingItem?.status || 'PENDENTE',
      local: localCampo.trim() || undefined,
      observacoes: observacoes.trim() || undefined,
      setor_alvo: setorAlvo,
      servidores_envolvidos: servidoresSelecionados,
      publicar_na_escala: publicarNaEscala,
      escala_id: escalaId,
      criado_por_id: editingItem?.criado_por_id || currentUser?.id,
      criado_por_nome: editingItem?.criado_por_nome || currentUser?.nome_completo || 'Diretoria',
      criado_por_cargo: editingItem?.criado_por_cargo || currentUser?.cargo || 'DIRETOR',
      criado_em: editingItem?.criado_em || now,
      atualizado_em: now,
    };

    const res = await upsertCapaAgendaItemWithSync(payload);
    setAgendaItens(res.items);
    setShowForm(false);
    resetForm();
    if (res.missingTable) {
      setMissingSupabaseTable(true);
      showToast(
        'Salvo localmente. Execute o script supabase_agenda.sql no Supabase para gravar na tabela agenda_itens.'
      );
    } else {
      setMissingSupabaseTable(false);
      showToast(
        editingItem
          ? 'Evento coletivo atualizado na Agenda Coletiva e no Supabase.'
          : 'Evento publicado na Agenda Coletiva e sincronizado no Supabase.'
      );
    }
  };

  const handleDeleteColetivo = async (item: CapaAgendaItem) => {
    setConfirmDeleteId(null);
    const res = await deleteCapaAgendaItemWithSync(item.id);
    setAgendaItens(res.items);
    if (res.missingTable) setMissingSupabaseTable(true);
    if (item.escala_id && onDeleteEscalaItem) {
      await onDeleteEscalaItem(item.escala_id);
    }
    showToast('Item removido da Agenda Coletiva.');
  };

  const coletivos = useMemo(() => {
    const q = normalizeTextMatch(search);
    return agendaItens
      .filter((item) => item.escopo === 'COLETIVA')
      .filter((item) => {
        if (!q) return true;
        return (
          normalizeTextMatch(item.titulo).includes(q) ||
          normalizeTextMatch(item.setor_alvo).includes(q) ||
          normalizeTextMatch((item.servidores_envolvidos || []).join(' ')).includes(q) ||
          normalizeTextMatch(item.local).includes(q)
        );
      })
      .sort((a, b) => `${a.data} ${a.hora_inicio || ''}`.localeCompare(`${b.data} ${b.hora_inicio || ''}`));
  }, [agendaItens, search]);

  const linkedEscalaIds = useMemo(
    () => new Set(coletivos.map((c) => c.escala_id).filter(Boolean) as string[]),
    [coletivos]
  );

  const escalasAvulsas = useMemo(() => {
    const q = normalizeTextMatch(search);
    return escala
      .filter((e) => !linkedEscalaIds.has(e.id))
      .filter((e) => {
        if (!q) return true;
        return (
          normalizeTextMatch(e.descricao).includes(q) ||
          normalizeTextMatch(e.servidores).includes(q) ||
          normalizeTextMatch(e.tipo).includes(q)
        );
      });
  }, [escala, linkedEscalaIds, search]);

  const aniversariosSincronizados = useMemo(() => {
    const q = normalizeTextMatch(search);
    return buildBirthdaysCollectiveItems(users).filter((a) => {
      if (!q) return true;
      return (
        normalizeTextMatch(a.titulo).includes(q) ||
        normalizeTextMatch(a.setor_alvo).includes(q) ||
        normalizeTextMatch(a.observacoes).includes(q)
      );
    });
  }, [users, search]);

  const todayIso = getLocalIsoDate(0);
  const tomorrowIso = getLocalIsoDate(1);

  const rowPad = compactDensity ? 'py-2 px-3' : 'py-2.5 px-3.5';

  if (!canManage) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 max-w-2xl space-y-3 text-xs">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-md bg-amber-50 border border-amber-200 text-amber-700 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-800">
              Gestão da Agenda Coletiva restrita a Admin ou Diretor
            </h2>
            <p className="text-slate-600 leading-relaxed">
              Seu perfil atual (<span className="font-medium">{currentUser?.cargo || 'Servidor'}</span>) possui permissão apenas de consulta para a Agenda Coletiva.
              Para compromissos pessoais, utilize a aba <span className="font-medium">Agenda &rarr; Minha Agenda Individual</span>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-left">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#3b6d96]" />
            <span>Gestão da Agenda Coletiva da Vigilância Sanitária</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Eventos, plantões, mutirões e feriados publicados aqui aparecem automaticamente na Agenda Coletiva de todos os servidores.
          </p>
        </div>

        {!showForm && (
          <button
            type="button"
            onClick={openCreateForm}
            className="px-3.5 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo evento coletivo</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="px-3.5 py-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {missingSupabaseTable && (
        <div className="px-3.5 py-2.5 rounded-md border border-amber-300 bg-amber-50 text-xs text-amber-900">
          A tabela <span className="font-mono font-semibold">public.agenda_itens</span> ainda não existe no Supabase. Execute o script <span className="font-mono font-semibold">supabase_agenda.sql</span> no SQL Editor do Supabase para salvar na nuvem.
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-800">
              {editingItem ? `Editar evento coletivo: ${editingItem.titulo}` : 'Publicar na Agenda Coletiva'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Título / Programação *
              </label>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex: Plantão Fim de Semana / Mutirão Temporada de Verão"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Tipo de programação
              </label>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CapaAgendaCategoriaColetiva)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              >
                {COLETIVA_CATEGORIAS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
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
                Horário / Período
              </label>
              <input
                type="text"
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
                placeholder="Ex: 08:30 ou 08h às 14h"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Setor / Abrangência
              </label>
              <select
                value={setorAlvo}
                onChange={(e) => setSetorAlvo(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              >
                {SETORES_COLETIVA_OPCOES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Local / Sala / Link
              </label>
              <input
                type="text"
                value={localCampo}
                onChange={(e) => setLocalCampo(e.target.value)}
                placeholder="Ex: Auditório Secretaria / Link Meet"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Orientações para a equipe
              </label>
              <input
                type="text"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Instruções adicionais visíveis para os servidores"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              />
            </div>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-700">
                Servidores escalados especificamente ({servidoresSelecionados.length} selecionados — vazio = setor inteiro)
              </span>
              {servidoresSelecionados.length > 0 && (
                <button
                  type="button"
                  onClick={() => setServidoresSelecionados([])}
                  className="text-[11px] text-[#285277] hover:underline cursor-pointer"
                >
                  Limpar seleção
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto p-2 bg-[#f8fafc] border border-slate-200 rounded-md">
              {users
                .filter((u) => u.tipo_usuario === 'SERVIDOR' || !u.tipo_usuario)
                .map((u) => {
                  const checked = servidoresSelecionados.includes(u.nome_completo);
                  return (
                    <label
                      key={u.id}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded border cursor-pointer ${
                        checked
                          ? 'bg-white border-[#3b6d96]/50 text-slate-900'
                          : 'border-transparent hover:bg-white/70 text-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleServidor(u.nome_completo)}
                        className="rounded border-slate-300 text-[#3b6d96]"
                      />
                      <span className="truncate">{u.nome_completo}</span>
                    </label>
                  );
                })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={publicarNaEscala}
                onChange={(e) => setPublicarNaEscala(e.target.checked)}
                className="rounded border-slate-300 text-[#3b6d96]"
              />
              <span>Sincronizar também com a tabela de Escala Operacional</span>
            </label>

            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
                className="px-3.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                {editingItem ? 'Salvar alterações' : 'Publicar evento coletivo'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="relative max-w-md">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar na agenda coletiva por título, setor ou servidor..."
          className="w-full !pl-8 !py-1.5 !px-3 !text-xs !font-normal !rounded-md !border-slate-300 !bg-white"
        />
      </div>

      {/* Lista de eventos da Agenda Coletiva */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Eventos publicados na Agenda Coletiva ({coletivos.length})</span>
          <span className="text-[11px] font-normal text-slate-500 flex items-center gap-1">
            <Lock className="w-3 h-3" />
            <span>Gestão exclusiva Admin / Diretor</span>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3.5">Data / Hora</th>
                <th className="py-2.5 px-3.5">Tipo</th>
                <th className="py-2.5 px-3.5">Título / Local</th>
                <th className="py-2.5 px-3.5">Setor / Servidores</th>
                <th className="py-2.5 px-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-xs">
              {coletivos.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Nenhum evento coletivo publicado ainda. Clique em &quot;Novo evento coletivo&quot; acima para criar.
                  </td>
                </tr>
              ) : (
                coletivos.map((item) => (
                  <tr key={item.id} className="hover:bg-[#f8fafc] transition-colors">
                    <td className={`${rowPad} font-mono tabular-nums whitespace-nowrap`}>
                      <div className="text-slate-800 font-medium">{formatShortBrDate(item.data)}</div>
                      {item.hora_inicio && (
                        <div className="text-[11px] text-slate-500">{item.hora_inicio}</div>
                      )}
                    </td>
                    <td className={`${rowPad} whitespace-nowrap font-medium text-[#285277]`}>
                      {getCategoriaLabel('COLETIVA', item.categoria)}
                    </td>
                    <td className={`${rowPad}`}>
                      <div className="font-medium text-slate-800">{item.titulo}</div>
                      {(item.local || item.observacoes) && (
                        <div className="text-[11px] text-slate-500">
                          {[item.local, item.observacoes].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className={`${rowPad} text-slate-700`}>
                      <div className="font-medium">
                        {item.servidores_envolvidos && item.servidores_envolvidos.length > 0
                          ? item.servidores_envolvidos.join(', ')
                          : item.setor_alvo || 'Todos'}
                      </div>
                      <div className="text-[11px] text-slate-500">{item.setor_alvo}</div>
                    </td>
                    <td className={`${rowPad} text-right whitespace-nowrap space-x-2`}>
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Editar</span>
                      </button>
                      {confirmDeleteId === item.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteColetivo(item)}
                          className="px-2.5 py-1 rounded bg-[#a13c46] text-white text-[11px] font-medium cursor-pointer"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="px-2.5 py-1 rounded border border-slate-200 text-[#a13c46] hover:bg-rose-50 text-[11px] font-medium cursor-pointer inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Excluir</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Escalas Operacionais Legadas / Diretas (se houver) */}
      {escalasAvulsas.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 text-xs font-semibold text-slate-700">
            Escalas Operacionais sincronizadas ({escalasAvulsas.length})
          </div>
          <div className="divide-y divide-slate-200/80 text-xs">
            {escalasAvulsas.slice(0, 25).map((esc) => (
              <div key={esc.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-slate-800 truncate">
                    {esc.descricao || esc.tipo}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {esc.tipo} · {esc.servidores}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-slate-600 tabular-nums">
                    {formatShortBrDate(esc.data)}
                  </span>
                  {onDeleteEscalaItem && (
                    confirmDeleteEscalaId === esc.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteEscalaItem(esc.id);
                          setConfirmDeleteEscalaId(null);
                          showToast('Escala operacional removida.');
                        }}
                        className="px-2 py-0.5 rounded bg-[#a13c46] text-white text-[11px] font-medium cursor-pointer"
                      >
                        Confirmar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteEscalaId(esc.id)}
                        className="p-1 text-slate-400 hover:text-[#a13c46] cursor-pointer"
                        title="Excluir escala"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Aniversários puxados automaticamente do cadastro dos servidores */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
          <span className="font-semibold text-slate-700 flex items-center gap-1.5">
            <Cake className="w-3.5 h-3.5 text-[#a13c46]" />
            <span>Aniversários puxados do cadastro dos servidores ({aniversariosSincronizados.length})</span>
          </span>
          <span className="text-[11px] text-slate-500">
            Sincronizados automaticamente com a Agenda Coletiva a partir da aba Usuários &amp; Permissões
          </span>
        </div>
        <div className="divide-y divide-slate-200/80 text-xs max-h-72 overflow-y-auto">
          {aniversariosSincronizados.length === 0 ? (
            <p className="p-6 text-center text-slate-400">
              Nenhum servidor com data de nascimento cadastrada encontrado.
            </p>
          ) : (
            aniversariosSincronizados.map((aniv) => {
              const isToday = aniv.data === todayIso;
              const isTomorrow = !isToday && aniv.data === tomorrowIso;
              return (
                <div
                  key={aniv.id}
                  className={`px-4 py-2 flex items-center justify-between gap-3 ${
                    isToday ? 'bg-rose-50/60' : isTomorrow ? 'bg-orange-50/60' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">{aniv.titulo}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {aniv.setor_alvo} · {aniv.observacoes}
                    </div>
                  </div>
                  <span
                    className={`font-mono tabular-nums shrink-0 ${
                      isToday
                        ? 'text-[#DC2626] font-semibold'
                        : isTomorrow
                        ? 'text-[#EA580C] font-semibold'
                        : 'text-slate-600'
                    }`}
                  >
                    {isToday
                      ? `Hoje · ${formatShortBrDate(aniv.data)}`
                      : isTomorrow
                      ? `Amanhã · ${formatShortBrDate(aniv.data)}`
                      : formatShortBrDate(aniv.data)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
