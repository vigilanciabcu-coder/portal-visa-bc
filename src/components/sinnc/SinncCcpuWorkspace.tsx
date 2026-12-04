import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Download,
  HardHat,
  History,
  Lock,
  Package,
  PawPrint,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  CcpuAnimalCondicao,
  CcpuAnimalDestinacao,
  CcpuAnimalRecolhidoItem,
  CcpuEstoqueCategoria,
  CcpuEstoqueItem,
  CcpuEstoqueMovimentacao,
  CcpuEstoqueUnidade,
  CcpuOcorrenciaItem,
  TipoPragaCcpu,
  UserProfile,
  getUserAlmoxarifadoScope,
  userHasAccessToAlmoxarifado,
} from '../../types';
import {
  adicionarNovoProdutoEstoque,
  adicionarSetorAlmoxarifado,
  atualizarParametrosItemEstoque,
  baixarEstoquePorOcorrencia,
  baixarProdutosDemanda,
  fetchCcpuEstoque,
  formatarSiglaUnidade,
  getAlmoxarifadoSetoresDisponiveis,
  getCcpuEstoqueAlertsSummary,
  getCcpuEstoqueItemAlerts,
  getLocalCcpuEstoqueItens,
  getLocalCcpuEstoqueMovs,
  normalizeSetorAlmoxarifado,
  registrarMovimentacaoEstoque,
  removerProdutoCustomEstoque,
} from '../../lib/ccpuEstoqueService';
import {
  fetchCcpuOcorrencias,
  getLocalCcpuOcorrencias,
  saveCcpuOcorrencia,
} from '../../lib/ccpuOcorrenciasService';
import {
  DESTINACOES_ANIMAIS_CCPU,
  atualizarDestinacaoAnimal,
  criarRegistroAnimalDeOcorrencia,
  deleteAnimalRecolhido,
  fetchAnimaisRecolhidos,
  gerarProtocoloAnimalRecolhido,
  getDestinacaoLabel,
  getStatusResultantePorDestinacao,
  loadLocalAnimaisRecolhidos,
  saveAnimalRecolhido,
} from '../../lib/ccpuAnimaisService';
import { BAIRROS_BC_ALFABETICO } from '../../data/ccpuAnimaisData';
import { CcpuNovaOcorrenciaModal } from '../ccpu/CcpuNovaOcorrenciaModal';
import { CcpuRelatorioOficialModal } from '../ccpu/CcpuRelatorioOficialModal';
import { formatShortBrDate } from './sinncTypes';

export type SinncCcpuSubTab = 'ocorrencias' | 'animais' | 'almoxarifado';

interface SinncCcpuWorkspaceProps {
  currentUser: UserProfile | null;
  initialSubTab?: SinncCcpuSubTab;
  onRefreshState: () => void;
  onNavigateClassic: (view: string) => void;
  compactDensity: boolean;
}

const CATEGORIA_LABELS: Record<CcpuEstoqueCategoria, string> = {
  ISCA_RATICIDA: 'Isca / Raticida',
  INSUMO_QUIMICO: 'Insumo Químico',
  LARVICIDA: 'Larvicida',
  EPI: 'EPI',
  EQUIPAMENTO_CAMPO: 'Equip. de Campo',
  OUTROS: 'Outros Produtos',
};

const EPI_PRESETS: Array<{
  nome: string;
  categoria: CcpuEstoqueCategoria;
  unidade: CcpuEstoqueUnidade;
  minimo: number;
  ca: string;
}> = [
  { nome: 'Luva Nitrílica Química', categoria: 'EPI', unidade: 'par', minimo: 20, ca: 'CA 38.412' },
  { nome: 'Máscara Respirador PFF2 / N95', categoria: 'EPI', unidade: 'unidade', minimo: 30, ca: 'CA 41.509' },
  { nome: 'Óculos de Proteção Ampla Visão', categoria: 'EPI', unidade: 'unidade', minimo: 10, ca: 'CA 35.200' },
  { nome: 'Bota de Segurança PVC Cano Longo', categoria: 'EPI', unidade: 'par', minimo: 6, ca: 'CA 37.901' },
  { nome: 'Avental Impermeável de Segurança', categoria: 'EPI', unidade: 'unidade', minimo: 8, ca: 'CA 39.110' },
  { nome: 'Pinça Entomológica / Lanterna UV', categoria: 'EQUIPAMENTO_CAMPO', unidade: 'unidade', minimo: 4, ca: '' },
];

const ESPECIES_ANIMAIS_OPCOES: Array<{ id: TipoPragaCcpu; label: string }> = [
  { id: 'ESCORPIAO', label: 'Escorpião' },
  { id: 'CAO', label: 'Cão' },
  { id: 'FELINO', label: 'Gato / Felino' },
  { id: 'MORCEGO', label: 'Morcego' },
  { id: 'EQUINO', label: 'Equino / Cavalo' },
  { id: 'BOVINO', label: 'Bovino' },
  { id: 'SUINO', label: 'Suíno' },
  { id: 'AVE', label: 'Ave / Silvestre' },
  { id: 'POMBO', label: 'Pombo' },
  { id: 'ROEDOR', label: 'Roedor' },
  { id: 'ARANHA', label: 'Aranha' },
  { id: 'CARAMUJO_AFRICANO', label: 'Caramujo Africano' },
  { id: 'OUTROS', label: 'Outro Animal' },
];

export const SinncCcpuWorkspace: React.FC<SinncCcpuWorkspaceProps> = ({
  currentUser,
  initialSubTab = 'ocorrencias',
  onRefreshState,
  onNavigateClassic: _onNavigateClassic,
  compactDensity,
}) => {
  const canAccessAlmoxarifado = userHasAccessToAlmoxarifado(currentUser);
  const almoxScope = useMemo(() => getUserAlmoxarifadoScope(currentUser), [currentUser]);
  const responsavelNome = currentUser
    ? `${currentUser.nome_completo}${currentUser.matricula ? ` (Mat. ${currentUser.matricula})` : ''}`
    : 'Servidor CCPU';

  const [subTab, setSubTab] = useState<SinncCcpuSubTab>(initialSubTab);
  const [ocorrencias, setOcorrencias] = useState<CcpuOcorrenciaItem[]>(() => getLocalCcpuOcorrencias());
  const [estoque, setEstoque] = useState<CcpuEstoqueItem[]>(() => getLocalCcpuEstoqueItens());
  const [movimentacoes, setMovimentacoes] = useState<CcpuEstoqueMovimentacao[]>(() =>
    getLocalCcpuEstoqueMovs()
  );
  const [animais, setAnimais] = useState<CcpuAnimalRecolhidoItem[]>(() => loadLocalAnimaisRecolhidos());

  const [query, setQuery] = useState('');
  const [pragaFilter, setPragaFilter] = useState('TODOS');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modais originais CCPU
  const [modalNovaAberta, setModalNovaAberta] = useState(false);
  const [relatorioOcorrencia, setRelatorioOcorrencia] = useState<CcpuOcorrenciaItem | null>(null);

  // Modal Finalizar Demanda (com baixa automática no estoque + vínculo animal)
  const [finalizarOcorrencia, setFinalizarOcorrencia] = useState<CcpuOcorrenciaItem | null>(null);
  const [finStatus, setFinStatus] = useState<'CONCLUIDO' | 'BLOQUEIO_REALIZADO'>('CONCLUIDO');
  const [finMedidas, setFinMedidas] = useState('');
  const [finLinhasConsumo, setFinLinhasConsumo] = useState<Array<{ itemId: string; quantidade: string }>>([
    { itemId: '', quantidade: '' },
  ]);
  const [finRecolheuAnimal, setFinRecolheuAnimal] = useState(false);
  const [finAnimalDestinacao, setFinAnimalDestinacao] = useState<CcpuAnimalDestinacao>('EM_OBSERVACAO');
  const [finAnimalDestinoLocal, setFinAnimalDestinoLocal] = useState('');
  const [finalizando, setFinalizando] = useState(false);

  // Filtros, Setores e Modais do Almoxarifado (Acesso Restrito por Setor / Controle Completo)
  const [setorAlmoxFilter, setSetorAlmoxFilter] = useState<string>(() =>
    almoxScope.hasFullControl ? 'TODOS' : almoxScope.allowedSetor || 'CCPU'
  );
  const [criandoSetor, setCriandoSetor] = useState(false);
  const [novoSetorNome, setNovoSetorNome] = useState('');
  const [catAlmoxFilter, setCatAlmoxFilter] = useState<'TODAS' | CcpuEstoqueCategoria>('TODAS');
  const [almoxAlertFilter, setAlmoxAlertFilter] = useState<'TODOS' | 'COM_ALERTA' | 'VENCIMENTO' | 'QUANTIDADE'>('TODOS');
  const [modalNovoProduto, setModalNovoProduto] = useState(false);
  const [prodNome, setProdNome] = useState('');
  const [prodCat, setProdCat] = useState<CcpuEstoqueCategoria>('INSUMO_QUIMICO');
  const [prodSetor, setProdSetor] = useState<string>(() => almoxScope.allowedSetor || 'CCPU');
  const [prodNovoSetorCustom, setProdNovoSetorCustom] = useState('');
  const [prodUnidade, setProdUnidade] = useState<CcpuEstoqueUnidade>('unidade');
  const [prodQtdInicial, setProdQtdInicial] = useState('0');
  const [prodMinimo, setProdMinimo] = useState('10');
  const [prodCa, setProdCa] = useState('');
  const [prodLote, setProdLote] = useState('');
  const [prodValidade, setProdValidade] = useState('');
  const [prodObs, setProdObs] = useState('');

  // Modal Editar Parâmetros (Setor, Estoque Mínimo, Lote, Validade, CA)
  const [editParamsModal, setEditParamsModal] = useState<CcpuEstoqueItem | null>(null);
  const [editSetor, setEditSetor] = useState('CCPU');
  const [editMinimo, setEditMinimo] = useState('');
  const [editLote, setEditLote] = useState('');
  const [editValidade, setEditValidade] = useState('');
  const [editCa, setEditCa] = useState('');
  const [editObs, setEditObs] = useState('');

  // Modal Movimentação Estoque (Entrada / Saída / Ajuste)
  const [movModal, setMovModal] = useState<{
    item: CcpuEstoqueItem;
    tipo: 'ENTRADA' | 'SAIDA' | 'AJUSTE';
  } | null>(null);
  const [movQtd, setMovQtd] = useState('');
  const [movMotivo, setMovMotivo] = useState('');
  const [movLote, setMovLote] = useState('');
  const [movValidade, setMovValidade] = useState('');

  // Controle de Animais Recolhidos (Filtros + Cadastro + Destinação)
  const [animalEspecieFilter, setAnimalEspecieFilter] = useState('TODOS');
  const [animalStatusFilter, setAnimalStatusFilter] = useState('TODOS');
  const [modalNovoAnimal, setModalNovoAnimal] = useState(false);
  const [aniTipo, setAniTipo] = useState<TipoPragaCcpu>('ESCORPIAO');
  const [aniEspecieDesc, setAniEspecieDesc] = useState('Escorpião-amarelo (Tityus serrulatus)');
  const [aniQtd, setAniQtd] = useState('1');
  const [aniCondicao, setAniCondicao] = useState<CcpuAnimalCondicao>('VIVO');
  const [aniIdent, setAniIdent] = useState('');
  const [aniBairro, setAniBairro] = useState('CENTRO');
  const [aniEndereco, setAniEndereco] = useState('');
  const [aniLocal, setAniLocal] = useState('');
  const [aniDestinacao, setAniDestinacao] = useState<CcpuAnimalDestinacao>('EM_OBSERVACAO');
  const [aniLocalDestino, setAniLocalDestino] = useState('');
  const [aniObs, setAniObs] = useState('');
  const [destModalAnimal, setDestModalAnimal] = useState<CcpuAnimalRecolhidoItem | null>(null);
  const [destNova, setDestNova] = useState<CcpuAnimalDestinacao>('LACEN_EXAME');
  const [destLocal, setDestLocal] = useState('');
  const [destObs, setDestObs] = useState('');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (almoxScope.hasFullControl) {
      setSetorAlmoxFilter((prev) => prev || 'TODOS');
      setProdSetor('CCPU');
    } else {
      const target = almoxScope.allowedSetor || 'CCPU';
      setSetorAlmoxFilter(target);
      setProdSetor(target);
    }
  }, [almoxScope]);

  useEffect(() => {
    void fetchCcpuOcorrencias().then((res) => setOcorrencias(res.ocorrencias));
    void fetchCcpuEstoque().then((res) => {
      setEstoque(res.itens);
      setMovimentacoes(res.movimentacoes);
    });
    void fetchAnimaisRecolhidos().then(setAnimais);

    const onEstoqueSync = () => {
      setEstoque(getLocalCcpuEstoqueItens());
      setMovimentacoes(getLocalCcpuEstoqueMovs());
    };
    const onAnimaisSync = () => setAnimais(loadLocalAnimaisRecolhidos());

    window.addEventListener('visa_ccpu_estoque_updated', onEstoqueSync);
    window.addEventListener('visa_ccpu_animais_updated', onAnimaisSync);
    return () => {
      window.removeEventListener('visa_ccpu_estoque_updated', onEstoqueSync);
      window.removeEventListener('visa_ccpu_animais_updated', onAnimaisSync);
    };
  }, []);

  const rowPad = compactDensity ? 'py-2 px-3' : 'py-2.5 px-3.5';
  const q = query.trim().toLowerCase();

  // Salvar nova ocorrência CCPU
  const handleSaveNova = async (nova: CcpuOcorrenciaItem) => {
    const temInsumos = Boolean(nova.insumosUtilizados && nova.insumosUtilizados.length > 0);
    const enriched: CcpuOcorrenciaItem = {
      ...nova,
      estoqueBaixado: temInsumos,
    };
    setOcorrencias((prev) => [enriched, ...prev]);
    setModalNovaAberta(false);
    setRelatorioOcorrencia(enriched);
    await saveCcpuOcorrencia(enriched);

    if (temInsumos) {
      await baixarEstoquePorOcorrencia(enriched, enriched.servidorResponsavel);
      setEstoque(getLocalCcpuEstoqueItens());
      setMovimentacoes(getLocalCcpuEstoqueMovs());
    }

    if (
      enriched.quantidade > 0 &&
      (enriched.statusEspecime === 'VIVO' ||
        enriched.statusEspecime === 'MORTO' ||
        enriched.statusEspecime === 'AMBOS')
    ) {
      const regAnimal = criarRegistroAnimalDeOcorrencia(enriched, 'EM_OBSERVACAO');
      const updatedAnimais = await saveAnimalRecolhido(regAnimal);
      setAnimais(updatedAnimais);
    }

    onRefreshState();
  };

  // Abrir modal de finalização de demanda
  const openFinalizarModal = (oc: CcpuOcorrenciaItem) => {
    setFinalizarOcorrencia(oc);
    setFinStatus('CONCLUIDO');
    setFinMedidas(oc.medidasAdotadas || 'Atendimento concluído em campo com controle sanitário efetuado.');
    setFinLinhasConsumo([{ itemId: estoque[0]?.id || '', quantidade: '' }]);
    setFinRecolheuAnimal(false);
    setFinAnimalDestinacao('EM_OBSERVACAO');
    setFinAnimalDestinoLocal('');
  };

  // Finalizar demanda + baixar estoque dos produtos consumidos
  const handleConfirmarFinalizacao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finalizarOcorrencia) return;
    setFinalizando(true);
    try {
      const itensConsumidos = finLinhasConsumo
        .map((l) => ({
          itemId: l.itemId,
          quantidade: parseFloat((l.quantidade || '0').replace(',', '.')),
        }))
        .filter((l) => l.itemId && !isNaN(l.quantidade) && l.quantidade > 0);

      let resumoBaixa = '';
      if (itensConsumidos.length > 0) {
        const baixaRes = await baixarProdutosDemanda(itensConsumidos, {
          motivo: `Finalização demanda ${finalizarOcorrencia.protocolo} (${finalizarOcorrencia.bairro})`,
          protocolo: finalizarOcorrencia.protocolo,
          ocorrenciaId: finalizarOcorrencia.id,
          responsavel: responsavelNome,
        });
        resumoBaixa = baixaRes.resumoTexto;
        setEstoque(baixaRes.itens);
        setMovimentacoes(baixaRes.movimentacoes);
      }

      const updatedOc: CcpuOcorrenciaItem = {
        ...finalizarOcorrencia,
        statusOcorrencia: finStatus,
        medidasAdotadas: [
          finMedidas.trim(),
          resumoBaixa ? `Baixa automática almoxarifado: ${resumoBaixa}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        estoqueBaixado: finalizarOcorrencia.estoqueBaixado || itensConsumidos.length > 0,
        dataFinalizacao: new Date().toISOString(),
        finalizadoPor: responsavelNome,
      };

      await saveCcpuOcorrencia(updatedOc);
      setOcorrencias((prev) => prev.map((o) => (o.id === updatedOc.id ? updatedOc : o)));

      if (finRecolheuAnimal) {
        const reg = criarRegistroAnimalDeOcorrencia(
          updatedOc,
          finAnimalDestinacao,
          finAnimalDestinoLocal
        );
        const nextAni = await saveAnimalRecolhido(reg);
        setAnimais(nextAni);
      }

      setFinalizarOcorrencia(null);
      setFeedback(
        resumoBaixa
          ? `Demanda ${updatedOc.protocolo} finalizada (${finStatus}) com baixa automática no estoque: ${resumoBaixa}.`
          : `Demanda ${updatedOc.protocolo} finalizada com status ${finStatus}.`
      );
      onRefreshState();
    } finally {
      setFinalizando(false);
    }
  };

  const abrirModalNovoProduto = () => {
    const setorInicial = almoxScope.hasFullControl
      ? setorAlmoxFilter !== 'TODOS'
        ? setorAlmoxFilter
        : 'CCPU'
      : almoxScope.allowedSetor || 'CCPU';
    setProdSetor(setorInicial);
    setProdNovoSetorCustom('');
    setModalNovoProduto(true);
  };

  const handleCriarNovoSetorInline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!almoxScope.hasFullControl || !novoSetorNome.trim()) return;
    const norm = normalizeSetorAlmoxarifado(novoSetorNome);
    await adicionarSetorAlmoxarifado(norm);
    setSetorAlmoxFilter(norm);
    setNovoSetorNome('');
    setCriandoSetor(false);
    setFeedback(`Setor "${norm}" adicionado ao Almoxarifado.`);
  };

  // Cadastrar novo produto ou EPI no Almoxarifado
  const handleCriarProduto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAccessAlmoxarifado || !prodNome.trim()) return;
    let setorEscolhido = almoxScope.hasFullControl
      ? prodSetor === '__NOVO__'
        ? normalizeSetorAlmoxarifado(prodNovoSetorCustom)
        : normalizeSetorAlmoxarifado(prodSetor)
      : normalizeSetorAlmoxarifado(almoxScope.allowedSetor || 'CCPU');
    if (!setorEscolhido) setorEscolhido = 'CCPU';
    await adicionarSetorAlmoxarifado(setorEscolhido);

    const res = await adicionarNovoProdutoEstoque({
      nome: prodNome.trim(),
      categoria: prodCat,
      setor: setorEscolhido,
      unidade: prodUnidade,
      quantidade_inicial: parseFloat((prodQtdInicial || '0').replace(',', '.')) || 0,
      estoque_minimo: parseFloat((prodMinimo || '0').replace(',', '.')) || 0,
      lote_atual: prodLote,
      validade_lote: prodValidade,
      codigo_ca: prodCa,
      observacoes: prodObs,
      responsavel: responsavelNome,
    });
    setEstoque(res.itens);
    setMovimentacoes(res.movimentacoes);
    setModalNovoProduto(false);
    setProdNome('');
    setProdQtdInicial('0');
    setProdMinimo('10');
    setProdCa('');
    setProdLote('');
    setProdValidade('');
    setProdObs('');
    setProdNovoSetorCustom('');
    setFeedback(`Produto "${res.item?.nome}" adicionado ao setor ${setorEscolhido} do Almoxarifado.`);
  };

  const handleConfirmarMovimentacao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAccessAlmoxarifado || !movModal) return;
    const qtd = parseFloat((movQtd || '0').replace(',', '.'));
    if (isNaN(qtd) || qtd < 0 || (movModal.tipo !== 'AJUSTE' && qtd <= 0)) {
      return;
    }
    const res = await registrarMovimentacaoEstoque({
      itemId: movModal.item.id,
      tipo: movModal.tipo,
      quantidade: qtd,
      motivo:
        movMotivo.trim() ||
        (movModal.tipo === 'ENTRADA'
          ? 'Entrada no Almoxarifado'
          : movModal.tipo === 'SAIDA'
          ? 'Retirada autorizada do Almoxarifado'
          : 'Ajuste de inventário'),
      lote: movLote || undefined,
      validadeLote: movValidade || undefined,
      responsavel: responsavelNome,
    });
    setEstoque(res.itens);
    setMovimentacoes(res.movimentacoes);
    setMovModal(null);
    setFeedback(`Movimentação (${movModal.tipo}) registrada para ${movModal.item.nome}.`);
  };

  const handleConfirmarEditarParametros = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAccessAlmoxarifado || !editParamsModal) return;
    const minVal = parseFloat((editMinimo || '0').replace(',', '.'));
    const nextSetor = almoxScope.hasFullControl
      ? normalizeSetorAlmoxarifado(editSetor)
      : normalizeSetorAlmoxarifado(editParamsModal.setor || almoxScope.allowedSetor || 'CCPU');
    if (almoxScope.hasFullControl) {
      await adicionarSetorAlmoxarifado(nextSetor);
    }
    const res = await atualizarParametrosItemEstoque({
      itemId: editParamsModal.id,
      setor: nextSetor,
      estoque_minimo: isNaN(minVal) ? 0 : Math.max(0, minVal),
      lote_atual: editLote,
      validade_lote: editValidade,
      codigo_ca: editCa,
      observacoes: editObs,
      responsavel: responsavelNome,
    });
    setEstoque(res.itens);
    setEditParamsModal(null);
    setFeedback(`Parâmetros e setor atualizados para "${editParamsModal.nome}".`);
  };

  // Registrar novo animal recolhido
  const handleSalvarNovoAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    const novo: CcpuAnimalRecolhidoItem = {
      id: `ani-${Date.now()}`,
      protocolo: gerarProtocoloAnimalRecolhido(),
      dataHora: new Date().toISOString().slice(0, 16),
      tipoAnimal: aniTipo,
      especieDescricao: aniEspecieDesc.trim() || String(aniTipo),
      quantidade: Math.max(1, parseInt(aniQtd, 10) || 1),
      condicao: aniCondicao,
      identificacao: aniIdent.trim() || undefined,
      bairro: aniBairro,
      endereco: aniEndereco.trim() || 'Via pública',
      localRecolhimento: aniLocal.trim() || undefined,
      destinacao: aniDestinacao,
      localDestino: aniLocalDestino.trim() || undefined,
      responsavel: responsavelNome,
      status: getStatusResultantePorDestinacao(aniDestinacao),
      observacoes: aniObs.trim(),
      createdAt: new Date().toISOString(),
    };
    const next = await saveAnimalRecolhido(novo);
    setAnimais(next);
    setModalNovoAnimal(false);
    setAniIdent('');
    setAniEndereco('');
    setAniLocal('');
    setAniLocalDestino('');
    setAniObs('');
    setFeedback(`Animal recolhido (${novo.protocolo}) registrado no controle CCPU.`);
  };

  const handleSalvarDestinacaoAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destModalAnimal) return;
    const next = await atualizarDestinacaoAnimal(
      destModalAnimal.id,
      destNova,
      destLocal,
      destObs
    );
    setAnimais(next);
    setDestModalAnimal(null);
    setFeedback(`Destinação do registro ${destModalAnimal.protocolo} atualizada.`);
  };

  const handleBaixarFichaAnimalHtml = (ani: CcpuAnimalRecolhidoItem) => {
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Ficha de Recolhimento Animal - ${ani.protocolo}</title><style>body{font-family:system-ui,-apple-system,sans-serif;color:#1e293b;margin:32px;line-height:1.5}h1{font-size:18px;margin:0 0 6px}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#f1f5f9;width:220px}</style></head><body><h1>Ficha de Controle e Destinação de Animal Recolhido — CCPU / VISA BC</h1><p style="font-size:12px;color:#475569">Protocolo: <strong>${ani.protocolo}</strong>${ani.ocorrencia_protocolo ? ` · Ocorrência CCPU: ${ani.ocorrencia_protocolo}` : ''}</p><table><tr><th>Espécie / Animal</th><td>${ani.especieDescricao} (${ani.tipoAnimal})</td></tr><tr><th>Quantidade / Condição</th><td>${ani.quantidade} exemplar(es) · ${ani.condicao}</td></tr><tr><th>Identificação / Lacre / Microchip</th><td>${ani.identificacao || '—'}</td></tr><tr><th>Local do Recolhimento</th><td>${ani.endereco} · Bairro ${ani.bairro} ${ani.localRecolhimento ? `(${ani.localRecolhimento})` : ''}</td></tr><tr><th>Data / Responsável</th><td>${formatShortBrDate(ani.dataHora)} · ${ani.responsavel}</td></tr><tr><th>Destinação Atual</th><td>${getDestinacaoLabel(ani.destinacao)} ${ani.localDestino ? `(${ani.localDestino})` : ''}</td></tr><tr><th>Status de Custódia</th><td>${ani.status}</td></tr><tr><th>Observações</th><td>${ani.observacoes || 'Sem observações adicionais.'}</td></tr></table></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ficha_animal_${ani.protocolo}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Listas filtradas
  const ocorrenciasFiltradas = useMemo(() => {
    return ocorrencias.filter((o) => {
      if (pragaFilter === 'NOTIFICADAS') {
        if (!o.notificacaoEmitida) return false;
      } else if (pragaFilter !== 'TODOS' && o.tipoPraga !== pragaFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (o.protocolo || '').toLowerCase().includes(q) ||
        (o.bairro || '').toLowerCase().includes(q) ||
        (o.endereco || '').toLowerCase().includes(q) ||
        (o.subtipoEspecie || '').toLowerCase().includes(q) ||
        (o.servidorResponsavel || '').toLowerCase().includes(q)
      );
    });
  }, [ocorrencias, pragaFilter, q]);

  const estoqueEscopo = useMemo(() => {
    if (almoxScope.hasFullControl) return estoque;
    const alvo = normalizeSetorAlmoxarifado(almoxScope.allowedSetor || 'CCPU');
    return estoque.filter((item) => normalizeSetorAlmoxarifado(item.setor) === alvo);
  }, [estoque, almoxScope]);

  const setoresDisponiveis = useMemo(() => {
    const lista = getAlmoxarifadoSetoresDisponiveis(estoque);
    if (!almoxScope.hasFullControl && almoxScope.allowedSetor) {
      const alvo = normalizeSetorAlmoxarifado(almoxScope.allowedSetor);
      return lista.includes(alvo) ? [alvo] : [alvo];
    }
    return lista;
  }, [estoque, almoxScope]);

  const estoquePorSetor = useMemo(() => {
    if (!almoxScope.hasFullControl) return estoqueEscopo;
    if (setorAlmoxFilter === 'TODOS') return estoqueEscopo;
    const alvo = normalizeSetorAlmoxarifado(setorAlmoxFilter);
    return estoqueEscopo.filter((item) => normalizeSetorAlmoxarifado(item.setor) === alvo);
  }, [estoqueEscopo, almoxScope.hasFullControl, setorAlmoxFilter]);

  const alertsSummary = useMemo(() => getCcpuEstoqueAlertsSummary(estoquePorSetor), [estoquePorSetor]);

  const estoqueFiltrado = useMemo(() => {
    return estoquePorSetor.filter((item) => {
      if (catAlmoxFilter !== 'TODAS' && item.categoria !== catAlmoxFilter) return false;
      if (almoxAlertFilter !== 'TODOS') {
        const st = getCcpuEstoqueItemAlerts(item);
        if (almoxAlertFilter === 'COM_ALERTA' && !st.hasAnyAlert) return false;
        if (almoxAlertFilter === 'VENCIMENTO' && !st.hasExpiryAlert) return false;
        if (almoxAlertFilter === 'QUANTIDADE' && !st.hasQtyAlert) return false;
      }
      if (!q) return true;
      return (
        item.nome.toLowerCase().includes(q) ||
        normalizeSetorAlmoxarifado(item.setor).toLowerCase().includes(q) ||
        (item.lote_atual || '').toLowerCase().includes(q) ||
        (item.codigo_ca || '').toLowerCase().includes(q) ||
        (item.observacoes || '').toLowerCase().includes(q)
      );
    });
  }, [estoquePorSetor, catAlmoxFilter, almoxAlertFilter, q]);

  const itemSetorById = useMemo(() => {
    const map = new Map<string, string>();
    estoque.forEach((it) => map.set(it.id, normalizeSetorAlmoxarifado(it.setor)));
    return map;
  }, [estoque]);

  const movimentacoesFiltradas = useMemo(() => {
    return movimentacoes.filter((m) => {
      const s = normalizeSetorAlmoxarifado(m.setor || itemSetorById.get(m.item_id) || 'CCPU');
      if (!almoxScope.hasFullControl) {
        return s === normalizeSetorAlmoxarifado(almoxScope.allowedSetor || 'CCPU');
      }
      if (setorAlmoxFilter !== 'TODOS') {
        return s === normalizeSetorAlmoxarifado(setorAlmoxFilter);
      }
      return true;
    });
  }, [movimentacoes, itemSetorById, almoxScope, setorAlmoxFilter]);

  const animaisFiltrados = useMemo(() => {
    return animais.filter((a) => {
      if (animalEspecieFilter !== 'TODOS' && a.tipoAnimal !== animalEspecieFilter) return false;
      if (animalStatusFilter !== 'TODOS' && a.status !== animalStatusFilter) return false;
      if (!q) return true;
      return (
        a.protocolo.toLowerCase().includes(q) ||
        a.especieDescricao.toLowerCase().includes(q) ||
        a.bairro.toLowerCase().includes(q) ||
        a.endereco.toLowerCase().includes(q) ||
        (a.identificacao || '').toLowerCase().includes(q) ||
        (a.ocorrencia_protocolo || '').toLowerCase().includes(q)
      );
    });
  }, [animais, animalEspecieFilter, animalStatusFilter, q]);

  // Ocorrências que coletaram animais mas ainda não estão no controle detalhado
  const ocorrenciasPendentesVinculoAnimal = useMemo(() => {
    const trackedOcIds = new Set(animais.map((a) => a.ocorrencia_id).filter(Boolean));
    return ocorrencias.filter(
      (o) =>
        !trackedOcIds.has(o.id) &&
        Number(o.quantidade) > 0 &&
        (o.statusEspecime === 'VIVO' || o.statusEspecime === 'MORTO' || o.statusEspecime === 'AMBOS')
    );
  }, [ocorrencias, animais]);

  const totalEspecimesOcorrencias = useMemo(
    () => ocorrencias.reduce((acc, o) => acc + (Number(o.quantidade) || 0), 0),
    [ocorrencias]
  );
  const emAbertoCount = useMemo(
    () =>
      ocorrencias.filter(
        (o) => o.statusOcorrencia !== 'CONCLUIDO' && o.statusOcorrencia !== 'BLOQUEIO_REALIZADO'
      ).length,
    [ocorrencias]
  );
  const epiCount = useMemo(() => estoquePorSetor.filter((i) => i.categoria === 'EPI').length, [estoquePorSetor]);
  const totalAnimaisRecolhidos = useMemo(
    () => animais.reduce((acc, a) => acc + (Number(a.quantidade) || 0), 0),
    [animais]
  );

  return (
    <div className="space-y-5 text-left">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
        <div>
          <h1 className="text-[17px] font-semibold text-slate-800 tracking-tight">
            {subTab === 'almoxarifado'
              ? 'Almoxarifado'
              : 'CCPU · Centro de Controle de Pragas Urbanas & Animais'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {subTab === 'almoxarifado'
              ? almoxScope.hasFullControl
                ? 'Controle completo de insumos, materiais e EPIs segmentado por setor'
                : `Controle de insumos, materiais e EPIs do setor ${almoxScope.allowedSetor}`
              : 'Ocorrências com baixa automática ao finalizar, controle de animais recolhidos e almoxarifado por setor'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {subTab === 'animais' ? (
            <button
              type="button"
              onClick={() => setModalNovoAnimal(true)}
              className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar Animal Recolhido</span>
            </button>
          ) : subTab === 'almoxarifado' && canAccessAlmoxarifado ? (
            <button
              type="button"
              onClick={abrirModalNovoProduto}
              className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Produto / EPI</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setModalNovaAberta(true)}
              className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Ocorrência CCPU</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="px-3.5 py-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:underline text-[11px] cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* KPIs CCPU */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Ocorrências registradas',
            value: ocorrencias.length,
            sub: `${emAbertoCount} demanda(s) em aberto`,
          },
          {
            label: 'Animais recolhidos (controle)',
            value: totalAnimaisRecolhidos || totalEspecimesOcorrencias,
            sub: `${animais.filter((a) => a.status === 'RECOLHIDO_EM_GUARDA').length} em guarda/observação`,
          },
          {
            label:
              almoxScope.hasFullControl && setorAlmoxFilter === 'TODOS'
                ? 'Produtos & EPIs no Almoxarifado'
                : `Itens no Setor (${almoxScope.hasFullControl ? setorAlmoxFilter : almoxScope.allowedSetor || 'CCPU'})`,
            value: canAccessAlmoxarifado ? estoquePorSetor.length : 'Restrito',
            sub: canAccessAlmoxarifado
              ? `${epiCount} EPI(s) · ${almoxScope.hasFullControl ? 'Controle Completo' : 'Acesso Setorial'}`
              : 'Acesso exclusivo por Setor / Diretoria',
          },
          {
            label: 'Alertas de Estoque & Validade',
            value: canAccessAlmoxarifado ? alertsSummary.totalAlertasUnicos : '—',
            sub: canAccessAlmoxarifado
              ? `${alertsSummary.vencidos.length + alertsSummary.vencendoEmBreve.length} validade · ${alertsSummary.zerados.length + alertsSummary.abaixoMinimo.length} qtd. mínima`
              : 'Visível apenas aos autorizados',
            danger: canAccessAlmoxarifado && alertsSummary.criticosCount > 0,
            warning: canAccessAlmoxarifado && alertsSummary.criticosCount === 0 && alertsSummary.totalAlertasUnicos > 0,
          },
        ].map((k) => (
          <div
            key={k.label}
            className={`border rounded-lg p-3.5 ${
              k.danger
                ? 'bg-rose-50/70 border-rose-200'
                : (k as any).warning
                ? 'bg-amber-50/70 border-amber-200'
                : 'bg-[#f4f6f9] border-slate-200/90'
            }`}
          >
            <div className="text-[11.5px] font-medium text-slate-600">{k.label}</div>
            <div
              className={`text-2xl font-semibold tabular-nums mt-1 ${
                k.danger ? 'text-[#a13c46]' : (k as any).warning ? 'text-amber-800' : 'text-slate-800'
              }`}
            >
              {k.value}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* PAINEL DE ALERTA VISUAL DO ALMOXARIFADO (VENCIMENTO & QUANTIDADE MÍNIMA) */}
      {canAccessAlmoxarifado && alertsSummary.totalAlertasUnicos > 0 && (
        <div
          className={`rounded-lg border px-4 py-3 space-y-2.5 text-xs ${
            alertsSummary.criticosCount > 0
              ? 'bg-rose-50/85 border-rose-200 text-rose-950'
              : 'bg-amber-50/85 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <div
                className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                  alertsSummary.criticosCount > 0
                    ? 'bg-[#a13c46] text-white'
                    : 'bg-amber-600 text-white'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <div className="font-semibold text-[12.5px]">
                  Alerta do Almoxarifado CCPU · {alertsSummary.totalAlertasUnicos}{' '}
                  {alertsSummary.totalAlertasUnicos === 1 ? 'produto requer atenção' : 'produtos requerem atenção'}
                </div>
                <div className="text-[11px] opacity-90 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                  {alertsSummary.vencidos.length > 0 && (
                    <span className="font-semibold text-[#a13c46]">
                      • {alertsSummary.vencidos.length} vencido(s)
                    </span>
                  )}
                  {alertsSummary.vencendoEmBreve.length > 0 && (
                    <span className="font-medium text-amber-800">
                      • {alertsSummary.vencendoEmBreve.length} vencendo em até 30 dias
                    </span>
                  )}
                  {alertsSummary.zerados.length > 0 && (
                    <span className="font-semibold text-[#a13c46]">
                      • {alertsSummary.zerados.length} com estoque zerado
                    </span>
                  )}
                  {alertsSummary.abaixoMinimo.length > 0 && (
                    <span className="font-medium text-amber-800">
                      • {alertsSummary.abaixoMinimo.length} abaixo/no limite mínimo
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {alertsSummary.vencidos.length + alertsSummary.vencendoEmBreve.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSubTab('almoxarifado');
                    setCatAlmoxFilter('TODAS');
                    setAlmoxAlertFilter('VENCIMENTO');
                  }}
                  className="px-2.5 py-1 rounded bg-white border border-rose-200 hover:bg-rose-100/60 text-rose-900 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <CalendarClock className="w-3 h-3" />
                  <span>
                    Vencimentos ({alertsSummary.vencidos.length + alertsSummary.vencendoEmBreve.length})
                  </span>
                </button>
              )}
              {alertsSummary.zerados.length + alertsSummary.abaixoMinimo.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSubTab('almoxarifado');
                    setCatAlmoxFilter('TODAS');
                    setAlmoxAlertFilter('QUANTIDADE');
                  }}
                  className="px-2.5 py-1 rounded bg-white border border-amber-300 hover:bg-amber-100/60 text-amber-900 text-[11px] font-medium cursor-pointer"
                >
                  Qtd. Mínima ({alertsSummary.zerados.length + alertsSummary.abaixoMinimo.length})
                </button>
              )}
              {subTab !== 'almoxarifado' && (
                <button
                  type="button"
                  onClick={() => {
                    setSubTab('almoxarifado');
                    setCatAlmoxFilter('TODAS');
                    setAlmoxAlertFilter('COM_ALERTA');
                  }}
                  className="px-2.5 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
                >
                  Abrir Almoxarifado
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-black/10">
            {alertsSummary.itensComAlerta.slice(0, 6).map((item) => {
              const st = getCcpuEstoqueItemAlerts(item);
              const sigla = formatarSiglaUnidade(item.unidade_medida || item.unidade);
              const motivos: string[] = [];
              if (st.isVencido && st.diffDiasValidade !== null) {
                motivos.push(`Vencido há ${Math.abs(st.diffDiasValidade)}d`);
              } else if (st.isVencendoEmBreve && st.diffDiasValidade !== null) {
                motivos.push(st.diffDiasValidade === 0 ? 'Vence hoje' : `Vence em ${st.diffDiasValidade}d`);
              }
              if (st.isZerado) {
                motivos.push('Saldo 0');
              } else if (st.isAbaixoMinimo) {
                motivos.push(`${item.quantidade_atual}/${item.estoque_minimo} ${sigla}`);
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSubTab('almoxarifado');
                    setCatAlmoxFilter('TODAS');
                    setAlmoxAlertFilter('COM_ALERTA');
                  }}
                  className={`px-2 py-0.5 rounded text-[10.5px] font-medium border cursor-pointer flex items-center gap-1 ${
                    st.severity === 'critical'
                      ? 'bg-white border-rose-300 text-[#a13c46] hover:bg-rose-50'
                      : 'bg-white border-amber-300 text-amber-900 hover:bg-amber-50'
                  }`}
                >
                  <span className="font-semibold">{item.nome}</span>
                  <span className="opacity-80">· {motivos.join(' · ')}</span>
                </button>
              );
            })}
            {alertsSummary.itensComAlerta.length > 6 && (
              <span className="text-[10.5px] opacity-80 self-center px-1">
                +{alertsSummary.itensComAlerta.length - 6} item(ns)
              </span>
            )}
          </div>
        </div>
      )}

      {/* Busca + Abas */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              subTab === 'almoxarifado'
                ? 'Buscar produto, EPI, lote ou CA...'
                : subTab === 'animais'
                ? 'Buscar protocolo ANI, espécie, bairro, lacre...'
                : 'Filtrar por protocolo CCPU, bairro, endereço, espécie ou agente...'
            }
            className="w-full !pl-8 !py-1.5 !px-3 !text-xs !font-normal !rounded-md !border-slate-300 !bg-white"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md w-fit overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('ocorrencias')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
              subTab === 'ocorrencias'
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ocorrências &amp; Demandas ({ocorrencias.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('animais')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap flex items-center gap-1 ${
              subTab === 'animais'
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PawPrint className="w-3 h-3" />
            <span>Animais Recolhidos ({animais.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('almoxarifado')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap flex items-center gap-1 ${
              subTab === 'almoxarifado'
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {!canAccessAlmoxarifado ? (
              <Lock className="w-3 h-3 text-amber-600" />
            ) : (
              <Package className="w-3 h-3 text-[#3b6d96]" />
            )}
            <span>Almoxarifado {canAccessAlmoxarifado ? `(${estoqueEscopo.length})` : 'Restrito'}</span>
            {canAccessAlmoxarifado && alertsSummary.totalAlertasUnicos > 0 && (
              <span
                className={`ml-0.5 px-1.5 py-px rounded text-[10px] font-semibold tabular-nums text-white ${
                  alertsSummary.criticosCount > 0 ? 'bg-[#a13c46]' : 'bg-amber-600'
                }`}
              >
                {alertsSummary.totalAlertasUnicos}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ============================================================
          ABA 1: OCORRÊNCIAS & FINALIZAÇÃO DE DEMANDAS COM BAIXA
         ============================================================ */}
      {subTab === 'ocorrencias' && (
        <div className="space-y-3">
          <div className="flex items-center gap-1 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md overflow-x-auto w-fit">
            {[
              { id: 'TODOS', label: 'Todos' },
              { id: 'ESCORPIAO', label: 'Escorpião' },
              { id: 'ROEDOR', label: 'Roedor' },
              { id: 'BARATA', label: 'Barata' },
              { id: 'MOSQUITO', label: 'Mosquito' },
              { id: 'NOTIFICADAS', label: 'Com Notificação' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setPragaFilter(f.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                  pragaFilter === f.id
                    ? 'bg-white text-slate-900 border border-slate-200'
                    : 'text-slate-600'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Protocolo</th>
                    <th className="py-2.5 px-3.5">Praga / Espécie</th>
                    <th className="py-2.5 px-3.5">Local / Bairro</th>
                    <th className="py-2.5 px-3.5">Qtd / Clima</th>
                    <th className="py-2.5 px-3.5">Agente</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-xs">
                  {ocorrenciasFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        Nenhuma ocorrência encontrada para os filtros selecionados.
                      </td>
                    </tr>
                  ) : (
                    ocorrenciasFiltradas.slice(0, 60).map((o) => {
                      const isFinalizada = o.statusOcorrencia === 'CONCLUIDO';
                      return (
                        <tr key={o.id} className="hover:bg-[#f8fafc] transition-colors">
                          <td className={`${rowPad} font-mono font-medium text-slate-800 whitespace-nowrap`}>
                            <div>{o.protocolo}</div>
                            {o.notificacaoEmitida && (
                              <div className="text-[10.5px] text-amber-700 font-sans">
                                Notif. {o.numeroNotificacao || 'Emitida'}
                              </div>
                            )}
                            {o.estoqueBaixado && (
                              <div className="text-[10px] text-emerald-700 font-sans">
                                Baixa estoque efetuada
                              </div>
                            )}
                          </td>
                          <td className={`${rowPad}`}>
                            <div className="font-medium text-slate-800">{o.subtipoEspecie || o.tipoPraga}</div>
                            <div className="text-[11px] text-slate-500">{o.tipoPraga}</div>
                          </td>
                          <td className={`${rowPad}`}>
                            <div className="text-slate-800">
                              {o.endereco}
                              {o.numero ? `, ${o.numero}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {o.bairro} · {o.identificacaoBueiroLocal || o.tipoLocal}
                            </div>
                          </td>
                          <td className={`${rowPad} tabular-nums whitespace-nowrap text-slate-600`}>
                            <div>
                              {o.quantidade} un · {o.temperatura}°C
                            </div>
                            <div className="text-[11px] text-slate-500">{formatShortBrDate(o.dataHora)}</div>
                          </td>
                          <td className={`${rowPad} text-slate-600`}>{o.servidorResponsavel}</td>
                          <td className={`${rowPad} font-medium whitespace-nowrap`}>
                            <span
                              className={
                                isFinalizada
                                  ? 'text-emerald-700 font-semibold'
                                  : o.statusOcorrencia === 'BLOQUEIO_REALIZADO'
                                  ? 'text-[#285277] font-semibold'
                                  : 'text-amber-700 font-semibold'
                              }
                            >
                              {o.statusOcorrencia}
                            </span>
                          </td>
                          <td className={`${rowPad} text-right whitespace-nowrap space-x-1.5`}>
                            {!isFinalizada && (
                              <button
                                type="button"
                                onClick={() => openFinalizarModal(o)}
                                className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-medium cursor-pointer"
                                title="Finalizar demanda e dar baixa automática dos produtos consumidos"
                              >
                                Finalizar Demanda
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setRelatorioOcorrencia(o)}
                              className="px-2.5 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
                            >
                              Relatório
                            </button>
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

      {/* ============================================================
          ABA 2: CONTROLE DE ANIMAIS RECOLHIDOS
         ============================================================ */}
      {subTab === 'animais' && (
        <div className="space-y-4">
          {/* Resumo Animais */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="bg-white border border-slate-200 rounded-lg p-3">
              <div className="text-[11px] text-slate-500">Total Recolhidos (Registros / Exemplares)</div>
              <div className="text-lg font-semibold text-slate-800 tabular-nums mt-0.5">
                {animais.length} reg. · {totalAnimaisRecolhidos} un
              </div>
            </div>
            <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3">
              <div className="text-[11px] text-amber-800">Em Guarda / Observação</div>
              <div className="text-lg font-semibold text-amber-900 tabular-nums mt-0.5">
                {animais.filter((a) => a.status === 'RECOLHIDO_EM_GUARDA').length}
              </div>
            </div>
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3">
              <div className="text-[11px] text-emerald-800">Encaminhados / Devolvidos</div>
              <div className="text-lg font-semibold text-emerald-900 tabular-nums mt-0.5">
                {animais.filter((a) => a.status === 'ENCAMINHADO' || a.status === 'DEVOLVIDO').length}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div className="text-[11px] text-slate-600">Óbitos / Descarte Sanitário</div>
              <div className="text-lg font-semibold text-slate-800 tabular-nums mt-0.5">
                {animais.filter((a) => a.condicao === 'MORTO' || a.status === 'OBITO_DESCARTADO').length}
              </div>
            </div>
          </div>

          {/* Ocorrências CCPU com coleta de animais pendentes de vínculo no controle */}
          {ocorrenciasPendentesVinculoAnimal.length > 0 && (
            <div className="bg-[#f4f8fc] border border-[#cfe0ee] rounded-lg p-3 space-y-2 text-xs">
              <div className="font-semibold text-[#285277] flex items-center justify-between gap-2">
                <span>
                  Ocorrências CCPU com coleta de animais sem ficha de custódia ({ocorrenciasPendentesVinculoAnimal.length})
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    for (const oc of ocorrenciasPendentesVinculoAnimal) {
                      const reg = criarRegistroAnimalDeOcorrencia(oc, 'EM_OBSERVACAO');
                      await saveAnimalRecolhido(reg);
                    }
                    setAnimais(loadLocalAnimaisRecolhidos());
                    setFeedback('Todas as coletas pendentes foram importadas para o Controle de Animais Recolhidos.');
                  }}
                  className="px-2.5 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
                >
                  Importar todas para o controle
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {ocorrenciasPendentesVinculoAnimal.slice(0, 6).map((oc) => (
                  <button
                    key={oc.id}
                    type="button"
                    onClick={async () => {
                      const reg = criarRegistroAnimalDeOcorrencia(oc, 'EM_OBSERVACAO');
                      const next = await saveAnimalRecolhido(reg);
                      setAnimais(next);
                      setFeedback(`Ocorrência ${oc.protocolo} vinculada ao Controle de Animais Recolhidos.`);
                    }}
                    className="px-2.5 py-1 rounded bg-white border border-slate-200 hover:border-[#3b6d96] text-[11px] text-slate-700 cursor-pointer"
                  >
                    + {oc.protocolo} · {oc.subtipoEspecie || oc.tipoPraga} ({oc.quantidade} un · {oc.bairro})
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Filtros Animais */}
          <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-2.5 text-xs">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={animalEspecieFilter}
              onChange={(e) => setAnimalEspecieFilter(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
            >
              <option value="TODOS">Espécie: Todas</option>
              {ESPECIES_ANIMAIS_OPCOES.map((esp) => (
                <option key={esp.id} value={esp.id}>
                  {esp.label}
                </option>
              ))}
            </select>
            <select
              value={animalStatusFilter}
              onChange={(e) => setAnimalStatusFilter(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
            >
              <option value="TODOS">Status: Todos</option>
              <option value="RECOLHIDO_EM_GUARDA">Em Guarda / Observação</option>
              <option value="ENCAMINHADO">Encaminhado</option>
              <option value="DEVOLVIDO">Devolvido ao Tutor</option>
              <option value="OBITO_DESCARTADO">Óbito / Descartado</option>
            </select>
            <button
              type="button"
              onClick={() => setModalNovoAnimal(true)}
              className="ml-auto px-3 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
            >
              + Registrar Recolhimento
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Protocolo</th>
                    <th className="py-2.5 px-3.5">Animal / Espécie</th>
                    <th className="py-2.5 px-3.5">Qtd / Condição</th>
                    <th className="py-2.5 px-3.5">Local Recolhimento</th>
                    <th className="py-2.5 px-3.5">Destinação / Status</th>
                    <th className="py-2.5 px-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-xs">
                  {animaisFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        Nenhum animal recolhido registrado para este filtro.
                      </td>
                    </tr>
                  ) : (
                    animaisFiltrados.map((ani) => (
                      <tr key={ani.id} className="hover:bg-[#f8fafc] transition-colors">
                        <td className={`${rowPad} font-mono whitespace-nowrap`}>
                          <div className="font-semibold text-[#285277]">{ani.protocolo}</div>
                          {ani.ocorrencia_protocolo && (
                            <div className="text-[10.5px] text-slate-500">Ref. {ani.ocorrencia_protocolo}</div>
                          )}
                        </td>
                        <td className={`${rowPad}`}>
                          <div className="font-medium text-slate-800">{ani.especieDescricao}</div>
                          <div className="text-[11px] text-slate-500">
                            {ani.tipoAnimal}
                            {ani.identificacao ? ` · Lacre/Chip: ${ani.identificacao}` : ''}
                          </div>
                        </td>
                        <td className={`${rowPad} whitespace-nowrap`}>
                          <div className="font-semibold text-slate-800 tabular-nums">{ani.quantidade} exemplar(es)</div>
                          <span
                            className={`text-[11px] font-medium ${
                              ani.condicao === 'VIVO'
                                ? 'text-emerald-700'
                                : ani.condicao === 'MORTO'
                                ? 'text-[#a13c46]'
                                : 'text-amber-700'
                            }`}
                          >
                            {ani.condicao}
                          </span>
                        </td>
                        <td className={`${rowPad}`}>
                          <div className="text-slate-800">{ani.endereco}</div>
                          <div className="text-[11px] text-slate-500">
                            {ani.bairro} · {formatShortBrDate(ani.dataHora)}
                          </div>
                        </td>
                        <td className={`${rowPad}`}>
                          <div className="font-medium text-slate-800">{getDestinacaoLabel(ani.destinacao)}</div>
                          <div className="text-[11px] text-slate-500">
                            {ani.localDestino ? `${ani.localDestino} · ` : ''}
                            {ani.status}
                          </div>
                        </td>
                        <td className={`${rowPad} text-right whitespace-nowrap space-x-2`}>
                          <button
                            type="button"
                            onClick={() => {
                              setDestModalAnimal(ani);
                              setDestNova(ani.destinacao);
                              setDestLocal(ani.localDestino || '');
                              setDestObs('');
                            }}
                            className="text-[#3b6d96] hover:underline font-medium cursor-pointer"
                          >
                            Destinação
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBaixarFichaAnimalHtml(ani)}
                            className="text-slate-700 hover:underline font-medium cursor-pointer"
                          >
                            Ficha
                          </button>
                          {canAccessAlmoxarifado && (
                            <button
                              type="button"
                              onClick={async () => {
                                const next = await deleteAnimalRecolhido(ani.id);
                                setAnimais(next);
                              }}
                              className="text-[#a13c46] hover:underline font-medium cursor-pointer"
                            >
                              Remover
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
        </div>
      )}

      {/* ============================================================
          ABA 3: ALMOXARIFADO (ACESSO POR SETOR & CONTROLE COMPLETO)
         ============================================================ */}
      {subTab === 'almoxarifado' && (
        !canAccessAlmoxarifado ? (
          <div className="bg-white border border-amber-200 rounded-lg p-8 text-center space-y-2.5 max-w-xl mx-auto">
            <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">Acesso Restrito ao Almoxarifado</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              O gerenciamento do almoxarifado (cadastro de produtos, EPIs, entradas, saídas e inventário por setor) é restrito à{' '}
              <strong>Diretoria, Assistente Administrativo, Master</strong> ou servidor vinculado a um{' '}
              <strong>Setor</strong> nas Configurações de Usuários.
            </p>
            <p className="text-[11px] text-slate-500">
              Usuário atual: {currentUser?.nome_completo || 'Não identificado'} ({currentUser?.cargo || 'Padrão'})
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-[#f4f8fc] border border-[#cfe0ee] rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#285277]">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                {almoxScope.hasFullControl ? (
                  <span>
                    <strong>Controle Completo do Almoxarifado:</strong> Gerencie produtos e EPIs de todos os setores ou filtre por setor específico.
                  </span>
                ) : (
                  <span>
                    <strong>Almoxarifado — Setor {almoxScope.allowedSetor}:</strong> Você visualiza e movimenta exclusivamente os produtos e EPIs do seu setor de lotação.
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={abrirModalNovoProduto}
                  className="px-3 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Adicionar Produto / EPI</span>
                </button>
              </div>
            </div>

            {/* Seletor de Setores do Almoxarifado */}
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600 px-1.5">Setor:</span>
                {almoxScope.hasFullControl ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setSetorAlmoxFilter('TODOS')}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer whitespace-nowrap ${
                        setorAlmoxFilter === 'TODOS'
                          ? 'bg-[#3b6d96] text-white border-[#3b6d96]'
                          : 'bg-[#f8fafc] text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Todos os Setores ({estoqueEscopo.length})
                    </button>
                    {setoresDisponiveis.map((setorNome) => {
                      const itensDoSetor = estoqueEscopo.filter(
                        (it) => normalizeSetorAlmoxarifado(it.setor) === setorNome
                      );
                      const setorAlertas = getCcpuEstoqueAlertsSummary(itensDoSetor);
                      const isActive = setorAlmoxFilter === setorNome;
                      return (
                        <button
                          key={setorNome}
                          type="button"
                          onClick={() => setSetorAlmoxFilter(setorNome)}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                            isActive
                              ? 'bg-[#3b6d96] text-white border-[#3b6d96]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span>{setorNome}</span>
                          <span className={`text-[10px] tabular-nums ${isActive ? 'text-white/80' : 'text-slate-400'}`}>
                            ({itensDoSetor.length})
                          </span>
                          {setorAlertas.totalAlertasUnicos > 0 && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                setorAlertas.criticosCount > 0 ? 'bg-[#a13c46]' : 'bg-amber-500'
                              }`}
                              title={`${setorAlertas.totalAlertasUnicos} alerta(s)`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <span className="px-2.5 py-1 text-[11px] font-semibold rounded border bg-[#e6eef6] border-[#cfe0ee] text-[#285277] inline-flex items-center gap-1.5">
                    <Lock className="w-3 h-3" />
                    <span>{almoxScope.allowedSetor || 'CCPU'} ({estoqueEscopo.length} itens)</span>
                  </span>
                )}
              </div>

              {almoxScope.hasFullControl && (
                <div>
                  {!criandoSetor ? (
                    <button
                      type="button"
                      onClick={() => setCriandoSetor(true)}
                      className="px-2.5 py-1 text-[11px] font-medium rounded border border-dashed border-slate-300 text-slate-600 hover:text-slate-900 hover:border-slate-400 cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Novo Setor</span>
                    </button>
                  ) : (
                    <form onSubmit={handleCriarNovoSetorInline} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={novoSetorNome}
                        onChange={(e) => setNovoSetorNome(e.target.value)}
                        placeholder="Nome do setor..."
                        autoFocus
                        className="rounded border border-slate-300 px-2 py-1 text-[11px] w-40"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1 rounded bg-[#3b6d96] text-white text-[11px] font-medium cursor-pointer"
                      >
                        Criar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCriandoSetor(false);
                          setNovoSetorNome('');
                        }}
                        className="px-2 py-1 rounded border border-slate-300 text-slate-600 text-[11px] cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* Filtros de Categoria + Filtros de Alertas (Vencimento / Quantidade Mínima) */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md w-fit">
                {[
                  { id: 'TODAS' as const, label: `Todos (${estoquePorSetor.length})` },
                  { id: 'ISCA_RATICIDA' as const, label: 'Iscas / Raticidas' },
                  { id: 'INSUMO_QUIMICO' as const, label: 'Químicos' },
                  { id: 'LARVICIDA' as const, label: 'Larvicidas' },
                  { id: 'EPI' as const, label: `EPIs (${epiCount})` },
                  { id: 'EQUIPAMENTO_CAMPO' as const, label: 'Equipamentos' },
                  { id: 'OUTROS' as const, label: 'Outros' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCatAlmoxFilter(cat.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                      catAlmoxFilter === cat.id
                        ? 'bg-white text-slate-900 border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md w-fit">
                {[
                  { id: 'TODOS' as const, label: 'Situação: Todas' },
                  {
                    id: 'COM_ALERTA' as const,
                    label: `Com Alerta (${alertsSummary.totalAlertasUnicos})`,
                    tone: alertsSummary.criticosCount > 0 ? 'rose' : 'amber',
                  },
                  {
                    id: 'VENCIMENTO' as const,
                    label: `Vencimento (${alertsSummary.vencidos.length + alertsSummary.vencendoEmBreve.length})`,
                    tone: alertsSummary.vencidos.length > 0 ? 'rose' : 'amber',
                  },
                  {
                    id: 'QUANTIDADE' as const,
                    label: `Qtd. Mínima (${alertsSummary.zerados.length + alertsSummary.abaixoMinimo.length})`,
                    tone: alertsSummary.zerados.length > 0 ? 'rose' : 'amber',
                  },
                ].map((af) => (
                  <button
                    key={af.id}
                    type="button"
                    onClick={() => setAlmoxAlertFilter(af.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                      almoxAlertFilter === af.id
                        ? 'bg-white text-slate-900 border border-slate-200 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {af.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tabela de Itens do Almoxarifado */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3.5">Produto / EPI</th>
                      <th className="py-2.5 px-3.5">Setor</th>
                      <th className="py-2.5 px-3.5">Categoria</th>
                      <th className="py-2.5 px-3.5 text-right">Saldo Atual</th>
                      <th className="py-2.5 px-3.5 text-right">Mínimo</th>
                      <th className="py-2.5 px-3.5">Lote / Validade / CA</th>
                      <th className="py-2.5 px-3.5">Alertas (Qtd &amp; Validade)</th>
                      <th className="py-2.5 px-3.5 text-right">Movimentar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 text-xs">
                    {estoqueFiltrado.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400">
                          Nenhum produto encontrado para o setor e filtros selecionados.
                        </td>
                      </tr>
                    ) : (
                      estoqueFiltrado.map((item) => {
                        const st = getCcpuEstoqueItemAlerts(item);
                        const sigla = formatarSiglaUnidade(item.unidade_medida || item.unidade);
                        const setorItem = normalizeSetorAlmoxarifado(item.setor);
                        const rowHighlightClass =
                          st.severity === 'critical'
                            ? 'bg-rose-50/45 hover:bg-rose-50/75 border-l-4 border-l-[#a13c46]'
                            : st.severity === 'warning'
                            ? 'bg-amber-50/45 hover:bg-amber-50/75 border-l-4 border-l-amber-500'
                            : 'hover:bg-[#f8fafc]';
                        return (
                          <tr key={item.id} className={`${rowHighlightClass} transition-colors`}>
                            <td className={`${rowPad}`}>
                              <div className="font-medium text-slate-800 flex items-center gap-1.5">
                                {item.categoria === 'EPI' && (
                                  <HardHat className="w-3.5 h-3.5 text-[#3b6d96] shrink-0" />
                                )}
                                <span>{item.nome}</span>
                              </div>
                              {item.observacoes && (
                                <div className="text-[11px] text-slate-500 truncate max-w-xs">
                                  {item.observacoes}
                                </div>
                              )}
                            </td>
                            <td className={`${rowPad} whitespace-nowrap`}>
                              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-medium text-[10.5px]">
                                {setorItem}
                              </span>
                            </td>
                            <td className={`${rowPad} text-slate-600 whitespace-nowrap`}>
                              {CATEGORIA_LABELS[item.categoria] || item.categoria}
                            </td>
                            <td
                              className={`${rowPad} text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                st.isZerado
                                  ? 'text-[#a13c46]'
                                  : st.isAbaixoMinimo
                                  ? 'text-amber-700'
                                  : 'text-slate-800'
                              }`}
                            >
                              {item.quantidade_atual} {sigla}
                            </td>
                            <td className={`${rowPad} text-right font-mono tabular-nums text-slate-500 whitespace-nowrap`}>
                              {item.estoque_minimo} {sigla}
                            </td>
                            <td className={`${rowPad} font-mono text-[11px] text-slate-600`}>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {item.codigo_ca && <span>{item.codigo_ca}</span>}
                                {item.lote_atual && <span>Lote {item.lote_atual}</span>}
                                {item.validade_lote ? (
                                  <span
                                    className={
                                      st.isVencido
                                        ? 'font-semibold text-[#a13c46]'
                                        : st.isVencendoEmBreve
                                        ? 'font-semibold text-amber-700'
                                        : 'text-slate-600'
                                    }
                                  >
                                    Val. {formatShortBrDate(item.validade_lote)}
                                  </span>
                                ) : (
                                  !item.codigo_ca && !item.lote_atual && <span className="text-slate-400">Sem validade</span>
                                )}
                              </div>
                            </td>
                            <td className={`${rowPad} whitespace-nowrap`}>
                              {!st.hasAnyAlert ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Adequado</span>
                                </span>
                              ) : (
                                <div className="flex flex-col gap-1 items-start">
                                  {st.hasQtyAlert && (
                                    <span
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-semibold border ${
                                        st.isZerado
                                          ? 'bg-rose-100 border-rose-300 text-[#a13c46]'
                                          : 'bg-amber-100 border-amber-300 text-amber-800'
                                      }`}
                                    >
                                      <AlertTriangle className="w-3 h-3 shrink-0" />
                                      <span>
                                        {st.isZerado
                                          ? `Zerado (Mín. ${item.estoque_minimo} ${sigla})`
                                          : `Qtd. baixa (${item.quantidade_atual}/${item.estoque_minimo} ${sigla})`}
                                      </span>
                                    </span>
                                  )}
                                  {st.hasExpiryAlert && st.diffDiasValidade !== null && (
                                    <span
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-semibold border ${
                                        st.isVencido
                                          ? 'bg-rose-100 border-rose-300 text-[#a13c46]'
                                          : 'bg-amber-100 border-amber-300 text-amber-800'
                                      }`}
                                    >
                                      <CalendarClock className="w-3 h-3 shrink-0" />
                                      <span>
                                        {st.isVencido
                                          ? `Vencido há ${Math.abs(st.diffDiasValidade)}d`
                                          : st.diffDiasValidade === 0
                                          ? 'Vence hoje'
                                          : `Vence em ${st.diffDiasValidade}d`}
                                      </span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className={`${rowPad} text-right whitespace-nowrap space-x-1`}>
                              <button
                                type="button"
                                onClick={() => {
                                  setMovModal({ item, tipo: 'ENTRADA' });
                                  setMovQtd('');
                                  setMovMotivo('Entrada / Reposição Almoxarifado');
                                  setMovLote(item.lote_atual || '');
                                  setMovValidade(item.validade_lote || '');
                                }}
                                className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-medium cursor-pointer"
                              >
                                + Entrada
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMovModal({ item, tipo: 'SAIDA' });
                                  setMovQtd('');
                                  setMovMotivo('Retirada / Consumo Almoxarifado');
                                  setMovLote(item.lote_atual || '');
                                  setMovValidade('');
                                }}
                                className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium cursor-pointer"
                              >
                                - Saída
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMovModal({ item, tipo: 'AJUSTE' });
                                  setMovQtd(String(item.quantidade_atual));
                                  setMovMotivo('Conferência de inventário');
                                  setMovLote(item.lote_atual || '');
                                  setMovValidade(item.validade_lote || '');
                                }}
                                className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-medium cursor-pointer"
                              >
                                Ajuste
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditParamsModal(item);
                                  setEditSetor(normalizeSetorAlmoxarifado(item.setor));
                                  setEditMinimo(String(item.estoque_minimo ?? 0));
                                  setEditLote(item.lote_atual || '');
                                  setEditValidade(item.validade_lote || '');
                                  setEditCa(item.codigo_ca || '');
                                  setEditObs(item.observacoes || '');
                                }}
                                className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[#285277] text-[11px] font-medium cursor-pointer"
                                title="Editar setor, estoque mínimo, lote e data de validade"
                              >
                                Mín./Val.
                              </button>
                              {item.is_custom && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await removerProdutoCustomEstoque(item.id);
                                    setEstoque(res.itens);
                                    setFeedback(`Item "${item.nome}" removido do catálogo customizado.`);
                                  }}
                                  className="px-2 py-1 rounded border border-rose-200 text-[#a13c46] hover:bg-rose-50 text-[11px] font-medium cursor-pointer"
                                  title="Remover produto adicionado manualmente"
                                >
                                  Excluir
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Histórico de Movimentações & Baixas Automáticas */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#3b6d96]" />
                  <span>Histórico de Movimentações &amp; Baixas Automáticas ({movimentacoesFiltradas.length})</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const header = 'Data/Hora;Setor;Produto;Tipo;Quantidade;Unidade;Saldo Anterior;Saldo Posterior;Motivo;Protocolo;Responsavel\n';
                    const csv =
                      header +
                      movimentacoesFiltradas
                        .map((m) => {
                          const s = normalizeSetorAlmoxarifado(m.setor || itemSetorById.get(m.item_id) || 'CCPU');
                          return `${m.data_hora};"${s}";"${m.item_nome}";${m.tipo};${m.quantidade};${m.unidade_medida || m.unidade};${m.saldo_anterior};${m.saldo_posterior};"${m.motivo}";"${m.protocolo_ocorrencia || ''}";"${m.responsavel}"`;
                        })
                        .join('\n');
                    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `almoxarifado_${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="text-[11px] font-medium text-[#3b6d96] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Exportar CSV</span>
                </button>
              </div>
              <div className="divide-y divide-slate-200/80 text-xs max-h-72 overflow-y-auto">
                {movimentacoesFiltradas.length === 0 ? (
                  <p className="p-6 text-center text-slate-400">Nenhuma movimentação registrada ainda neste setor.</p>
                ) : (
                  movimentacoesFiltradas.slice(0, 50).map((m) => {
                    const movSetor = normalizeSetorAlmoxarifado(m.setor || itemSetorById.get(m.item_id) || 'CCPU');
                    return (
                      <div key={m.id} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 flex items-center gap-1.5 flex-wrap">
                            {m.tipo === 'ENTRADA' ? (
                              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : m.tipo === 'SAIDA' ? (
                              <ArrowDownRight className="w-3.5 h-3.5 text-[#a13c46] shrink-0" />
                            ) : (
                              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            )}
                            <span>
                              {m.item_nome} · {m.tipo} ({m.quantidade} {formatarSiglaUnidade(m.unidade_medida || m.unidade)})
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 text-[10px]">
                              {movSetor}
                            </span>
                            {m.protocolo_ocorrencia && (
                              <span className="px-1.5 py-0.5 rounded bg-[#e6eef6] text-[#285277] font-mono text-[10px]">
                                {m.protocolo_ocorrencia}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {m.motivo} · Por: {m.responsavel}
                          </div>
                        </div>
                        <div className="text-right font-mono text-[11px] text-slate-600 shrink-0 tabular-nums">
                          <div>
                            Saldo: {m.saldo_anterior} → <strong>{m.saldo_posterior}</strong> {formatarSiglaUnidade(m.unidade_medida || m.unidade)}
                          </div>
                          <div className="text-slate-400">{formatShortBrDate(m.data_hora)}</div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )
      )}

      {/* ============================================================
          MODAL: FINALIZAR DEMANDA CCPU & BAIXAR PRODUTOS CONSUMIDOS
         ============================================================ */}
      {finalizarOcorrencia && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setFinalizarOcorrencia(null)}
        >
          <form
            onSubmit={handleConfirmarFinalizacao}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-lg max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-lg text-xs"
          >
            <div className="px-5 py-3.5 bg-[#f8fafc] border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Finalizar Demanda — {finalizarOcorrencia.protocolo}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {finalizarOcorrencia.subtipoEspecie || finalizarOcorrencia.tipoPraga} · {finalizarOcorrencia.bairro}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFinalizarOcorrencia(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {finalizarOcorrencia.estoqueBaixado && (
                <div className="px-3 py-2 rounded bg-[#f4f8fc] border border-[#cfe0ee] text-[11px] text-[#285277]">
                  Esta demanda já registrou baixa inicial na abertura. Adicione abaixo apenas itens ou EPIs consumidos na conclusão.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Situação Final</label>
                  <select
                    value={finStatus}
                    onChange={(e) => setFinStatus(e.target.value as any)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="CONCLUIDO">CONCLUÍDO</option>
                    <option value="BLOQUEIO_REALIZADO">BLOQUEIO REALIZADO</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Responsável pela Baixa</label>
                  <input
                    type="text"
                    readOnly
                    value={responsavelNome}
                    className="w-full rounded border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Parecer / Medidas Adotadas na Conclusão
                </label>
                <textarea
                  rows={2}
                  value={finMedidas}
                  onChange={(e) => setFinMedidas(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>

              {/* Baixa automática de produtos/EPIs consumidos */}
              <div className="border border-slate-200 rounded-md p-3 bg-[#fafbfc] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">
                    Produtos / EPIs Consumidos (Baixa Automática no Almoxarifado)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFinLinhasConsumo((prev) => [...prev, { itemId: estoque[0]?.id || '', quantidade: '' }])
                    }
                    className="text-[11px] font-medium text-[#3b6d96] hover:underline cursor-pointer"
                  >
                    + Adicionar item
                  </button>
                </div>

                {finLinhasConsumo.map((linha, idx) => {
                  const selectedItem = estoque.find((eItem) => eItem.id === linha.itemId);
                  return (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        value={linha.itemId}
                        onChange={(e) =>
                          setFinLinhasConsumo((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, itemId: e.target.value } : l))
                          )
                        }
                        className="col-span-7 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="">Nenhum item consumido...</option>
                        {[...estoque]
                          .sort((a, b) => {
                            const sA = normalizeSetorAlmoxarifado(a.setor) === 'CCPU' ? 0 : 1;
                            const sB = normalizeSetorAlmoxarifado(b.setor) === 'CCPU' ? 0 : 1;
                            if (sA !== sB) return sA - sB;
                            return (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
                          })
                          .map((eItem) => (
                            <option key={eItem.id} value={eItem.id}>
                              [{normalizeSetorAlmoxarifado(eItem.setor)}] {eItem.nome} ({CATEGORIA_LABELS[eItem.categoria]}) — Saldo: {eItem.quantidade_atual}{' '}
                              {formatarSiglaUnidade(eItem.unidade_medida || eItem.unidade)}
                            </option>
                          ))}
                      </select>
                      <input
                        type="number"
                        min="0"
                        step={(selectedItem?.unidade_medida || selectedItem?.unidade) === 'litro' ? '0.1' : '1'}
                        placeholder={selectedItem ? formatarSiglaUnidade(selectedItem.unidade_medida || selectedItem.unidade) : 'Qtd'}
                        value={linha.quantidade}
                        onChange={(e) =>
                          setFinLinhasConsumo((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, quantidade: e.target.value } : l))
                          )
                        }
                        className="col-span-4 rounded border border-slate-300 px-2 py-1.5 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setFinLinhasConsumo((prev) =>
                            prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ itemId: '', quantidade: '' }]
                          )
                        }
                        className="col-span-1 text-slate-400 hover:text-[#a13c46] flex justify-center cursor-pointer"
                        title="Remover linha"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Registro rápido no Controle de Animais Recolhidos */}
              <div className="border border-slate-200 rounded-md p-3 space-y-2">
                <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={finRecolheuAnimal}
                    onChange={(e) => setFinRecolheuAnimal(e.target.checked)}
                    className="rounded border-slate-300 text-[#3b6d96]"
                  />
                  <span>Registrar/Atualizar exemplar recolhido no Controle de Animais</span>
                </label>
                {finRecolheuAnimal && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <select
                      value={finAnimalDestinacao}
                      onChange={(e) => setFinAnimalDestinacao(e.target.value as CcpuAnimalDestinacao)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      {DESTINACOES_ANIMAIS_CCPU.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={finAnimalDestinoLocal}
                      onChange={(e) => setFinAnimalDestinoLocal(e.target.value)}
                      placeholder="Local/Setor destino (opcional)"
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 bg-[#f8fafc] border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFinalizarOcorrencia(null)}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={finalizando}
                className="px-4 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{finalizando ? 'Finalizando...' : 'Finalizar Demanda e Baixar Estoque'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================
          MODAL: ADICIONAR NOVO PRODUTO OU EPI AO ALMOXARIFADO
         ============================================================ */}
      {modalNovoProduto && canAccessAlmoxarifado && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setModalNovoProduto(false)}
        >
          <form
            onSubmit={handleCriarProduto}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-lg text-xs"
          >
            <div className="px-5 py-3.5 bg-[#f8fafc] border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Cadastrar Produto ou EPI no Almoxarifado
              </h3>
              <button
                type="button"
                onClick={() => setModalNovoProduto(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              <div>
                <div className="text-[11px] font-medium text-slate-600 mb-1.5">
                  Atalhos rápidos para EPIs &amp; Equipamentos:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EPI_PRESETS.map((p) => (
                    <button
                      key={p.nome}
                      type="button"
                      onClick={() => {
                        setProdNome(p.nome);
                        setProdCat(p.categoria);
                        setProdUnidade(p.unidade);
                        setProdMinimo(String(p.minimo));
                        setProdCa(p.ca);
                      }}
                      className="px-2 py-1 rounded border border-slate-200 bg-[#f8fafc] hover:border-[#3b6d96] text-[10.5px] text-slate-700 cursor-pointer"
                    >
                      + {p.nome}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Nome do Produto / EPI *</label>
                  <input
                    type="text"
                    required
                    value={prodNome}
                    onChange={(e) => setProdNome(e.target.value)}
                    placeholder="Ex: Luva Nitrílica, Gel Raticida, Máscara PFF2..."
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Setor do Almoxarifado *</label>
                  {almoxScope.hasFullControl ? (
                    <div className="space-y-2">
                      <select
                        value={prodSetor}
                        onChange={(e) => setProdSetor(e.target.value)}
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                      >
                        {setoresDisponiveis.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                        <option value="__NOVO__">+ Criar novo setor...</option>
                      </select>
                      {prodSetor === '__NOVO__' && (
                        <input
                          type="text"
                          required
                          value={prodNovoSetorCustom}
                          onChange={(e) => setProdNovoSetorCustom(e.target.value)}
                          placeholder="Digite o nome do novo setor (ex: FARMÁCIA, ODONTOLOGIA...)"
                          className="w-full rounded border border-[#3b6d96] px-2.5 py-1.5 text-xs uppercase"
                        />
                      )}
                    </div>
                  ) : (
                    <input
                      type="text"
                      readOnly
                      value={almoxScope.allowedSetor || 'CCPU'}
                      className="w-full rounded border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Categoria</label>
                  <select
                    value={prodCat}
                    onChange={(e) => setProdCat(e.target.value as CcpuEstoqueCategoria)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="INSUMO_QUIMICO">Insumo Químico / Inseticida</option>
                    <option value="ISCA_RATICIDA">Isca / Raticida</option>
                    <option value="LARVICIDA">Larvicida</option>
                    <option value="EPI">EPI (Equip. Proteção Individual)</option>
                    <option value="EQUIPAMENTO_CAMPO">Equipamento de Campo</option>
                    <option value="OUTROS">Outros Produtos</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Unidade</label>
                  <select
                    value={prodUnidade}
                    onChange={(e) => setProdUnidade(e.target.value as CcpuEstoqueUnidade)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="unidade">Unidade (un)</option>
                    <option value="litro">Litro (L)</option>
                    <option value="par">Par (par)</option>
                    <option value="caixa">Caixa (cx)</option>
                    <option value="kg">Quilo (kg)</option>
                    <option value="pacote">Pacote (pct)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Quantidade Inicial</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={prodQtdInicial}
                    onChange={(e) => setProdQtdInicial(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Estoque Mínimo (Alerta)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={prodMinimo}
                    onChange={(e) => setProdMinimo(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">CA (EPI) ou Código Interno</label>
                  <input
                    type="text"
                    value={prodCa}
                    onChange={(e) => setProdCa(e.target.value)}
                    placeholder="Ex: CA 38.412"
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Lote</label>
                  <input
                    type="text"
                    value={prodLote}
                    onChange={(e) => setProdLote(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Validade</label>
                  <input
                    type="date"
                    value={prodValidade}
                    onChange={(e) => setProdValidade(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Especificação / Observações</label>
                  <input
                    type="text"
                    value={prodObs}
                    onChange={(e) => setProdObs(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-[#f8fafc] border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalNovoProduto(false)}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white font-medium cursor-pointer"
              >
                Salvar no Almoxarifado
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================
          MODAL: MOVIMENTAÇÃO DE ESTOQUE (ENTRADA / SAÍDA / AJUSTE)
         ============================================================ */}
      {movModal && canAccessAlmoxarifado && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setMovModal(null)}
        >
          <form
            onSubmit={handleConfirmarMovimentacao}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full overflow-hidden shadow-lg text-xs"
          >
            <div className="px-5 py-3.5 bg-[#f8fafc] border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {movModal.tipo === 'ENTRADA'
                  ? `Entrada: ${movModal.item.nome}`
                  : movModal.tipo === 'SAIDA'
                  ? `Saída: ${movModal.item.nome}`
                  : `Ajuste de Inventário: ${movModal.item.nome}`}
              </h3>
              <button
                type="button"
                onClick={() => setMovModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="text-[11px] text-slate-500">
                Saldo atual: <strong>{movModal.item.quantidade_atual} {formatarSiglaUnidade(movModal.item.unidade_medida || movModal.item.unidade)}</strong>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {movModal.tipo === 'AJUSTE' ? 'Novo Saldo Conferido *' : 'Quantidade *'}
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step={(movModal.item.unidade_medida || movModal.item.unidade) === 'litro' ? '0.1' : '1'}
                  value={movQtd}
                  onChange={(e) => setMovQtd(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Motivo / Referência</label>
                <input
                  type="text"
                  value={movMotivo}
                  onChange={(e) => setMovMotivo(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Lote</label>
                  <input
                    type="text"
                    value={movLote}
                    onChange={(e) => setMovLote(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Validade</label>
                  <input
                    type="date"
                    value={movValidade}
                    onChange={(e) => setMovValidade(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-[#f8fafc] border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMovModal(null)}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white font-medium cursor-pointer"
              >
                Confirmar {movModal.tipo}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================
          MODAL: EDITAR ESTOQUE MÍNIMO, LOTE E VALIDADE DO PRODUTO
         ============================================================ */}
      {editParamsModal && canAccessAlmoxarifado && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setEditParamsModal(null)}
        >
          <form
            onSubmit={handleConfirmarEditarParametros}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full overflow-hidden shadow-lg text-xs"
          >
            <div className="px-5 py-3.5 bg-[#f8fafc] border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Alertas &amp; Parâmetros — {editParamsModal.nome}
              </h3>
              <button
                type="button"
                onClick={() => setEditParamsModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Setor do Almoxarifado</label>
                {almoxScope.hasFullControl ? (
                  <select
                    value={editSetor}
                    onChange={(e) => setEditSetor(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    {setoresDisponiveis.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    readOnly
                    value={normalizeSetorAlmoxarifado(editParamsModal.setor)}
                    className="w-full rounded border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600"
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Quantidade Mínima (Alerta)
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.1"
                    value={editMinimo}
                    onChange={(e) => setEditMinimo(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Data de Validade (Alerta 30d)
                  </label>
                  <input
                    type="date"
                    value={editValidade}
                    onChange={(e) => setEditValidade(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Lote Atual</label>
                  <input
                    type="text"
                    value={editLote}
                    onChange={(e) => setEditLote(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">CA / Código</label>
                  <input
                    type="text"
                    value={editCa}
                    onChange={(e) => setEditCa(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Observações</label>
                <input
                  type="text"
                  value={editObs}
                  onChange={(e) => setEditObs(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-[#f8fafc] border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditParamsModal(null)}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white font-medium cursor-pointer"
              >
                Salvar Parâmetros
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================
          MODAL: REGISTRAR NOVO ANIMAL RECOLHIDO
         ============================================================ */}
      {modalNovoAnimal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setModalNovoAnimal(false)}
        >
          <form
            onSubmit={handleSalvarNovoAnimal}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-lg text-xs"
          >
            <div className="px-5 py-3.5 bg-[#f8fafc] border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Registrar Recolhimento de Animal — CCPU</h3>
              <button
                type="button"
                onClick={() => setModalNovoAnimal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Categoria / Espécie *</label>
                <select
                  value={aniTipo}
                  onChange={(e) => {
                    const next = e.target.value as TipoPragaCcpu;
                    setAniTipo(next);
                    const found = ESPECIES_ANIMAIS_OPCOES.find((o) => o.id === next);
                    if (found) setAniEspecieDesc(found.label);
                  }}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                >
                  {ESPECIES_ANIMAIS_OPCOES.map((esp) => (
                    <option key={esp.id} value={esp.id}>
                      {esp.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Descrição / Raça / Subespécie *</label>
                <input
                  type="text"
                  required
                  value={aniEspecieDesc}
                  onChange={(e) => setAniEspecieDesc(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Quantidade</label>
                <input
                  type="number"
                  min="1"
                  value={aniQtd}
                  onChange={(e) => setAniQtd(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Condição</label>
                <select
                  value={aniCondicao}
                  onChange={(e) => setAniCondicao(e.target.value as CcpuAnimalCondicao)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="VIVO">Vivo</option>
                  <option value="EM_OBSERVACAO">Em Observação</option>
                  <option value="FERIDO">Ferido</option>
                  <option value="MORTO">Morto / Óbito</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Microchip / Anilha / Lacre</label>
                <input
                  type="text"
                  value={aniIdent}
                  onChange={(e) => setAniIdent(e.target.value)}
                  placeholder="Opcional"
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Bairro *</label>
                <select
                  value={aniBairro}
                  onChange={(e) => setAniBairro(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                >
                  {BAIRROS_BC_ALFABETICO.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Endereço / Ponto de Recolhimento *</label>
                <input
                  type="text"
                  required
                  value={aniEndereco}
                  onChange={(e) => setAniEndereco(e.target.value)}
                  placeholder="Ex: Av. Atlântica, nº 1200"
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Destinação</label>
                <select
                  value={aniDestinacao}
                  onChange={(e) => setAniDestinacao(e.target.value as CcpuAnimalDestinacao)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                >
                  {DESTINACOES_ANIMAIS_CCPU.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Local / Órgão Destino</label>
                <input
                  type="text"
                  value={aniLocalDestino}
                  onChange={(e) => setAniLocalDestino(e.target.value)}
                  placeholder="Ex: LACEN Florianópolis, Canil Municipal..."
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={aniObs}
                  onChange={(e) => setAniObs(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-[#f8fafc] border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalNovoAnimal(false)}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white font-medium cursor-pointer"
              >
                Salvar Recolhimento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================
          MODAL: ATUALIZAR DESTINAÇÃO DE ANIMAL RECOLHIDO
         ============================================================ */}
      {destModalAnimal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDestModalAnimal(null)}
        >
          <form
            onSubmit={handleSalvarDestinacaoAnimal}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full overflow-hidden shadow-lg text-xs"
          >
            <div className="px-5 py-3.5 bg-[#f8fafc] border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Destinação — {destModalAnimal.protocolo}
              </h3>
              <button
                type="button"
                onClick={() => setDestModalAnimal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="text-slate-600">
                Animal: <strong>{destModalAnimal.especieDescricao}</strong> ({destModalAnimal.quantidade} un)
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Nova Destinação</label>
                <select
                  value={destNova}
                  onChange={(e) => setDestNova(e.target.value as CcpuAnimalDestinacao)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                >
                  {DESTINACOES_ANIMAIS_CCPU.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Órgão / Local Recebedor</label>
                <input
                  type="text"
                  value={destLocal}
                  onChange={(e) => setDestLocal(e.target.value)}
                  placeholder="Ex: LACEN, Canil Municipal, CETAS..."
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Observação do Encaminhamento</label>
                <textarea
                  rows={2}
                  value={destObs}
                  onChange={(e) => setDestObs(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-[#f8fafc] border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDestModalAnimal(null)}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white font-medium cursor-pointer"
              >
                Salvar Destinação
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modais Originais da CCPU (100% Intactos) */}
      {modalNovaAberta && (
        <CcpuNovaOcorrenciaModal
          currentUser={currentUser}
          onClose={() => setModalNovaAberta(false)}
          onSave={handleSaveNova}
        />
      )}

      <CcpuRelatorioOficialModal
        ocorrencia={relatorioOcorrencia}
        onClose={() => setRelatorioOcorrencia(null)}
      />
    </div>
  );
};
