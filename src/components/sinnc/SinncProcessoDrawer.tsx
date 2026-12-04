import React, { useState } from 'react';
import {
  CcpuEstoqueItem,
  ProcessoItem,
  ProcessoStatus,
  TipoParecerTecnico,
  UserProfile,
  ParecerTecnicoItem,
  TramitacaoItem,
} from '../../types';
import {
  X,
  FileCheck2,
  Clock,
  MapPin,
  Building2,
  Send,
  CheckCircle2,
  Package,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { ExternalUserScope, formatShortBrDate } from './sinncTypes';
import {
  baixarProdutosDemanda,
  formatarSiglaUnidade,
  getLocalCcpuEstoqueItens,
} from '../../lib/ccpuEstoqueService';

interface SinncProcessoDrawerProps {
  processo: ProcessoItem | null;
  currentUser: UserProfile | null;
  externalScope?: ExternalUserScope;
  onClose: () => void;
  onSaveProcesso: (updated: ProcessoItem) => Promise<void> | void;
  onOpenClassicVistoria?: (proc: ProcessoItem) => void;
  onOpenDossiePorProcesso?: (proc: ProcessoItem) => void;
  onEmitirAlvaraDeProcesso?: (proc: ProcessoItem) => Promise<void> | void;
  onInstaurarPasDeProcesso?: (proc: ProcessoItem) => Promise<void> | void;
  onSolicitarLabDeProcesso?: (proc: ProcessoItem) => void;
}

export const SinncProcessoDrawer: React.FC<SinncProcessoDrawerProps> = ({
  processo,
  currentUser,
  externalScope,
  onClose,
  onSaveProcesso,
  onOpenDossiePorProcesso,
  onEmitirAlvaraDeProcesso,
  onInstaurarPasDeProcesso,
  onSolicitarLabDeProcesso,
}) => {
  const [tipoParecer, setTipoParecer] = useState<TipoParecerTecnico>('FAVORÁVEL (DEFERIMENTO)');
  const [novoStatus, setNovoStatus] = useState<ProcessoStatus>(processo?.status || 'EM ANÁLISE');
  const [parecerTexto, setParecerTexto] = useState('');
  const [cumprimentoTexto, setCumprimentoTexto] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [mostrarBaixaEstoque, setMostrarBaixaEstoque] = useState(false);
  const [estoqueItens, setEstoqueItens] = useState<CcpuEstoqueItem[]>(() => getLocalCcpuEstoqueItens());
  const [consumoRows, setConsumoRows] = useState<{ itemId: string; quantidade: string }[]>([]);
  const [baixaResumo, setBaixaResumo] = useState<string | null>(null);

  if (!processo) return null;

  const isExternal = Boolean(externalScope?.isExternal);

  const pastaDisplay = processo.numero_pasta || processo.pasta || '';

  const handleEmitirParecer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parecerTexto.trim()) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const authCode = `VISA-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      const autorNome = currentUser?.nome_completo || 'Coordenação VISA';
      const autorCargo = currentUser?.cargo || 'Auditor Fiscal';
      const autorMat = currentUser?.matricula || 'DVIS';

      let baixaTexto = '';
      if (novoStatus === 'DEFERIDO') {
        const itensParaBaixa = consumoRows
          .map((r) => ({ itemId: r.itemId, quantidade: Number(r.quantidade) }))
          .filter((r) => r.itemId && Number.isFinite(r.quantidade) && r.quantidade > 0);
        if (itensParaBaixa.length > 0) {
          const resultado = await baixarProdutosDemanda(itensParaBaixa, {
            motivo: `Baixa automática ao finalizar demanda ${processo.num_processo || processo.id}`,
            protocolo: processo.num_processo || processo.id,
            responsavel: autorNome,
          });
          setEstoqueItens(resultado.itens);
          const resumoLista = itensParaBaixa
            .map((b) => {
              const found = resultado.itens.find((i) => i.id === b.itemId);
              return found
                ? `${b.quantidade} ${formatarSiglaUnidade(found.unidade_medida || found.unidade)} de ${found.nome}`
                : `${b.quantidade}x ${b.itemId}`;
            })
            .join(', ');
          baixaTexto = ` · Baixa almoxarifado: ${resumoLista}`;
          setBaixaResumo(resumoLista);
          setConsumoRows([]);
          setMostrarBaixaEstoque(false);
        }
      }

      const novoParecer: ParecerTecnicoItem = {
        id: `par-${Date.now()}`,
        autor_nome: autorNome,
        autor_cargo: autorCargo,
        autor_matricula: autorMat,
        autor_email: currentUser?.email,
        data_hora: nowIso,
        tipo_parecer: tipoParecer,
        parecer_texto: `${parecerTexto.trim()}${baixaTexto}`,
        novo_status: novoStatus,
        assinatura_digital: `Assinado digitalmente por ${autorNome} em ${new Date().toLocaleString('pt-BR')}`,
        codigo_autenticacao: authCode,
      };

      const novaTramitacao: TramitacaoItem = {
        id: `tram-${Date.now()}`,
        data_hora: nowIso,
        tipo: 'PARECER_EMITIDO',
        titulo: `Parecer técnico: ${tipoParecer}`,
        descricao: `${parecerTexto.trim()}${baixaTexto}`,
        responsavel_nome: autorNome,
        responsavel_cargo: autorCargo,
        responsavel_matricula: autorMat,
        status_processo_momento: novoStatus,
      };

      // Mantém fiscal_responsavel travado no titular atual (sem retorno para fila do Diretor)
      const updated: ProcessoItem = {
        ...processo,
        status: novoStatus,
        fiscal_responsavel: processo.fiscal_responsavel || autorNome,
        pareceres: [novoParecer, ...(processo.pareceres || [])],
        tramitacoes: [novaTramitacao, ...(processo.tramitacoes || [])],
      };

      await onSaveProcesso(updated);
      setParecerTexto('');
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleEnviarCumprimentoExterno = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cumprimentoTexto.trim()) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const respNome = currentUser?.nome_completo || processo.razao_social || 'Contribuinte';
      const tram: TramitacaoItem = {
        id: `tram-ext-${Date.now()}`,
        data_hora: nowIso,
        tipo: 'CUMPRIMENTO_EXIGENCIA',
        titulo: 'Cumprimento enviado pelo requerente',
        descricao: cumprimentoTexto.trim(),
        responsavel_nome: respNome,
        status_processo_momento: 'EM ANÁLISE',
      };
      const updated: ProcessoItem = {
        ...processo,
        status: 'EM ANÁLISE',
        cumprimento_cidadao: {
          data_envio: nowIso.slice(0, 10),
          responsavel: respNome,
          descricao: cumprimentoTexto.trim(),
          status: 'AGUARDANDO_CONFERENCIA',
        },
        tramitacoes: [tram, ...(processo.tramitacoes || [])],
      };
      await onSaveProcesso(updated);
      setCumprimentoTexto('');
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-[1px] flex justify-end text-left"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white h-full border-l border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Drawer Bar */}
        <div className="px-6 py-4 border-b border-slate-200 bg-[#f8fafc] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
              {pastaDisplay && onOpenDossiePorProcesso && (
                <button
                  type="button"
                  onClick={() => onOpenDossiePorProcesso(processo)}
                  className="px-2 py-0.5 rounded bg-[#e6eef6] text-[#285277] border border-[#c7d9ea] font-semibold hover:bg-[#d8e5f2] cursor-pointer"
                  title="Abrir Dossiê 360° da Pasta"
                >
                  Pasta {pastaDisplay}
                </button>
              )}
              <span>Processo {processo.num_processo || processo.id}</span>
              <span aria-hidden="true">·</span>
              <span>{processo.setor || 'Vigilância Sanitária'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-700">{processo.status}</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-1 truncate">
              {processo.razao_social || processo.nome_fantasia || 'Estabelecimento não informado'}
            </h2>
            {processo.nome_fantasia && processo.nome_fantasia !== processo.razao_social && (
              <p className="text-xs text-slate-500 truncate">{processo.nome_fantasia}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
            title="Fechar painel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Ações Rápidas Integradas na Pasta */}
          <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-slate-200">
            {onOpenDossiePorProcesso && (
              <button
                type="button"
                onClick={() => onOpenDossiePorProcesso(processo)}
                className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Abrir Dossiê da Pasta
              </button>
            )}
            {onSolicitarLabDeProcesso && externalScope?.mode !== 'CIDADAO' && (
              <button
                type="button"
                onClick={() => onSolicitarLabDeProcesso(processo)}
                className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Solicitar Coleta Lab
              </button>
            )}
            {!isExternal && processo.status === 'DEFERIDO' && onEmitirAlvaraDeProcesso && (
              <button
                type="button"
                onClick={() => onEmitirAlvaraDeProcesso(processo)}
                className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium cursor-pointer"
              >
                Emitir / Renovar Alvará na Pasta
              </button>
            )}
            {!isExternal && (processo.status === 'NOTIFICADO' || processo.status === 'PENDENTE DOCS') && !processo.pas && onInstaurarPasDeProcesso && (
              <button
                type="button"
                onClick={() => onInstaurarPasDeProcesso(processo)}
                className="px-3 py-1.5 rounded border border-red-300 bg-red-50 hover:bg-red-100 text-[#DC2626] text-xs font-medium cursor-pointer"
              >
                Instaurar PAS Jurídico
              </button>
            )}
          </div>

          {/* Dados Principais */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-slate-200">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                CNPJ / CPF e Assunto
              </span>
              <p className="text-sm font-mono text-slate-800 tabular-nums">{processo.cnpj_cpf || 'Não informado'}</p>
              <p className="text-xs text-slate-600">{processo.assunto || 'Análise sanitária'}</p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                Localização e Prazo
              </span>
              <p className="text-xs text-slate-800">
                {processo.endereco || 'Endereço não cadastrado'} {processo.bairro ? `· ${processo.bairro}` : ''}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                Protocolo: {formatShortBrDate(processo.data_protocolo)} · Prazo:{' '}
                {formatShortBrDate(processo.prazo_vistoria || processo.venc_1doc || processo.agendado_para)}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5 text-slate-400" />
                Responsável pela Demanda (Travado no Titular)
              </span>
              <p className="text-xs font-medium text-slate-800">
                {processo.fiscal_responsavel || 'Aguardando distribuição'}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Grau de Risco e PAS
              </span>
              <p className="text-xs text-slate-800">
                {processo.grau_risco || 'Classificação padrão'} {processo.pas ? `· PAS ${processo.pas}` : ''}
              </p>
            </div>
          </div>

          {processo.observacoes && (
            <div className="pb-5 border-b border-slate-200 space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-700">Observações registradas</h3>
              <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">{processo.observacoes}</p>
            </div>
          )}

          {/* Novo Parecer / Despacho (Interno) OU Cumprimento de Exigência (Externo) */}
          {!isExternal ? (
            <form onSubmit={handleEmitirParecer} className="space-y-3 pb-5 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-800">Registrar parecer ou despacho técnico</h3>
                {savedNotice && (
                  <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Parecer registrado
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipo de manifestação</label>
                  <select
                    value={tipoParecer}
                    onChange={(e) => setTipoParecer(e.target.value as TipoParecerTecnico)}
                    className="!text-xs !font-medium !py-2 !px-2.5 !rounded-md !border-slate-300"
                  >
                    <option value="FAVORÁVEL (DEFERIMENTO)">Favorável (Deferimento)</option>
                    <option value="FAVORÁVEL COM CONDICIONANTES">Favorável com condicionantes</option>
                    <option value="EXIGÊNCIA / NOTIFICAÇÃO">Exigência / Notificação</option>
                    <option value="VISTORIA AGENDADA">Vistoria agendada</option>
                    <option value="DILIGÊNCIA / REQUISIÇÃO">Diligência / Requisição</option>
                    <option value="DESFAVORÁVEL (INDEFERIMENTO)">Desfavorável (Indeferimento)</option>
                    <option value="DESPACHO ADMINISTRATIVO">Despacho administrativo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Atualizar situação</label>
                  <select
                    value={novoStatus}
                    onChange={(e) => setNovoStatus(e.target.value as ProcessoStatus)}
                    className="!text-xs !font-medium !py-2 !px-2.5 !rounded-md !border-slate-300"
                  >
                    <option value="EM ANÁLISE">Em análise</option>
                    <option value="PENDENTE DOCS">Pendente docs / Exigência</option>
                    <option value="VISTORIA AGENDADA">Vistoria agendada</option>
                    <option value="NOTIFICADO">Notificado</option>
                    <option value="DEFERIDO">Deferido</option>
                    <option value="INDEFERIDO">Indeferido</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Texto técnico</label>
                <textarea
                  rows={3}
                  value={parecerTexto}
                  onChange={(e) => setParecerTexto(e.target.value)}
                  placeholder="Descreva a análise documental, exigências ou conclusão da vistoria..."
                  className="!text-xs !font-normal !py-2 !px-3 !rounded-md !border-slate-300"
                />
              </div>

              {novoStatus === 'DEFERIDO' && (
                <div className="border border-slate-200 rounded-md bg-[#f8fafc] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !mostrarBaixaEstoque;
                      setMostrarBaixaEstoque(next);
                      if (next) {
                        const fresh = getLocalCcpuEstoqueItens();
                        setEstoqueItens(fresh);
                        if (consumoRows.length === 0 && fresh.length > 0) {
                          setConsumoRows([{ itemId: fresh[0].id, quantidade: '1' }]);
                        }
                      }
                    }}
                    className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-slate-700 hover:bg-slate-100/70 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-[#3b6d96]" />
                      <span>Baixa no Almoxarifado CCPU (Produtos / EPIs Consumidos)</span>
                    </span>
                    {mostrarBaixaEstoque ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>

                  {mostrarBaixaEstoque && (
                    <div className="p-3 border-t border-slate-200 bg-white space-y-2">
                      <p className="text-[11px] text-slate-500">
                        Opcional: ao salvar como Deferido, os itens abaixo serão descontados automaticamente do estoque.
                      </p>
                      {consumoRows.map((row, idx) => {
                        const itemInfo = estoqueItens.find((i) => i.id === row.itemId);
                        return (
                          <div key={idx} className="flex items-center gap-2">
                            <select
                              value={row.itemId}
                              onChange={(e) =>
                                setConsumoRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, itemId: e.target.value } : r))
                                )
                              }
                              className="flex-1 !text-xs !py-1.5 !px-2 !rounded-md !border-slate-300"
                            >
                              {estoqueItens.map((it) => (
                                <option key={it.id} value={it.id}>
                                  {it.nome} (Saldo: {it.quantidade_atual} {formatarSiglaUnidade(it.unidade_medida || it.unidade)})
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={row.quantidade}
                              onChange={(e) =>
                                setConsumoRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, quantidade: e.target.value } : r))
                                )
                              }
                              placeholder="Qtd"
                              className="w-24 !text-xs !py-1.5 !px-2 !rounded-md !border-slate-300 text-right tabular-nums"
                            />
                            <span className="text-[11px] text-slate-500 w-7 shrink-0">
                              {itemInfo ? formatarSiglaUnidade(itemInfo.unidade_medida || itemInfo.unidade) : 'un'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setConsumoRows((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              title="Remover linha"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() =>
                          setConsumoRows((prev) => [
                            ...prev,
                            { itemId: estoqueItens[0]?.id || '', quantidade: '1' },
                          ])
                        }
                        className="text-[11px] font-medium text-[#3b6d96] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Adicionar produto / EPI consumido</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {baixaResumo && (
                <div className="px-3 py-2 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
                  Baixa automática registrada no almoxarifado: {baixaResumo}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving || !parecerTexto.trim()}
                  className="px-4 py-2 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{saving ? 'Salvando...' : 'Salvar parecer'}</span>
                </button>
              </div>
            </form>
          ) : (
            (processo.status === 'NOTIFICADO' || processo.status === 'PENDENTE DOCS') && (
              <form onSubmit={handleEnviarCumprimentoExterno} className="space-y-3 pb-5 border-b border-slate-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-800">Responder Exigência / Enviar Cumprimento ao Fiscal</h3>
                  {savedNotice && (
                    <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Enviado ao fiscal
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={cumprimentoTexto}
                  onChange={(e) => setCumprimentoTexto(e.target.value)}
                  placeholder="Informe as adequações providenciadas para conferência do fiscal responsável..."
                  className="!text-xs !font-normal !py-2 !px-3 !rounded-md !border-slate-300"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving || !cumprimentoTexto.trim()}
                    className="px-4 py-2 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{saving ? 'Enviando...' : 'Enviar Cumprimento'}</span>
                  </button>
                </div>
              </form>
            )
          )}

          {/* Histórico de Pareceres e Tramitações */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-800">
              Histórico do processo ({(processo.pareceres?.length || 0) + (processo.tramitacoes?.length || 0)})
            </h3>

            {(!processo.pareceres || processo.pareceres.length === 0) &&
            (!processo.tramitacoes || processo.tramitacoes.length === 0) ? (
              <p className="text-xs text-slate-500">Nenhuma tramitação ou parecer anterior registrado.</p>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-[#fafbfc]">
                {(processo.pareceres || []).map((par) => (
                  <div key={par.id} className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800">{par.tipo_parecer}</span>
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatShortBrDate(par.data_hora)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{par.parecer_texto}</p>
                    <p className="text-[11px] text-slate-400">
                      {par.autor_nome} · {par.codigo_autenticacao}
                    </p>
                  </div>
                ))}
                {(processo.tramitacoes || []).map((tr) => (
                  <div key={tr.id} className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800">{tr.titulo}</span>
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatShortBrDate(tr.data_hora)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{tr.descricao}</p>
                    <p className="text-[11px] text-slate-400">{tr.responsavel_nome}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
