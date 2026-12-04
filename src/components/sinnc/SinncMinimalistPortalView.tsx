import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  LayoutGrid,
  CheckSquare,
  Calendar,
  Database,
  FileCheck2,
  ShieldCheck,
  FolderKanban,
  Headphones,
  Layers,
  BarChart3,
  Briefcase,
  Settings,
  ArrowLeft,
  Home,
  FileText,
  Award,
  X,
  FolderOpen,
  User,
  Calculator,
  FlaskConical,
  Bug,
  Plus,
  Package,
  Lock,
  Landmark,
} from 'lucide-react';
import {
  AlvaraSanitarioItem,
  AmostraLaboratorioItem,
  CidadaoProfile,
  ContabilidadeProfile,
  ContribuinteProfile,
  HabiteSeRegistroItem,
  PasJuridicoItem,
  PastaVisaItem,
  ProcessoItem,
  SolicitacaoLaudoPotabilidadeItem,
  getUserAlmoxarifadoScope,
  userHasAccessToAlmoxarifado,
} from '../../types';
import {
  SinncNavId,
  SinncWorkspaceTabId,
  SINNC_PINNED_TABS,
  SINNC_MODULE_LABELS,
  SinncPortalDataProps,
  computeSinncMetrics,
  docMatchesExternalScope,
  resolveUserExternalScope,
  safeReadLocalArray,
} from './sinncTypes';
import {
  cleanDoc,
  formatDoc,
  getDisplayPastaNumero,
  loadAllAlvarasUnificados,
  loadAllPastasUnificadas,
  matchesFuzzySearch,
  obterOuCriarPastaPorCpfCnpj,
  syncAlvarasFromSupabaseUnificados,
  syncPastasFromSupabaseUnificadas,
} from '../../lib/pastaVisaService';
import {
  gerarAlvaraDeProcessoDeferido,
  instaurarPasDeHistorico,
  loadHabiteSeRegistros,
  loadPasJuridico,
  syncHabiteSeFromSupabase,
  syncPasFromSupabase,
} from '../../lib/interlaceServices';
import {
  fetchSolicitacoesPotabilidadeFromSupabase,
  getSolicitacoesPotabilidade,
  subscribeSolicitacoesPotabilidade,
} from '../../lib/potabilidadeService';
import {
  fetchCidadaosFromSupabase,
  fetchContabilidadesFromSupabase,
  fetchContribuintesFromSupabase,
} from '../../lib/supabaseService';
import { INITIAL_CIDADAOS, INITIAL_CONTABILIDADES, INITIAL_CONTRIBUINTES } from '../../data/mockData';
import { SinncPainelInicio } from './SinncPainelInicio';
import { SinncModulesViews } from './SinncModulesViews';
import { SinncProcessoDrawer } from './SinncProcessoDrawer';
import { SinncPastaDossie360 } from './SinncPastaDossie360';
import { SinncDemoWorkflowModals, SinncWorkflowModalKind } from './SinncDemoWorkflowModals';
import { SolicitacaoLaudoPotabilidadeModule } from '../SolicitacaoLaudoPotabilidadeModule';
import { RelatorioColetaAguaModal } from '../RelatorioColetaAguaModal';
import { LaudoOficialAguaModal } from '../LaudoOficialAguaModal';
import {
  getCcpuEstoqueAlertsSummary,
  getLocalCcpuEstoqueItens,
  normalizeSetorAlmoxarifado,
} from '../../lib/ccpuEstoqueService';
import {
  CAPA_AGENDA_EVENT,
  getAgendaHojeSummary,
  loadCapaAgendaItens,
  subscribeCapaAgendaRealtime,
  syncCapaAgendaFromSupabase,
} from '../../lib/capaAgendaService';
import { SinncPrefeituraModal } from './SinncPrefeituraModal';

import { resolveEffectiveTipoUsuario } from '../../types';

export const SinncMinimalistPortalView: React.FC<SinncPortalDataProps> = ({
  currentUser,
  processos,
  fiscalizacoes,
  amostrasLaboratorio,
  pontosColeta = [],
  feiras,
  escala,
  users,
  onSaveProcesso,
  onSaveFiscalizacao,
  onSaveEscalaItem,
  onDeleteEscalaItem,
  onSaveFeirante,
  onSaveUser,
  onDeleteUser,
  onExitMinimalPortal,
  onNavigateClassic,
}) => {
  const [activeTab, setActiveTab] = useState<SinncWorkspaceTabId>(() => {
    const eff = resolveEffectiveTipoUsuario(currentUser);
    if (eff === 'CONTABILIDADE') return 'contador';
    if (eff === 'CIDADAO' || eff === 'CONTRIBUINTE') {
      return 'municipe';
    }
    return 'painel';
  });
  const [openExtraTabs, setOpenExtraTabs] = useState<Exclude<SinncNavId, 'painel'>[]>([]);
  const [configInitialSubTab, setConfigInitialSubTab] = useState<
    'usuarios' | 'agenda_coletiva' | 'externos' | 'sistema'
  >('usuarios');
  const [selectedProcesso, setSelectedProcesso] = useState<ProcessoItem | null>(null);
  const [selectedPasta, setSelectedPasta] = useState<PastaVisaItem | null>(null);
  const [compactDensity, setCompactDensity] = useState(false);

  // Busca global rápida na barra superior
  const [topSearchQuery, setTopSearchQuery] = useState('');
  const [topSearchOpen, setTopSearchOpen] = useState(false);

  // Modais do fluxo Capa Teste Full
  const [workflowModal, setWorkflowModal] = useState<SinncWorkflowModalKind>(null);
  const [workflowInitialPasta, setWorkflowInitialPasta] = useState<PastaVisaItem | null>(null);
  const [workflowInitialServicoId, setWorkflowInitialServicoId] = useState<string | null>(null);
  const [prefeituraModalOpen, setPrefeituraModalOpen] = useState(false);

  // Modais originais do Laboratório (sem alterar telas do Lab)
  const [labSolicitarPasta, setLabSolicitarPasta] = useState<PastaVisaItem | null>(null);
  const [labSolicitarOpen, setLabSolicitarOpen] = useState(false);
  const [termoColetaModal, setTermoColetaModal] = useState<{
    amostra?: AmostraLaboratorioItem | null;
    solicitacao?: SolicitacaoLaudoPotabilidadeItem | null;
  } | null>(null);
  const [laudoOficialModal, setLaudoOficialModal] = useState<{
    amostra?: AmostraLaboratorioItem | null;
    solicitacao?: SolicitacaoLaudoPotabilidadeItem | null;
  } | null>(null);

  // Perfis externos para resolução de escopo (Munícipe, Contribuinte, Contabilidade)
  const [contabilidades, setContabilidades] = useState<ContabilidadeProfile[]>(() => {
    const local = safeReadLocalArray<ContabilidadeProfile>('visa_contabilidades_lab');
    return local.length > 0 ? local : INITIAL_CONTABILIDADES;
  });
  const [contribuintes, setContribuintes] = useState<ContribuinteProfile[]>(() => {
    const local = safeReadLocalArray<ContribuinteProfile>('visa_contribuintes');
    return local.length > 0 ? local : INITIAL_CONTRIBUINTES;
  });
  const [cidadaos, setCidadaos] = useState<CidadaoProfile[]>(() => {
    const local = safeReadLocalArray<CidadaoProfile>('visa_cidadaos');
    return local.length > 0 ? local : INITIAL_CIDADAOS;
  });

  // Estados unificados sincronizados
  const [pastas, setPastas] = useState<PastaVisaItem[]>(() => loadAllPastasUnificadas());
  const [alvaras, setAlvaras] = useState<AlvaraSanitarioItem[]>(() => loadAllAlvarasUnificados());
  const [habiteSeList, setHabiteSeList] = useState<HabiteSeRegistroItem[]>(() => loadHabiteSeRegistros());
  const [pasList, setPasList] = useState<PasJuridicoItem[]>(() => loadPasJuridico());
  const [solicitacoesLab, setSolicitacoesLab] = useState<SolicitacaoLaudoPotabilidadeItem[]>(() =>
    getSolicitacoesPotabilidade()
  );

  const [metaVersion, setMetaVersion] = useState(0);
  const [selectedClientDoc, setSelectedClientDoc] = useState<string | null>(null);

  const refreshUnifiedState = () => {
    setPastas(loadAllPastasUnificadas());
    setAlvaras(loadAllAlvarasUnificados());
    setHabiteSeList(loadHabiteSeRegistros());
    setPasList(loadPasJuridico());
    setSolicitacoesLab(getSolicitacoesPotabilidade());
    const localContab = safeReadLocalArray<ContabilidadeProfile>('visa_contabilidades_lab');
    if (localContab.length > 0) setContabilidades(localContab);
    const localContrib = safeReadLocalArray<ContribuinteProfile>('visa_contribuintes');
    if (localContrib.length > 0) setContribuintes(localContrib);
    const localCid = safeReadLocalArray<CidadaoProfile>('visa_cidadaos');
    if (localCid.length > 0) setCidadaos(localCid);
    setMetaVersion((v) => v + 1);
  };

  useEffect(() => {
    void syncPastasFromSupabaseUnificadas().then(setPastas);
    void syncAlvarasFromSupabaseUnificados().then(setAlvaras);
    void syncHabiteSeFromSupabase().then(setHabiteSeList);
    void syncPasFromSupabase().then(setPasList);
    void fetchSolicitacoesPotabilidadeFromSupabase().then((res) => {
      if (res) setSolicitacoesLab(res);
    });
    void fetchContabilidadesFromSupabase().then((res) => {
      if (res && res.length > 0) setContabilidades(res);
    });
    void fetchContribuintesFromSupabase().then((res) => {
      if (res && res.length > 0) setContribuintes(res);
    });
    void fetchCidadaosFromSupabase().then((res) => {
      if (res && res.length > 0) setCidadaos(res);
    });

    void syncCapaAgendaFromSupabase().then(() => setMetaVersion((v) => v + 1));

    const unsubLab = subscribeSolicitacoesPotabilidade(() => {
      setSolicitacoesLab(getSolicitacoesPotabilidade());
    });
    const unsubAgenda = subscribeCapaAgendaRealtime(() => {
      setMetaVersion((v) => v + 1);
    });
    const onCustomSync = () => refreshUnifiedState();
    const onMetaSync = () => setMetaVersion((v) => v + 1);
    window.addEventListener('visa_pasta_updated', onCustomSync);
    window.addEventListener('visa_alvara_updated', onCustomSync);
    window.addEventListener('visa_habite_se_updated', onCustomSync);
    window.addEventListener('visa_pas_updated', onCustomSync);
    window.addEventListener('visa_contabilidades_updated', onCustomSync);
    window.addEventListener('visa_contribuintes_updated', onCustomSync);
    window.addEventListener('visa_contab_meta_updated', onMetaSync);
    window.addEventListener('visa_ccpu_estoque_updated', onMetaSync);
    window.addEventListener(CAPA_AGENDA_EVENT, onMetaSync);
    window.addEventListener('storage', onMetaSync);
    return () => {
      unsubLab();
      unsubAgenda();
      window.removeEventListener('visa_pasta_updated', onCustomSync);
      window.removeEventListener('visa_alvara_updated', onCustomSync);
      window.removeEventListener('visa_habite_se_updated', onCustomSync);
      window.removeEventListener('visa_pas_updated', onCustomSync);
      window.removeEventListener('visa_contabilidades_updated', onCustomSync);
      window.removeEventListener('visa_contribuintes_updated', onCustomSync);
      window.removeEventListener('visa_contab_meta_updated', onMetaSync);
      window.removeEventListener('visa_ccpu_estoque_updated', onMetaSync);
      window.removeEventListener(CAPA_AGENDA_EVENT, onMetaSync);
      window.removeEventListener('storage', onMetaSync);
    };
  }, []);

  const rawExternalScope = useMemo(
    () => resolveUserExternalScope(currentUser, contabilidades, contribuintes, cidadaos),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentUser, contabilidades, contribuintes, cidadaos, pastas, metaVersion]
  );

  const externalScope = useMemo(() => {
    if (
      rawExternalScope.mode === 'CONTABILIDADE' &&
      selectedClientDoc &&
      rawExternalScope.allowedDocs.includes(selectedClientDoc)
    ) {
      return {
        ...rawExternalScope,
        allowedDocs: [selectedClientDoc],
        allPortfolioDocs: rawExternalScope.allowedDocs,
        selectedClientDoc,
        primaryDoc: selectedClientDoc,
      };
    }
    return {
      ...rawExternalScope,
      selectedClientDoc: null,
      allPortfolioDocs: rawExternalScope.allowedDocs,
    };
  }, [rawExternalScope, selectedClientDoc]);

  const activeClientMeta = useMemo(() => {
    if (rawExternalScope.mode !== 'CONTABILIDADE' || !selectedClientDoc) return null;
    return rawExternalScope.contabilidadeClientes?.find((c) => c.docLimpo === selectedClientDoc) || null;
  }, [rawExternalScope, selectedClientDoc]);

  const portfolioPastas = useMemo(() => {
    if (rawExternalScope.mode !== 'CONTABILIDADE') return scopedPastasPlaceholder();
    return pastas.filter((pt) => docMatchesExternalScope(pt.cpf_cnpj_limpo || pt.cnpj_cpf, rawExternalScope));
  }, [pastas, rawExternalScope]);

  const portfolioAlvaras = useMemo(() => {
    if (rawExternalScope.mode !== 'CONTABILIDADE') return [];
    return alvaras.filter((a) => docMatchesExternalScope(a.cpf_cnpj_limpo || a.cnpj_cpf, rawExternalScope));
  }, [alvaras, rawExternalScope]);

  const portfolioProcessos = useMemo(() => {
    if (rawExternalScope.mode !== 'CONTABILIDADE') return [];
    return processos.filter((p) => docMatchesExternalScope(p.cpf_cnpj_limpo || p.cnpj_cpf, rawExternalScope));
  }, [processos, rawExternalScope]);

  function scopedPastasPlaceholder() {
    return [] as PastaVisaItem[];
  }

  const isFeirante =
    currentUser?.categoria_contribuinte === 'FEIRANTE' ||
    (currentUser?.cargo || '').toUpperCase().includes('FEIRANTE');

  // Conjuntos de abas e botões laterais estritamente permitidos para usuários externos
  const allowedExternalTabs = useMemo<Set<SinncWorkspaceTabId> | null>(() => {
    if (!externalScope.isExternal) return null;
    if (externalScope.mode === 'CIDADAO') {
      return new Set<SinncWorkspaceTabId>([
        'painel',
        'municipe',
        'cadastros',
        'processos',
        'consulta_alvara',
        'certidoes',
      ]);
    }
    if (externalScope.mode === 'CONTRIBUINTE') {
      const tabs: SinncWorkspaceTabId[] = [
        'painel',
        'municipe',
        'cadastros',
        'processos',
        'licenciamento',
        'laboratorio',
        'consulta_alvara',
        'certidoes',
      ];
      if (isFeirante) tabs.push('temporada');
      return new Set<SinncWorkspaceTabId>(tabs);
    }
    // CONTABILIDADE
    return new Set<SinncWorkspaceTabId>([
      'painel',
      'contador',
      'cadastros',
      'processos',
      'licenciamento',
      'laboratorio',
      'temporada',
      'consulta_alvara',
      'certidoes',
    ]);
  }, [externalScope.isExternal, externalScope.mode, isFeirante]);

  // Ao trocar de usuário/perfil, redefine a tela inicial e limpa seleções anteriores
  useEffect(() => {
    setSelectedPasta(null);
    setSelectedProcesso(null);
    setSelectedClientDoc(null);
    setOpenExtraTabs([]);
    if (rawExternalScope.mode === 'CONTABILIDADE') {
      setActiveTab('contador');
    } else if (rawExternalScope.mode === 'CIDADAO' || rawExternalScope.mode === 'CONTRIBUINTE') {
      setActiveTab('municipe');
    } else {
      setActiveTab('painel');
    }
  }, [currentUser?.id, rawExternalScope.mode]);

  // Filtragem estrita de dados por perfil externo (Munícipe = próprio CPF; Contribuinte = próprio CNPJ/CPF; Contabilidade = carteira)
  const scopedPastas = useMemo(() => {
    if (!externalScope.isExternal) return pastas;
    return pastas.filter((pt) => docMatchesExternalScope(pt.cpf_cnpj_limpo || pt.cnpj_cpf, externalScope));
  }, [pastas, externalScope]);

  const scopedAlvaras = useMemo(() => {
    if (!externalScope.isExternal) return alvaras;
    return alvaras.filter((a) => docMatchesExternalScope(a.cpf_cnpj_limpo || a.cnpj_cpf, externalScope));
  }, [alvaras, externalScope]);

  const scopedProcessos = useMemo(() => {
    if (!externalScope.isExternal) return processos;
    const userEmail = currentUser?.email?.trim().toLowerCase() || '';
    return processos.filter((p) => {
      if (docMatchesExternalScope(p.cpf_cnpj_limpo || p.cnpj_cpf, externalScope)) return true;
      if (externalScope.mode === 'CIDADAO' && userEmail) {
        return (
          p.email?.trim().toLowerCase() === userEmail ||
          p.solicitante_contato?.trim().toLowerCase() === userEmail
        );
      }
      return false;
    });
  }, [processos, externalScope, currentUser?.email]);

  const scopedFiscalizacoes = useMemo(() => {
    if (!externalScope.isExternal) return fiscalizacoes;
    return fiscalizacoes.filter((f) =>
      docMatchesExternalScope(f.cpf_cnpj_limpo || f.estabelecimento?.cnpjCpf, externalScope)
    );
  }, [fiscalizacoes, externalScope]);

  const scopedAmostras = useMemo(() => {
    if (!externalScope.isExternal) return amostrasLaboratorio;
    if (externalScope.mode === 'CIDADAO') return [];
    return amostrasLaboratorio.filter((a) => docMatchesExternalScope(a.cnpj_cpf, externalScope));
  }, [amostrasLaboratorio, externalScope]);

  const scopedSolicitacoesLab = useMemo(() => {
    if (!externalScope.isExternal) return solicitacoesLab;
    if (externalScope.mode === 'CIDADAO') return [];
    return solicitacoesLab.filter((s) => docMatchesExternalScope(s.cnpj_cpf, externalScope));
  }, [solicitacoesLab, externalScope]);

  const scopedFeiras = useMemo(() => {
    if (!externalScope.isExternal) return feiras;
    return feiras.filter((f) =>
      docMatchesExternalScope(f.cpf_cnpj_limpo || f.cnpj || f.cpf, externalScope)
    );
  }, [feiras, externalScope]);

  const scopedEscala = useMemo(
    () => (externalScope.isExternal ? [] : escala),
    [externalScope.isExternal, escala]
  );

  const scopedHabiteSe = useMemo(() => {
    if (!externalScope.isExternal) return habiteSeList;
    return habiteSeList.filter((h) => docMatchesExternalScope(h.cpf_cnpj_limpo || h.cnpj_cpf, externalScope));
  }, [habiteSeList, externalScope]);

  const scopedPas = useMemo(() => {
    if (!externalScope.isExternal) return pasList;
    return pasList.filter((p) => docMatchesExternalScope(p.cpf_cnpj_limpo || p.cnpj_cpf, externalScope));
  }, [pasList, externalScope]);

  const scopedPontosColeta = useMemo(
    () => (externalScope.isExternal ? [] : pontosColeta),
    [externalScope.isExternal, pontosColeta]
  );

  const scopedUsers = useMemo(
    () => (externalScope.isExternal ? (currentUser ? [currentUser] : []) : users),
    [externalScope.isExternal, currentUser, users]
  );

  const metrics = useMemo(
    () =>
      computeSinncMetrics(
        currentUser,
        scopedProcessos,
        scopedFiscalizacoes,
        scopedAmostras,
        scopedFeiras,
        scopedEscala,
        scopedPastas,
        scopedAlvaras,
        scopedHabiteSe,
        scopedPas,
        scopedSolicitacoesLab,
        externalScope.isExternal
      ),
    [
      currentUser,
      scopedProcessos,
      scopedFiscalizacoes,
      scopedAmostras,
      scopedFeiras,
      scopedEscala,
      scopedPastas,
      scopedAlvaras,
      scopedHabiteSe,
      scopedPas,
      scopedSolicitacoesLab,
      externalScope.isExternal,
    ]
  );

  const visiblePinnedTabs = useMemo(() => {
    const base = allowedExternalTabs
      ? SINNC_PINNED_TABS.filter((t) => allowedExternalTabs.has(t.id))
      : SINNC_PINNED_TABS;
    if (!externalScope.isExternal) return base;
    return base.map((t) => {
      if (t.id === 'painel') {
        return {
          ...t,
          label:
            externalScope.mode === 'CONTABILIDADE'
              ? 'Painel da Carteira'
              : 'Meu Painel',
        };
      }
      if (t.id === 'consulta_alvara') {
        return {
          ...t,
          label:
            externalScope.mode === 'CONTABILIDADE'
              ? 'Alvarás da Carteira'
              : 'Meus Alvarás',
        };
      }
      if (t.id === 'certidoes') {
        return { ...t, label: 'Minhas Certidões' };
      }
      if (t.id === 'temporada') {
        return { ...t, label: 'Feiras e Eventos' };
      }
      return t;
    });
  }, [allowedExternalTabs, externalScope.isExternal, externalScope.mode]);

  const handleOpenTab = (tabId: SinncWorkspaceTabId) => {
    if (allowedExternalTabs && !allowedExternalTabs.has(tabId)) return;
    setSelectedPasta(null);
    if (tabId === 'configuracoes') {
      setConfigInitialSubTab('usuarios');
    }
    const isPinned = visiblePinnedTabs.some((t) => t.id === tabId);
    if (!isPinned && tabId !== 'painel') {
      const moduleId = tabId as Exclude<SinncNavId, 'painel'>;
      setOpenExtraTabs((prev) => (prev.includes(moduleId) ? prev : [...prev, moduleId]));
    }
    setActiveTab(tabId);
  };

  const handleOpenConfigAgendaColetiva = () => {
    handleOpenTab('configuracoes');
    setConfigInitialSubTab('agenda_coletiva');
  };

  const handleCloseExtraTab = (e: React.MouseEvent, tabId: Exclude<SinncNavId, 'painel'>) => {
    e.stopPropagation();
    setOpenExtraTabs((prev) => prev.filter((t) => t !== tabId));
    if (activeTab === tabId) {
      setActiveTab('painel');
    }
  };

  // Abre (ou cria) o Dossiê 360° da Pasta a partir de um Processo ou CPF/CNPJ (respeitando escopo externo)
  const handleOpenDossiePorDoc = async (doc: string, razaoFallback?: string) => {
    const limpo = cleanDoc(doc);
    if (externalScope.isExternal && (!limpo || !externalScope.allowedDocs.includes(limpo))) {
      return;
    }
    const existing = scopedPastas.find((p) => cleanDoc(p.cpf_cnpj_limpo || p.cnpj_cpf) === limpo);
    if (existing) {
      setSelectedProcesso(null);
      setSelectedPasta(existing);
      return;
    }
    if (externalScope.isExternal) return;
    if (limpo.length === 11 || limpo.length === 14) {
      const { pasta } = await obterOuCriarPastaPorCpfCnpj(limpo, {
        razao_social: razaoFallback,
        criado_por: currentUser?.nome_completo || 'Portal VISA',
      });
      refreshUnifiedState();
      setSelectedProcesso(null);
      setSelectedPasta(pasta);
    }
  };

  const handleOpenDossiePorProcesso = async (proc: ProcessoItem) => {
    const pastaNum = String(proc.numero_pasta || proc.pasta || '').trim();
    const limpo = cleanDoc(proc.cpf_cnpj_limpo || proc.cnpj_cpf);
    if (externalScope.isExternal && (!limpo || !externalScope.allowedDocs.includes(limpo))) {
      return;
    }
    const existing = scopedPastas.find(
      (p) =>
        (limpo && cleanDoc(p.cpf_cnpj_limpo || p.cnpj_cpf) === limpo) ||
        (pastaNum && getDisplayPastaNumero(p) === pastaNum)
    );
    if (existing) {
      setSelectedProcesso(null);
      setSelectedPasta(existing);
      return;
    }
    if (externalScope.isExternal) return;
    if (limpo.length === 11 || limpo.length === 14) {
      const { pasta } = await obterOuCriarPastaPorCpfCnpj(limpo, {
        razao_social: proc.razao_social || proc.nome_fantasia,
        setor: proc.setor,
        bairro: proc.bairro,
        endereco: proc.endereco,
        pasta_fisica_informada: pastaNum || undefined,
        criado_por: currentUser?.nome_completo || 'Portal VISA',
      });
      refreshUnifiedState();
      setSelectedProcesso(null);
      setSelectedPasta(pasta);
    }
  };

  const handleSolicitarLab = (pasta?: PastaVisaItem | null) => {
    if (pasta) {
      setLabSolicitarPasta(pasta);
    } else if (externalScope.isExternal) {
      setLabSolicitarPasta(
        scopedPastas[0] ||
          (externalScope.primaryDoc
            ? {
                id: 'temp-ext',
                cnpj_cpf: formatDoc(externalScope.primaryDoc),
                pasta: '',
                razao_social: currentUser?.nome_completo || '',
                status_rf: 'ATIVA',
                alvara_atualizado: 'EM RENOVAÇÃO',
                setor: 'VIGILÂNCIA SANITÁRIA',
              }
            : null)
      );
    } else {
      setLabSolicitarPasta(null);
    }
    setLabSolicitarOpen(true);
  };

  const handleSolicitarLabDeProcesso = async (proc: ProcessoItem) => {
    const limpo = cleanDoc(proc.cpf_cnpj_limpo || proc.cnpj_cpf);
    const existing = scopedPastas.find((p) => cleanDoc(p.cpf_cnpj_limpo || p.cnpj_cpf) === limpo);
    if (existing) {
      handleSolicitarLab(existing);
    } else {
      setLabSolicitarPasta({
        id: 'temp',
        cnpj_cpf: proc.cnpj_cpf,
        pasta: proc.numero_pasta || proc.pasta || '',
        razao_social: proc.razao_social,
        status_rf: 'ATIVA',
        alvara_atualizado: 'EM RENOVAÇÃO',
        setor: proc.setor || 'VIGILÂNCIA SANITÁRIA',
        endereco: proc.endereco,
        bairro: proc.bairro,
        telefone: proc.telefone,
        email: proc.email,
      });
      setLabSolicitarOpen(true);
    }
  };

  const handleEmitirAlvaraDeProcesso = async (proc: ProcessoItem) => {
    if (externalScope.isExternal) return;
    const limpo = cleanDoc(proc.cpf_cnpj_limpo || proc.cnpj_cpf);
    let pastaAlvo = pastas.find((p) => cleanDoc(p.cpf_cnpj_limpo || p.cnpj_cpf) === limpo);
    if (!pastaAlvo && (limpo.length === 11 || limpo.length === 14)) {
      const res = await obterOuCriarPastaPorCpfCnpj(limpo, {
        razao_social: proc.razao_social,
        setor: proc.setor,
        pasta_fisica_informada: proc.pasta,
      });
      pastaAlvo = res.pasta;
    }
    if (!pastaAlvo) return;
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    const res = await gerarAlvaraDeProcessoDeferido({
      processo: proc,
      pasta: pastaAlvo,
      validade: d.toISOString().slice(0, 10),
      currentUser,
    });
    await onSaveProcesso(res.processoAtualizado);
    refreshUnifiedState();
  };

  const handleInstaurarPasDeProcesso = async (proc: ProcessoItem) => {
    if (externalScope.isExternal) return;
    const limpo = cleanDoc(proc.cpf_cnpj_limpo || proc.cnpj_cpf);
    let pastaAlvo = pastas.find((p) => cleanDoc(p.cpf_cnpj_limpo || p.cnpj_cpf) === limpo);
    if (!pastaAlvo && (limpo.length === 11 || limpo.length === 14)) {
      const res = await obterOuCriarPastaPorCpfCnpj(limpo, {
        razao_social: proc.razao_social,
        setor: proc.setor,
        pasta_fisica_informada: proc.pasta,
      });
      pastaAlvo = res.pasta;
    }
    if (!pastaAlvo) return;
    const res = await instaurarPasDeHistorico({
      pasta: pastaAlvo,
      processoOrigem: proc,
      enquadramentoLegal: 'LC Municipal / Código Sanitário (Art. 158) e Lei Estadual 6.320/83',
      resumoFatos: `Instaurado a partir do processo ${proc.num_processo} (${proc.assunto}).`,
      currentUser,
    });
    if (res.processoAtualizado) {
      await onSaveProcesso(res.processoAtualizado);
    }
    refreshUnifiedState();
  };

  // Resultados instantâneos da busca global superior (estritamente dentro do escopo permitido, ignorando pontos, acentos e símbolos)
  const topSearchHits = useMemo(() => {
    const tq = topSearchQuery.trim();
    if (!tq) return { pastas: [] as PastaVisaItem[], processos: [] as ProcessoItem[] };
    return {
      pastas: scopedPastas
        .filter((pt) =>
          matchesFuzzySearch(tq, [
            getDisplayPastaNumero(pt),
            pt.pasta,
            pt.numero_pasta,
            pt.pasta_referencia_anterior,
            pt.razao_social,
            pt.cnpj_cpf,
            pt.cpf_cnpj_limpo,
            pt.setor,
            pt.bairro,
            pt.endereco,
            pt.cnae_principal,
          ])
        )
        .slice(0, 5),
      processos: scopedProcessos
        .filter((p) =>
          matchesFuzzySearch(tq, [
            p.num_processo,
            p.razao_social,
            p.numero_pasta,
            p.pasta,
            p.cnpj_cpf,
            p.assunto,
            p.bairro,
            p.setor,
          ])
        )
        .slice(0, 5),
    };
  }, [topSearchQuery, scopedPastas, scopedProcessos]);

  const hasAlmoxarifadoAccess = userHasAccessToAlmoxarifado(currentUser);
  const almoxAlertsSummary = useMemo(() => {
    if (!hasAlmoxarifadoAccess || externalScope.isExternal) {
      return { totalAlertasUnicos: 0, criticosCount: 0 };
    }
    const scope = getUserAlmoxarifadoScope(currentUser);
    const allItens = getLocalCcpuEstoqueItens();
    const scopedItens = scope.hasFullControl
      ? allItens
      : allItens.filter(
          (item) => normalizeSetorAlmoxarifado(item.setor) === normalizeSetorAlmoxarifado(scope.allowedSetor)
        );
    return getCcpuEstoqueAlertsSummary(scopedItens);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAlmoxarifadoAccess, externalScope.isExternal, currentUser, metaVersion, activeTab]);

  const agendaHojeSummary = useMemo(() => {
    if (externalScope.isExternal) {
      return {
        todayIso: '',
        tomorrowIso: '',
        individualHojeCount: 0,
        vistoriasHojeCount: 0,
        coletivaHojeCount: 0,
        aniversariosHojeNomes: [],
        totalHoje: 0,
        temCompromissoHoje: false,
        individualAmanhaCount: 0,
        vistoriasAmanhaCount: 0,
        coletivaAmanhaCount: 0,
        aniversariosAmanhaNomes: [],
        totalAmanha: 0,
        temCompromissoAmanha: false,
      };
    }
    return getAgendaHojeSummary({
      currentUser,
      users: scopedUsers,
      processos: scopedProcessos,
      escala: scopedEscala,
      agendaItens: loadCapaAgendaItens(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    externalScope.isExternal,
    currentUser,
    scopedUsers,
    scopedProcessos,
    scopedEscala,
    metaVersion,
    activeTab,
  ]);

  const hasAgendaHoje = !externalScope.isExternal && agendaHojeSummary.temCompromissoHoje;
  const hasAgendaAmanha =
    !externalScope.isExternal && !hasAgendaHoje && agendaHojeSummary.temCompromissoAmanha;

  const allNavItems: {
    id: SinncNavId;
    label: string;
    icon: React.ReactNode;
    count?: number;
    countTone?: 'default' | 'warning' | 'orange' | 'critical';
    restricted?: boolean;
    title?: string;
  }[] = [
    { id: 'buscar', label: 'Buscar', icon: <Search className="w-4 h-4 stroke-[1.75]" /> },
    { id: 'painel', label: 'Painel', icon: <LayoutGrid className="w-4 h-4 stroke-[1.75]" /> },
    {
      id: 'tarefas',
      label: 'Tarefas',
      icon: <CheckSquare className="w-4 h-4 stroke-[1.75]" />,
      count: metrics.minhasTarefas.length,
    },
    {
      id: 'agenda',
      label: 'Agenda',
      icon: (
        <Calendar
          className={`w-4 h-4 ${
            hasAgendaHoje
              ? 'stroke-[2] text-[#DC2626]'
              : hasAgendaAmanha
              ? 'stroke-[2] text-[#EA580C]'
              : 'stroke-[1.75]'
          }`}
        />
      ),
      count: hasAgendaHoje
        ? agendaHojeSummary.totalHoje
        : hasAgendaAmanha
        ? agendaHojeSummary.totalAmanha
        : metrics.inspecoesAgendadas,
      countTone: hasAgendaHoje
        ? 'critical'
        : hasAgendaAmanha
        ? 'orange'
        : 'default',
      title: hasAgendaHoje
        ? `Agenda · ${agendaHojeSummary.totalHoje} compromisso(s)/evento(s) hoje`
        : hasAgendaAmanha
        ? `Agenda · ${agendaHojeSummary.totalAmanha} compromisso(s)/evento(s) para amanhã`
        : 'Agenda',
    },
    {
      id: 'cadastros',
      label:
        externalScope.mode === 'CONTABILIDADE'
          ? 'Empresas'
          : externalScope.isExternal
          ? 'Minha Pasta'
          : 'Pastas',
      icon: <Database className="w-4 h-4 stroke-[1.75]" />,
      count: scopedPastas.length,
    },
    {
      id: 'licenciamento',
      label: externalScope.isExternal ? 'Alvarás' : 'Licenças',
      icon: <FileCheck2 className="w-4 h-4 stroke-[1.75]" />,
      count: metrics.licenciamentosAndamento.length,
    },
    {
      id: 'fiscalizacao',
      label: 'Fiscalização',
      icon: <ShieldCheck className="w-4 h-4 stroke-[1.75]" />,
      count: scopedFiscalizacoes.length,
    },
    {
      id: 'processos',
      label: 'Processos',
      icon: <FolderKanban className="w-4 h-4 stroke-[1.75]" />,
      count: scopedProcessos.length,
    },
    { id: 'municipe', label: externalScope.mode === 'CONTRIBUINTE' ? 'Minha Empresa' : 'Munícipe', icon: <User className="w-4 h-4 stroke-[1.75]" /> },
    { id: 'contador', label: 'Contador', icon: <Calculator className="w-4 h-4 stroke-[1.75]" /> },
    {
      id: 'laboratorio',
      label: 'Laboratório',
      icon: <FlaskConical className="w-4 h-4 stroke-[1.75]" />,
      count: metrics.amostrasAguardando,
    },
    {
      id: 'ccpu',
      label: 'CCPU',
      icon: <Bug className="w-4 h-4 stroke-[1.75]" />,
      count: metrics.ccpuLocais.length,
    },
    {
      id: 'ccpu_almoxarifado',
      label: 'Almoxarifado',
      icon: <Package className="w-4 h-4 stroke-[1.75]" />,
      count: hasAlmoxarifadoAccess && almoxAlertsSummary.totalAlertasUnicos > 0 ? almoxAlertsSummary.totalAlertasUnicos : undefined,
      countTone: almoxAlertsSummary.criticosCount > 0 ? 'critical' : almoxAlertsSummary.totalAlertasUnicos > 0 ? 'warning' : 'default',
      restricted: !hasAlmoxarifadoAccess,
    },
    { id: 'relatorios', label: 'Relatórios', icon: <BarChart3 className="w-4 h-4 stroke-[1.75]" /> },
    { id: 'gestao', label: 'Diretoria', icon: <Briefcase className="w-4 h-4 stroke-[1.75]" /> },
    { id: 'configuracoes', label: 'Config', icon: <Settings className="w-4 h-4 stroke-[1.75]" /> },
  ];

  const navItems = useMemo(
    () => (allowedExternalTabs ? allNavItems.filter((item) => allowedExternalTabs.has(item.id)) : allNavItems),
    [allowedExternalTabs, allNavItems]
  );

  const getTabIcon = (id: SinncWorkspaceTabId) => {
    if (id === 'painel') return <Home className="w-3 h-3 text-slate-500" />;
    if (id === 'temporada') return <Calendar className="w-3 h-3 text-slate-500" />;
    if (id === 'certidoes') return <FileText className="w-3 h-3 text-slate-500" />;
    if (id === 'consulta_alvara') return <Award className="w-3 h-3 text-slate-500" />;
    return null;
  };

  const syncedSelectedProcesso = useMemo(() => {
    if (!selectedProcesso) return null;
    return scopedProcessos.find((p) => p.id === selectedProcesso.id) || null;
  }, [selectedProcesso, scopedProcessos]);

  const syncedSelectedPasta = useMemo(() => {
    if (!selectedPasta) return null;
    return scopedPastas.find((p) => p.id === selectedPasta.id) || null;
  }, [selectedPasta, scopedPastas]);

  return (
    <div className="sinnc-portal h-screen h-[100dvh] w-full flex flex-col bg-[#eef1f5] text-slate-800 overflow-hidden select-none sm:select-auto">
      {/* Barra Superior Institucional Minimalista + Busca Global por Pasta/CPF/CNPJ */}
      <header className="h-11 bg-[#3b6d96] text-white px-3.5 flex items-center justify-between gap-4 shrink-0 border-b border-[#315b7e] relative z-30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <img
              src="https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/DVIS.2.avif"
              alt="Logo VISA - Divisão de Vigilância Sanitária"
              className="h-6 w-auto object-contain shrink-0"
              referrerPolicy="no-referrer"
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.dataset.fallback) {
                  target.dataset.fallback = '1';
                  target.src = '/brasao_bc.png';
                }
              }}
            />
            <span className="text-xs font-semibold tracking-wide whitespace-nowrap">VISA</span>
          </div>
          <span className="h-3.5 w-px bg-white/25 shrink-0 hidden sm:inline-block" aria-hidden="true" />
          <span className="text-xs font-medium text-white/95 truncate hidden md:inline">
            {externalScope.mode === 'CONTRIBUINTE'
              ? 'Área do Contribuinte · Minha Empresa'
              : externalScope.mode === 'CIDADAO'
              ? 'Portal do Munícipe · Autoatendimento'
              : externalScope.mode === 'CONTABILIDADE'
              ? 'Portal da Contabilidade · Carteira de Clientes'
              : 'Vigilância Sanitária · Modelo Full'}
          </span>
        </div>

        {/* Busca Global na Barra Superior (restrita para internos e carteira contábil) */}
        {externalScope.mode === 'CONTRIBUINTE' || externalScope.mode === 'CIDADAO' ? (
          <div className="flex-1 max-w-md hidden sm:flex items-center justify-center">
            <span className="text-[11px] text-white/85 truncate">
              Acesso exclusivo · {currentUser?.nome_completo}
            </span>
          </div>
        ) : (
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={topSearchQuery}
            onFocus={() => setTopSearchOpen(true)}
            onBlur={() => setTimeout(() => setTopSearchOpen(false), 180)}
            onChange={(e) => {
              setTopSearchQuery(e.target.value);
              setTopSearchOpen(true);
            }}
            placeholder={
              externalScope.mode === 'CONTABILIDADE'
                ? 'Buscar na carteira: empresa, CNPJ ou protocolo...'
                : 'Busca rápida: Pasta (000001 / física), CPF/CNPJ ou protocolo...'
            }
            className="w-full !pl-8 !pr-3 !py-1 !text-xs !rounded !border-0 !bg-white !text-slate-900 placeholder:text-slate-400"
          />
          {topSearchOpen && topSearchQuery.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg text-left text-slate-800 max-h-80 overflow-y-auto z-50 divide-y divide-slate-100">
              {topSearchHits.pastas.length === 0 && topSearchHits.processos.length === 0 ? (
                <div className="p-3 text-xs text-slate-500">Nenhum resultado para &quot;{topSearchQuery}&quot;.</div>
              ) : (
                <>
                  {topSearchHits.pastas.map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      onMouseDown={() => {
                        setSelectedPasta(pt);
                        setTopSearchQuery('');
                        setTopSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 hover:bg-[#f4f6f9] flex items-center justify-between gap-2 text-xs cursor-pointer text-left"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate flex items-center gap-1.5">
                          <FolderOpen className="w-3.5 h-3.5 text-[#3b6d96] shrink-0" />
                          <span>{pt.razao_social}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          Pasta {getDisplayPastaNumero(pt)} · {pt.cnpj_cpf}
                        </div>
                      </div>
                      <span className="text-[10.5px] font-medium text-[#3b6d96] shrink-0">Dossiê 360°</span>
                    </button>
                  ))}
                  {topSearchHits.processos.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onMouseDown={() => {
                        setSelectedProcesso(pr);
                        setTopSearchQuery('');
                        setTopSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 hover:bg-[#f4f6f9] flex items-center justify-between gap-2 text-xs cursor-pointer text-left"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{pr.razao_social}</div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          Proc. {pr.num_processo} · {pr.status}
                        </div>
                      </div>
                      <span className="text-[10.5px] font-medium text-slate-500 shrink-0">Processo</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          {externalScope.isExternal && (
            <button
              type="button"
              onClick={() => {
                setWorkflowInitialPasta(
                  externalScope.mode === 'CONTABILIDADE'
                    ? (selectedClientDoc ? scopedPastas[0] || null : null)
                    : scopedPastas[0] || null
                );
                setWorkflowInitialServicoId('alvara_inicial');
                setWorkflowModal('nova_demanda');
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-white text-[#285277] hover:bg-slate-100 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
              title="Abrir nova solicitação de serviço sanitário"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Solicitação</span>
            </button>
          )}
          <span className="hidden lg:inline-block text-[11px] text-white/95 px-2.5 py-0.5 rounded bg-white/15 whitespace-nowrap">
            {externalScope.mode === 'CIDADAO'
              ? `Munícipe · ${externalScope.primaryDoc ? formatDoc(externalScope.primaryDoc) : currentUser?.nome_completo || 'CPF'}`
              : externalScope.mode === 'CONTRIBUINTE'
              ? `Contribuinte · ${externalScope.primaryDoc ? formatDoc(externalScope.primaryDoc) : currentUser?.nome_completo || 'CNPJ'}`
              : externalScope.mode === 'CONTABILIDADE'
              ? activeClientMeta
                ? `Contabilidade · Foco: ${activeClientMeta.razaoSocial}`
                : `Contabilidade · ${rawExternalScope.allowedDocs.length} empresa(s)`
              : currentUser?.cargo || 'Coordenação'}
          </span>
          <button
            type="button"
            onClick={onExitMinimalPortal}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-white text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Retornar à capa do Portal VISA-BC"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>Voltar à capa</span>
          </button>
        </div>
      </header>

      {/* Corpo Principal */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Rail Lateral Minimalista */}
        <aside className="w-[74px] bg-[#f8fafc] border-r border-slate-200 flex flex-col overflow-hidden shrink-0">
          <nav className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-0.5 px-1 py-1.5">
            {navItems.map((item) => {
              const isActive = !syncedSelectedPasta && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenTab(item.id)}
                  className={`relative w-full py-2 px-1 rounded-md flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#e6eef6] text-[#285277] font-semibold'
                      : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900 font-medium'
                  }`}
                  title={item.restricted ? `${item.label} (Acesso restrito)` : item.title || item.label}
                >
                  <div className="relative">
                    {item.icon}
                    {item.restricted && (
                      <span
                        className="absolute -top-1.5 -right-2.5 w-3.5 h-3.5 rounded-full bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center"
                        aria-label="Restrito"
                      >
                        <Lock className="w-2 h-2" />
                      </span>
                    )}
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span
                        className={`absolute -top-1.5 -right-3 px-1 min-w-[16px] h-[14px] rounded text-[9px] font-semibold tabular-nums flex items-center justify-center leading-none ${
                          item.countTone === 'critical'
                            ? 'bg-[#DC2626] text-white'
                            : item.countTone === 'orange'
                            ? 'bg-[#EA580C] text-white'
                            : item.countTone === 'warning'
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-200/90 text-slate-700'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] leading-tight truncate max-w-full">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {!externalScope.isExternal && (
            <div className="shrink-0 border-t border-slate-200 p-1 bg-[#f1f5f9]">
              <button
                type="button"
                onClick={() => setPrefeituraModalOpen(true)}
                className={`w-full py-2 px-1 rounded-md flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  prefeituraModalOpen
                    ? 'bg-[#285277] text-white font-semibold'
                    : 'text-[#285277] hover:bg-[#e6eef6] font-semibold'
                }`}
                title="Prefeitura · Central de Sistemas dos Servidores (Site, GeoVISA, 1Doc, Regin, DOM, Ahgora, BC Mail, e-Publica, Geo+, RH Web e Ramais)"
              >
                <Landmark className="w-4 h-4 stroke-[1.9]" />
                <span className="text-[10px] leading-tight truncate max-w-full">
                  Prefeitura
                </span>
              </button>
            </div>
          )}
        </aside>

        {/* Área Direita: Abas + Canvas + Rodapé */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Barra de Abas Horizontais do Workspace */}
          <div className="h-9 bg-[#f4f6f9] border-b border-slate-200 flex items-end px-3 gap-1 overflow-x-auto no-scrollbar shrink-0">
            {visiblePinnedTabs.map((tab) => {
              const isActive = !syncedSelectedPasta && activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleOpenTab(tab.id)}
                  className={`h-[30px] px-3 rounded-t-md text-[11.5px] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-x border-t ${
                    isActive
                      ? 'bg-[#eef1f5] border-slate-300/90 text-slate-900 font-medium relative -mb-px pb-px'
                      : 'bg-transparent border-transparent text-slate-500 hover:text-slate-800 hover:bg-white/50'
                  }`}
                >
                  {getTabIcon(tab.id)}
                  <span>{tab.label}</span>
                </button>
              );
            })}

            {openExtraTabs.map((tabId) => {
              const isActive = !syncedSelectedPasta && activeTab === tabId;
              return (
                <div
                  key={tabId}
                  onClick={() => {
                    setSelectedPasta(null);
                    setActiveTab(tabId);
                  }}
                  className={`h-[30px] px-2.5 rounded-t-md text-[11.5px] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-x border-t ${
                    isActive
                      ? 'bg-[#eef1f5] border-slate-300/90 text-slate-900 font-medium relative -mb-px pb-px'
                      : 'bg-transparent border-transparent text-slate-500 hover:text-slate-800 hover:bg-white/50'
                  }`}
                >
                  <span>
                    {navItems.find((n) => n.id === tabId)?.label || SINNC_MODULE_LABELS[tabId]}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => handleCloseExtraTab(e, tabId)}
                    className="p-0.5 rounded hover:bg-slate-300/60 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title="Fechar aba"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            {syncedSelectedPasta && (
              <div className="h-[30px] px-3 rounded-t-md text-[11.5px] flex items-center gap-1.5 whitespace-nowrap shrink-0 border-x border-t bg-[#eef1f5] border-slate-300/90 text-[#285277] font-semibold relative -mb-px pb-px">
                <FolderOpen className="w-3 h-3" />
                <span>Dossiê Pasta {getDisplayPastaNumero(syncedSelectedPasta)}</span>
                <button
                  type="button"
                  onClick={() => setSelectedPasta(null)}
                  className="p-0.5 rounded hover:bg-slate-300/60 text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Fechar dossiê"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Barra Global de Contexto da Contabilidade (Visão Geral vs Empresa Selecionada) */}
          {rawExternalScope.mode === 'CONTABILIDADE' && (
            <div className="bg-white border-b border-slate-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                <span className="text-[11px] font-semibold text-[#285277] whitespace-nowrap">
                  Contexto da Carteira:
                </span>
                <select
                  value={selectedClientDoc || ''}
                  onChange={(e) => {
                    const nextDoc = e.target.value || null;
                    setSelectedClientDoc(nextDoc);
                    setSelectedPasta(null);
                  }}
                  className="rounded border border-slate-300 bg-[#f8fafc] px-2.5 py-1 text-xs font-medium text-slate-800 max-w-md w-full sm:w-auto"
                >
                  <option value="">
                    Visão Geral — Todas as Empresas ({rawExternalScope.contabilidadeClientes?.length || 0})
                  </option>
                  {(rawExternalScope.contabilidadeClientes || []).map((c) => (
                    <option key={c.docLimpo} value={c.docLimpo}>
                      {c.docFormatado} — {c.razaoSocial} ({c.porte})
                    </option>
                  ))}
                </select>

                {activeClientMeta && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-[#e6eef6] text-[#285277] font-semibold">
                      Porte: {activeClientMeta.porte}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                      {activeClientMeta.risco}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-medium ${
                        activeClientMeta.empresaTemAcessoProprio
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {activeClientMeta.empresaTemAcessoProprio
                        ? 'Conta própria da empresa ativa'
                        : 'Sem acesso próprio ainda'}
                    </span>
                  </div>
                )}
              </div>

              {activeClientMeta && (
                <div className="flex items-center gap-2 shrink-0">
                  {scopedPastas[0] && (
                    <button
                      type="button"
                      onClick={() => setSelectedPasta(scopedPastas[0])}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[#285277] text-[11px] font-medium cursor-pointer"
                    >
                      Dossiê 360°
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClientDoc(null);
                      setSelectedPasta(null);
                    }}
                    className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium cursor-pointer"
                  >
                    Voltar à Visão Geral
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Canvas Principal */}
          <main className="flex-1 overflow-y-auto bg-[#eef1f5] px-4 sm:px-6 py-5">
            <div className="max-w-[1380px] mx-auto">
              {syncedSelectedPasta ? (
                <SinncPastaDossie360
                  pasta={syncedSelectedPasta}
                  currentUser={currentUser}
                  externalScope={externalScope}
                  processos={scopedProcessos}
                  fiscalizacoes={scopedFiscalizacoes}
                  amostrasLaboratorio={scopedAmostras}
                  solicitacoesLab={scopedSolicitacoesLab}
                  alvaras={scopedAlvaras}
                  feiras={scopedFeiras}
                  escala={scopedEscala}
                  habiteSeList={scopedHabiteSe}
                  pasList={scopedPas}
                  onClose={() => setSelectedPasta(null)}
                  onSelectProcesso={(proc) => setSelectedProcesso(proc)}
                  onSaveProcesso={onSaveProcesso}
                  onRefreshState={refreshUnifiedState}
                  onOpenNovaDemandaPasta={(pt) => {
                    setWorkflowInitialPasta(pt);
                    setWorkflowInitialServicoId('alvara_inicial');
                    setWorkflowModal('nova_demanda');
                  }}
                  onOpenNovaVistoriaPasta={(pt) => {
                    if (externalScope.isExternal) return;
                    setWorkflowInitialPasta(pt);
                    setWorkflowModal('nova_vistoria');
                  }}
                  onOpenSolicitarLab={(pt) => handleSolicitarLab(pt)}
                  onOpenTermoColeta={(am, sol) => setTermoColetaModal({ amostra: am, solicitacao: sol })}
                  onOpenLaudoOficial={(am, sol) => setLaudoOficialModal({ amostra: am, solicitacao: sol })}
                />
              ) : activeTab === 'painel' ? (
                <SinncPainelInicio
                  currentUser={currentUser}
                  externalScope={externalScope}
                  metrics={metrics}
                  onOpenTab={handleOpenTab}
                  onSelectProcesso={(proc) => setSelectedProcesso(proc)}
                  onOpenNovaDemanda={() => {
                    setWorkflowInitialPasta(
                      externalScope.mode === 'CONTABILIDADE'
                        ? (selectedClientDoc ? scopedPastas[0] || null : null)
                        : scopedPastas[0] || null
                    );
                    setWorkflowInitialServicoId('alvara_inicial');
                    setWorkflowModal('nova_demanda');
                  }}
                  onOpenDossiePorProcesso={handleOpenDossiePorProcesso}
                />
              ) : (
                <SinncModulesViews
                  activeTab={activeTab}
                  currentUser={currentUser}
                  externalScope={externalScope}
                  metrics={metrics}
                  processos={scopedProcessos}
                  fiscalizacoes={scopedFiscalizacoes}
                  amostrasLaboratorio={scopedAmostras}
                  pontosColeta={scopedPontosColeta}
                  feiras={scopedFeiras}
                  escala={scopedEscala}
                  users={scopedUsers}
                  portfolioPastas={portfolioPastas}
                  portfolioAlvaras={portfolioAlvaras}
                  portfolioProcessos={portfolioProcessos}
                  selectedClientDoc={selectedClientDoc}
                  onSelectClientDoc={(docLimpo) => {
                    setSelectedClientDoc(docLimpo);
                    setSelectedPasta(null);
                  }}
                  onSelectProcesso={(proc) => setSelectedProcesso(proc)}
                  onSaveProcesso={onSaveProcesso}
                  onOpenDossiePasta={(pt) => setSelectedPasta(pt)}
                  onOpenDossiePorProcesso={handleOpenDossiePorProcesso}
                  onOpenDossiePorDoc={handleOpenDossiePorDoc}
                  onOpenWorkflowModal={(kind, pt, servicoId) => {
                    if (externalScope.isExternal && kind === 'nova_vistoria') return;
                    setWorkflowInitialPasta(pt || null);
                    setWorkflowInitialServicoId(servicoId || null);
                    setWorkflowModal(kind);
                  }}
                  onOpenSolicitarLab={handleSolicitarLab}
                  onOpenTermoColeta={(am, sol) => setTermoColetaModal({ amostra: am, solicitacao: sol })}
                  onOpenLaudoOficial={(am, sol) => setLaudoOficialModal({ amostra: am, solicitacao: sol })}
                  onSaveUser={onSaveUser}
                  onDeleteUser={onDeleteUser}
                  onSaveEscalaItem={onSaveEscalaItem}
                  onDeleteEscalaItem={onDeleteEscalaItem}
                  onOpenConfigAgendaColetiva={handleOpenConfigAgendaColetiva}
                  configInitialSubTab={configInitialSubTab}
                  onRefreshState={refreshUnifiedState}
                  onNavigateClassic={onNavigateClassic}
                  compactDensity={compactDensity}
                  setCompactDensity={setCompactDensity}
                />
              )}
            </div>
          </main>

          {/* Rodapé Discreto Institucional */}
          <footer className="h-7 bg-[#f8fafc] border-t border-slate-200 px-4 flex items-center justify-between gap-4 text-[10.5px] text-slate-500 shrink-0">
            <span className="truncate">VISA-BC · Entrelaçamento Pasta VISA (Opção A Híbrida)</span>
            <span className="hidden sm:inline truncate">
              {externalScope.isExternal ? externalScope.label : `Profissional: ${currentUser?.nome_completo || 'Coordenação VISA'}`}
            </span>
            <span className="truncate">
              Divisão de Vigilância Sanitária · Balneário Camboriú
            </span>
          </footer>
        </div>
      </div>

      {/* Drawer Lateral de Detalhe e Parecer */}
      <SinncProcessoDrawer
        processo={syncedSelectedProcesso}
        currentUser={currentUser}
        externalScope={externalScope}
        onClose={() => setSelectedProcesso(null)}
        onSaveProcesso={onSaveProcesso}
        onOpenDossiePorProcesso={handleOpenDossiePorProcesso}
        onEmitirAlvaraDeProcesso={handleEmitirAlvaraDeProcesso}
        onInstaurarPasDeProcesso={handleInstaurarPasDeProcesso}
        onSolicitarLabDeProcesso={handleSolicitarLabDeProcesso}
      />

      {/* Modais de Fluxo Completo Capa Teste */}
      <SinncDemoWorkflowModals
        modalKind={workflowModal}
        initialPasta={workflowInitialPasta}
        initialServicoId={workflowInitialServicoId}
        currentUser={currentUser}
        externalScope={externalScope}
        users={scopedUsers}
        onClose={() => {
          setWorkflowModal(null);
          setWorkflowInitialPasta(null);
          setWorkflowInitialServicoId(null);
          refreshUnifiedState();
        }}
        onSaveProcesso={onSaveProcesso}
        onSaveFiscalizacao={onSaveFiscalizacao}
        onSaveEscalaItem={onSaveEscalaItem}
        onSaveFeirante={onSaveFeirante}
        onCreatedPasta={() => refreshUnifiedState()}
      />

      {/* Modal Original do Laboratório (Sem Alterar Nenhuma Tela do Laboratório) */}
      {labSolicitarOpen && (
        <SolicitacaoLaudoPotabilidadeModule
          isModal
          currentUser={currentUser}
          initialCnpj={labSolicitarPasta?.cnpj_cpf}
          initialRazao={labSolicitarPasta?.razao_social}
          initialEndereco={labSolicitarPasta?.endereco}
          initialBairro={labSolicitarPasta?.bairro}
          initialTelefone={labSolicitarPasta?.telefone}
          initialEmail={labSolicitarPasta?.email}
          onSaveProcesso={onSaveProcesso}
          onClose={() => {
            setLabSolicitarOpen(false);
            setLabSolicitarPasta(null);
            refreshUnifiedState();
          }}
        />
      )}

      {termoColetaModal && (
        <RelatorioColetaAguaModal
          isOpen
          onClose={() => setTermoColetaModal(null)}
          amostra={termoColetaModal.amostra}
          solicitacao={termoColetaModal.solicitacao}
        />
      )}

      {laudoOficialModal && (
        <LaudoOficialAguaModal
          isOpen
          onClose={() => setLaudoOficialModal(null)}
          amostra={laudoOficialModal.amostra}
          solicitacao={laudoOficialModal.solicitacao}
        />
      )}

      <SinncPrefeituraModal
        isOpen={prefeituraModalOpen}
        currentUser={currentUser}
        onClose={() => setPrefeituraModalOpen(false)}
        onNavigateClassic={onNavigateClassic}
      />
    </div>
  );
};
