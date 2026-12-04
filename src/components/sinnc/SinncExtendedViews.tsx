import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALMOXARIFADO_SETORES_PADRAO,
  AlmoxarifadoSetor,
  AlvaraSanitarioItem,
  AmostraLaboratorioItem,
  CidadaoProfile,
  ContabilidadeProfile,
  ContribuinteProfile,
  DocumentoContabilidade,
  EscalaItem,
  MODULOS_SISTEMA,
  PRESET_PAGINAS,
  PastaVisaItem,
  PontoColetaLaboratorio,
  PorteEmpresa,
  ProcessoItem,
  SolicitacaoLaudoPotabilidadeItem,
  TramitacaoItem,
  UserNivelAcesso,
  UserProfile,
  UserRole,
  UserSetor,
  getUserAlmoxarifadoScope,
} from '../../types';
import {
  ChecklistStatusValue,
  ExternalUserScope,
  SinncDashboardMetrics,
  diffDaysFromToday,
  formatShortBrDate,
  getChecklistTemplateByPorte,
  inferPorteEmpresa,
  loadContabChecklistState,
  loadContabClientesMeta,
  safeReadLocalArray,
  saveContabChecklistItemStatus,
  saveContabClienteMeta,
} from './sinncTypes';
import {
  cleanDoc,
  formatDoc,
  getDisplayPastaNumero,
  isValidDocLength,
  loadAllPastasUnificadas,
  obterOuCriarPastaPorCpfCnpj,
  upsertContribuinteFromCnpjOrForm,
} from '../../lib/pastaVisaService';
import { fetchCnpj } from '../../lib/cnpjService';
import { INITIAL_CONTABILIDADES, INITIAL_CONTRIBUINTES } from '../../data/mockData';
import {
  fetchCidadaosFromSupabase,
  fetchContabilidadesFromSupabase,
  fetchContribuintesFromSupabase,
  fetchDocumentosContabilidadeFromSupabase,
  saveCidadaoToSupabase,
  saveContabilidadeToSupabase,
  saveContribuinteToSupabase,
  saveDocumentoContabilidadeToSupabase,
} from '../../lib/supabaseService';
import { SinncWorkflowModalKind } from './SinncDemoWorkflowModals';
import { SinncAgendaColetivaConfigPanel } from './SinncAgendaColetivaConfigPanel';
import { canUserManageCollectiveAgenda } from '../../lib/capaAgendaService';
import {
  adicionarSetorAlmoxarifado,
  getAlmoxarifadoSetoresDisponiveis,
  normalizeSetorAlmoxarifado,
} from '../../lib/ccpuEstoqueService';
import {
  ArrowUpRight,
  Award,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  Droplet,
  Edit2,
  FileCheck2,
  FileText,
  FlaskConical,
  FolderOpen,
  Lock,
  Paperclip,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

// Helpers locais compartilhados (mantendo sincronia 100% com o Portal Clássico)
const LS_CONTABILIDADES = 'visa_contabilidades_lab';
const LS_CONTRIBUINTES = 'visa_contribuintes';
const LS_CIDADAO = 'visa_cidadaos';
const LS_DOCS_CONTAB = 'visa_documentos_contabilidade';

function saveLocalArray<T>(key: string, items: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

// ============================================================================
// 1. PORTAL DO MUNÍCIPE & CONTRIBUINTE (ESTÉTICA CAPA TESTE)
// ============================================================================
interface SinncMunicipeViewProps {
  currentUser: UserProfile | null;
  externalScope?: ExternalUserScope;
  metrics: SinncDashboardMetrics;
  processos: ProcessoItem[];
  onSelectProcesso: (proc: ProcessoItem) => void;
  onSaveProcesso: (proc: ProcessoItem) => Promise<void> | void;
  onOpenDossiePorDoc: (doc: string, razaoFallback?: string) => void;
  onOpenWorkflowModal: (kind: SinncWorkflowModalKind, initialPasta?: PastaVisaItem | null, initialServicoId?: string | null) => void;
  onOpenSolicitarLab: (pasta?: PastaVisaItem | null) => void;
  onRefreshState: () => void;
  onNavigateClassic: (view: string) => void;
  compactDensity: boolean;
}

export const SinncMunicipeView: React.FC<SinncMunicipeViewProps> = ({
  currentUser,
  externalScope,
  metrics,
  processos,
  onSelectProcesso,
  onSaveProcesso,
  onOpenDossiePorDoc,
  onOpenWorkflowModal,
  onOpenSolicitarLab,
  onRefreshState,
  onNavigateClassic,
  compactDensity,
}) => {
  const isExternal = Boolean(externalScope?.isExternal);
  const isContribuinte = externalScope?.mode === 'CONTRIBUINTE';
  const isFeirante =
    currentUser?.categoria_contribuinte === 'FEIRANTE' ||
    (currentUser?.cargo || '').toUpperCase().includes('FEIRANTE');
  const [subTab, setSubTab] = useState<'acompanhamento' | 'servicos' | 'alvaras' | 'documentos' | 'perfil'>('acompanhamento');
  const [buscaDoc, setBuscaDoc] = useState<string>(isExternal ? '' : (currentUser?.cpf || currentUser?.cnpj || ''));
  const [selectedProcId, setSelectedProcId] = useState<string | null>(null);
  const [respostaTexto, setRespostaTexto] = useState('');
  const [anexosResposta, setAnexosResposta] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Cofre compartilhado & checklists da própria empresa
  const [docsEmpresa, setDocsEmpresa] = useState<DocumentoContabilidade[]>(() =>
    safeReadLocalArray<DocumentoContabilidade>(LS_DOCS_CONTAB)
  );
  const [docTipoEmp, setDocTipoEmp] = useState('PGRSS');
  const [docArquivoEmp, setDocArquivoEmp] = useState('');
  const [docValidadeEmp, setDocValidadeEmp] = useState('');
  const [docObsEmp, setDocObsEmp] = useState('');
  const [metaTickEmp, setMetaTickEmp] = useState(0);

  // Cadastro de Munícipe / Contribuinte
  const [cidadaos, setCidadaos] = useState<CidadaoProfile[]>(() => safeReadLocalArray<CidadaoProfile>(LS_CIDADAO));
  const [perfilNome, setPerfilNome] = useState(
    externalScope?.prefillProfile?.razaoSocial || currentUser?.nome_completo || ''
  );
  const [perfilCpfCnpj, setPerfilCpfCnpj] = useState(
    (externalScope?.primaryDoc ? formatDoc(externalScope.primaryDoc) : '') || currentUser?.cpf || currentUser?.cnpj || ''
  );
  const [perfilEmail, setPerfilEmail] = useState(
    externalScope?.prefillProfile?.email || currentUser?.email || ''
  );
  const [perfilTelefone, setPerfilTelefone] = useState(
    externalScope?.prefillProfile?.telefone || currentUser?.telefone || ''
  );
  const [perfilBairro, setPerfilBairro] = useState(
    externalScope?.prefillProfile?.bairro || currentUser?.bairro || ''
  );
  const [perfilEndereco, setPerfilEndereco] = useState(
    externalScope?.prefillProfile?.endereco || currentUser?.endereco || ''
  );
  const [perfilProprietario, setPerfilProprietario] = useState(
    externalScope?.prefillProfile?.proprietario || currentUser?.nome_proprietario || ''
  );
  const [perfilCep, setPerfilCep] = useState(externalScope?.prefillProfile?.cep || '');
  const [perfilMunicipioUf, setPerfilMunicipioUf] = useState(() => {
    const mun = externalScope?.prefillProfile?.municipio || '';
    const uf = externalScope?.prefillProfile?.estado || '';
    return mun ? `${mun}${uf ? `/${uf}` : ''}` : '';
  });
  const [perfilSenha, setPerfilSenha] = useState('123456');
  const [salvandoPerfil, setSalvandoPerfil] = useState(false);
  const [buscandoReceitaPerfil, setBuscandoReceitaPerfil] = useState(false);
  const [receitaPerfilAviso, setReceitaPerfilAviso] = useState<string | null>(null);
  const autoReceitaFetchedDocRef = useRef<string>('');
  const lastPrefillDocRef = useRef<string>('');

  useEffect(() => {
    void fetchDocumentosContabilidadeFromSupabase().then((remoteDocs) => {
      if (remoteDocs && remoteDocs.length > 0) {
        setDocsEmpresa(remoteDocs);
        saveLocalArray(LS_DOCS_CONTAB, remoteDocs);
      }
    });
    const onMeta = () => setMetaTickEmp((v) => v + 1);
    window.addEventListener('visa_contab_meta_updated', onMeta);
    if (isExternal) {
      return () => {
        window.removeEventListener('visa_contab_meta_updated', onMeta);
      };
    }
    void fetchCidadaosFromSupabase().then((remote) => {
      if (remote && remote.length > 0) {
        setCidadaos(remote);
        saveLocalArray(LS_CIDADAO, remote);
      }
    });
    return () => {
      window.removeEventListener('visa_contab_meta_updated', onMeta);
    };
  }, [isExternal]);

  const primaryDocClean = cleanDoc(externalScope?.primaryDoc || perfilCpfCnpj || currentUser?.cnpj || currentUser?.cpf);

  useEffect(() => {
    const pre = externalScope?.prefillProfile;
    const preDocClean = cleanDoc(externalScope?.primaryDoc || pre?.doc);
    if (!pre && !preDocClean) return;
    const docChanged = preDocClean && preDocClean !== lastPrefillDocRef.current;
    if (docChanged) {
      lastPrefillDocRef.current = preDocClean;
      setPerfilCpfCnpj(formatDoc(preDocClean));
    }
    if (pre?.razaoSocial && (docChanged || !perfilNome.trim())) setPerfilNome(pre.razaoSocial);
    if (pre?.email && (docChanged || !perfilEmail.trim())) setPerfilEmail(pre.email);
    if (pre?.telefone && (docChanged || !perfilTelefone.trim())) setPerfilTelefone(pre.telefone);
    if (pre?.bairro && (docChanged || !perfilBairro.trim())) setPerfilBairro(pre.bairro);
    if (pre?.endereco && (docChanged || !perfilEndereco.trim())) setPerfilEndereco(pre.endereco);
    if (pre?.proprietario && (docChanged || !perfilProprietario.trim())) setPerfilProprietario(pre.proprietario);
    if (pre?.cep && (docChanged || !perfilCep.trim())) setPerfilCep(pre.cep);
    if (pre?.municipio && (docChanged || !perfilMunicipioUf.trim())) {
      setPerfilMunicipioUf(`${pre.municipio}${pre.estado ? `/${pre.estado}` : ''}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalScope?.primaryDoc, externalScope?.prefillProfile]);

  const consultarDadosReceitaEmpresa = async (forceOverwrite: boolean) => {
    const docAlvo = cleanDoc(perfilCpfCnpj || externalScope?.primaryDoc || primaryDocClean);
    if (docAlvo.length !== 14) return;
    setBuscandoReceitaPerfil(true);
    try {
      const rf = await fetchCnpj(docAlvo);
      if (!rf) return;
      const baseEnd = [rf.rua_api, rf.num_api].filter(Boolean).join(', ');
      const enderecoRf = rf.complemento ? `${baseEnd} - ${rf.complemento}` : baseEnd;
      const proprietarioRf = (rf.nome_proprietario || rf.responsavel || '').trim();
      const munUfRf = rf.municipio ? `${rf.municipio}${rf.estado ? `/${rf.estado}` : ''}` : '';
      const isGenericOwner = (val?: string) => {
        const u = String(val || '').trim().toUpperCase();
        return (
          !u ||
          u === 'PROPRIETÁRIO RESPONSÁVEL' ||
          u === 'RESPONSÁVEL CADASTRADO' ||
          u === 'RESPONSÁVEL TÉCNICO' ||
          u === 'GERENTE RESPONSÁVEL' ||
          u === 'PROPRIETÁRIO CADASTRADO'
        );
      };

      const nextRazao = rf.razao && (forceOverwrite || !perfilNome.trim()) ? rf.razao : perfilNome;
      const nextEndereco = enderecoRf && (forceOverwrite || !perfilEndereco.trim()) ? enderecoRf : perfilEndereco;
      const nextBairro =
        rf.bairro && (forceOverwrite || !perfilBairro.trim() || perfilBairro.trim().toLowerCase() === 'centro')
          ? rf.bairro
          : perfilBairro;
      const nextCep = rf.cep && (forceOverwrite || !perfilCep.trim()) ? rf.cep : perfilCep;
      const nextMunUf = munUfRf && (forceOverwrite || !perfilMunicipioUf.trim()) ? munUfRf : perfilMunicipioUf;
      const nextProp =
        proprietarioRf && !isGenericOwner(proprietarioRf) && (forceOverwrite || isGenericOwner(perfilProprietario))
          ? proprietarioRf
          : proprietarioRf && forceOverwrite && !perfilProprietario.trim()
          ? proprietarioRf
          : perfilProprietario;
      const nextTelefone = rf.telefone && (forceOverwrite || !perfilTelefone.trim()) ? rf.telefone : perfilTelefone;
      const nextEmail = rf.email && (forceOverwrite || !perfilEmail.trim()) ? rf.email.toLowerCase() : perfilEmail;

      if (nextRazao !== perfilNome) setPerfilNome(nextRazao);
      if (nextEndereco !== perfilEndereco) setPerfilEndereco(nextEndereco);
      if (nextBairro !== perfilBairro) setPerfilBairro(nextBairro);
      if (nextCep !== perfilCep) setPerfilCep(nextCep);
      if (nextMunUf !== perfilMunicipioUf) setPerfilMunicipioUf(nextMunUf);
      if (nextProp !== perfilProprietario) setPerfilProprietario(nextProp);
      if (nextTelefone !== perfilTelefone) setPerfilTelefone(nextTelefone);
      if (nextEmail !== perfilEmail) setPerfilEmail(nextEmail);

      const [munVal, ufVal] = nextMunUf.split('/').map((s) => s.trim());
      const syncRes = await upsertContribuinteFromCnpjOrForm(
        docAlvo,
        {
          razao_social: nextRazao,
          nome_proprietario: nextProp,
          responsavel: nextProp,
          endereco: nextEndereco,
          bairro: nextBairro,
          cep: nextCep,
          municipio: munVal,
          estado: ufVal,
          telefone: nextTelefone,
          email: nextEmail,
          forceOverwrite,
        },
        rf
      );

      setReceitaPerfilAviso(
        syncRes?.savedRemote
          ? forceOverwrite
            ? 'Dados atualizados a partir da Receita Federal e salvos no banco de dados.'
            : 'Dados complementados pela Receita Federal e salvos automaticamente no banco.'
          : forceOverwrite
          ? 'Dados atualizados a partir da Receita Federal.'
          : 'Dados complementados automaticamente pela API da Receita Federal.'
      );
    } catch {
      if (forceOverwrite) {
        setFeedback('Não foi possível consultar a Receita Federal neste momento.');
      }
    } finally {
      setBuscandoReceitaPerfil(false);
    }
  };

  useEffect(() => {
    if (!isContribuinte) return;
    if (primaryDocClean.length !== 14) return;
    if (autoReceitaFetchedDocRef.current === primaryDocClean) return;
    const needsEnrichment =
      !perfilEndereco.trim() ||
      !perfilProprietario.trim() ||
      !perfilCep.trim() ||
      !perfilMunicipioUf.trim();
    if (!needsEnrichment) return;
    autoReceitaFetchedDocRef.current = primaryDocClean;
    void consultarDadosReceitaEmpresa(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isContribuinte, primaryDocClean]);

  const empresaPorte = useMemo<PorteEmpresa>(() => {
    const meta = loadContabClientesMeta()[primaryDocClean];
    return inferPorteEmpresa(
      perfilNome || currentUser?.nome_completo,
      primaryDocClean,
      meta?.porte || externalScope?.prefillProfile?.porte
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryDocClean, perfilNome, currentUser?.nome_completo, externalScope?.prefillProfile?.porte, metaTickEmp]);

  const contabilidadeVinculada = useMemo(() => {
    if (!primaryDocClean) return null;
    const localContab = safeReadLocalArray<ContabilidadeProfile>(LS_CONTABILIDADES);
    const list = localContab.length > 0 ? localContab : INITIAL_CONTABILIDADES;
    return list.find((c) => (c.cnpjs_vinculados || []).some((d) => cleanDoc(d) === primaryDocClean)) || null;
  }, [primaryDocClean, metaTickEmp]);

  const permissaoContadorAtual = useMemo<'TOTAL' | 'CONSULTA'>(() => {
    return loadContabClientesMeta()[primaryDocClean]?.permissaoContador || 'TOTAL';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryDocClean, metaTickEmp]);

  const docsCompartilhadosEmpresa = useMemo(() => {
    if (!primaryDocClean) return [];
    return docsEmpresa.filter((d) => cleanDoc(d.cnpj_empresa) === primaryDocClean);
  }, [docsEmpresa, primaryDocClean]);

  const checklistEmpresaItems = useMemo(
    () => getChecklistTemplateByPorte(empresaPorte, metrics.pastasLocais[0]?.grau_risco),
    [empresaPorte, metrics.pastasLocais]
  );

  const checklistEmpresaState = useMemo(
    () => (primaryDocClean ? loadContabChecklistState(primaryDocClean) : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [primaryDocClean, metaTickEmp]
  );

  const handleEnviarDocEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!primaryDocClean || !docArquivoEmp.trim()) return;
    const novoDoc: DocumentoContabilidade = {
      id: `doc-emp-${Date.now()}`,
      cnpj_empresa: formatDoc(primaryDocClean),
      tipo_documento: docTipoEmp,
      nome_arquivo: docArquivoEmp.trim(),
      data_envio: new Date().toISOString().slice(0, 10),
      validade: docValidadeEmp || undefined,
      enviado_por: `Empresa (${perfilNome || currentUser?.nome_completo || 'Contribuinte'})`,
      origem_perfil: 'CONTRIBUINTE',
      status: 'ANALISE',
      observacao: docObsEmp.trim(),
    };
    const next = [novoDoc, ...docsEmpresa];
    setDocsEmpresa(next);
    saveLocalArray(LS_DOCS_CONTAB, next);
    await saveDocumentoContabilidadeToSupabase(novoDoc);
    setDocArquivoEmp('');
    setDocValidadeEmp('');
    setDocObsEmp('');
    setFeedback(`Documento ${novoDoc.tipo_documento} salvo no cofre compartilhado.`);
    setTimeout(() => setFeedback(null), 4000);
  };

  const rowPad = compactDensity ? 'py-2 px-3' : 'py-2.5 px-3.5';
  const buscaNorm = buscaDoc.trim().toLowerCase();
  const buscaDigits = cleanDoc(buscaDoc);

  const pastaEncontrada = useMemo(() => {
    if (isExternal) {
      if (!buscaNorm) return metrics.pastasLocais[0] || null;
      return (
        metrics.pastasLocais.find(
          (pt) =>
            (buscaDigits && cleanDoc(pt.cpf_cnpj_limpo || pt.cnpj_cpf) === buscaDigits) ||
            getDisplayPastaNumero(pt).toLowerCase() === buscaNorm ||
            (pt.razao_social || '').toLowerCase().includes(buscaNorm)
        ) || metrics.pastasLocais[0] || null
      );
    }
    if (!buscaNorm) return null;
    return (
      metrics.pastasLocais.find(
        (pt) =>
          (buscaDigits && cleanDoc(pt.cpf_cnpj_limpo || pt.cnpj_cpf) === buscaDigits) ||
          getDisplayPastaNumero(pt).toLowerCase() === buscaNorm
      ) || null
    );
  }, [metrics.pastasLocais, buscaNorm, buscaDigits, isExternal]);

  const processosMunicipe = useMemo(() => {
    if (!buscaNorm) {
      if (isExternal) return processos;
      return processos.filter(
        (p) =>
          p.origem_solicitacao === 'PORTAL_MUNICIPE' ||
          p.status === 'NOTIFICADO' ||
          p.status === 'PENDENTE DOCS' ||
          Boolean(p.cumprimento_cidadao)
      );
    }
    return processos.filter((p) => {
      const pDigits = cleanDoc(p.cnpj_cpf);
      return (
        (buscaDigits.length >= 3 && pDigits.includes(buscaDigits)) ||
        (p.num_processo || '').toLowerCase().includes(buscaNorm) ||
        (p.numero_pasta || p.pasta || '').toLowerCase().includes(buscaNorm) ||
        (p.assunto || '').toLowerCase().includes(buscaNorm) ||
        (p.status || '').toLowerCase().includes(buscaNorm) ||
        (p.razao_social || '').toLowerCase().includes(buscaNorm)
      );
    });
  }, [processos, buscaNorm, buscaDigits, isExternal]);

  const alvarasMunicipe = useMemo(() => {
    if (!buscaNorm) return metrics.alvarasLocais;
    return metrics.alvarasLocais.filter((a) => {
      const aDigits = cleanDoc(a.cnpj_cpf);
      return (
        (buscaDigits.length >= 3 && aDigits.includes(buscaDigits)) ||
        (a.numero_pasta || a.pasta || '').toLowerCase().includes(buscaNorm) ||
        (a.razao_social || '').toLowerCase().includes(buscaNorm) ||
        (a.numero_alvara || '').toLowerCase().includes(buscaNorm)
      );
    });
  }, [metrics.alvarasLocais, buscaNorm, buscaDigits]);

  const processoSelecionado = useMemo(
    () => processos.find((p) => p.id === selectedProcId) || null,
    [processos, selectedProcId]
  );

  const handleAnexarArquivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const names = Array.from(files).map((f) => f.name);
    setAnexosResposta((prev) => [...prev, ...names]);
  };

  const handleEnviarCumprimento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!processoSelecionado || (!respostaTexto.trim() && anexosResposta.length === 0)) return;
    setEnviando(true);
    try {
      const nowIso = new Date().toISOString();
      const respNome = perfilNome || currentUser?.nome_completo || processoSelecionado.razao_social || 'Contribuinte';
      const descText = respostaTexto.trim() || 'Comprovante de adequação anexado pelo contribuinte.';
      const anexoNomeJoined = anexosResposta.length > 0 ? anexosResposta.join(', ') : undefined;
      const tram: TramitacaoItem = {
        id: `tram-mun-${Date.now()}`,
        data_hora: nowIso,
        tipo: 'CUMPRIMENTO_EXIGENCIA',
        titulo: 'Cumprimento enviado pelo Portal do Munícipe',
        descricao: descText,
        responsavel_nome: respNome,
        anexo_nome: anexoNomeJoined,
        status_processo_momento: 'EM ANÁLISE',
      };
      const updated: ProcessoItem = {
        ...processoSelecionado,
        status: 'EM ANÁLISE',
        tramitacoes: [tram, ...(processoSelecionado.tramitacoes || [])],
        cumprimento_cidadao: {
          data_envio: nowIso.slice(0, 10),
          responsavel: respNome,
          descricao: descText,
          anexo_nome: anexoNomeJoined,
          status: 'AGUARDANDO_CONFERENCIA',
        },
      };
      await onSaveProcesso(updated);
      onRefreshState();
      setRespostaTexto('');
      setAnexosResposta([]);
      setSelectedProcId(null);
      setFeedback(`Cumprimento registrado no protocolo ${updated.num_processo}. O fiscal titular já foi notificado para conferência.`);
      setTimeout(() => setFeedback(null), 5000);
    } finally {
      setEnviando(false);
    }
  };

  const handleSalvarPerfilMunicipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!perfilNome.trim() || !isValidDocLength(perfilCpfCnpj)) {
      setFeedback('Informe o nome completo/razão social e um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.');
      return;
    }
    setSalvandoPerfil(true);
    try {
      const limpo = cleanDoc(perfilCpfCnpj);
      let pastaVinculada: PastaVisaItem | null =
        loadAllPastasUnificadas().find((p) => cleanDoc(p.cpf_cnpj_limpo || p.cnpj_cpf) === limpo) || null;

      if (!isExternal) {
        const { pasta } = await obterOuCriarPastaPorCpfCnpj(perfilCpfCnpj, {
          razao_social: perfilNome.trim(),
          telefone: perfilTelefone,
          email: perfilEmail,
          bairro: perfilBairro,
          endereco: perfilEndereco,
          criado_por: 'Portal do Munícipe (Capa Teste)',
        });
        pastaVinculada = pasta;
      }

      if (isContribuinte) {
        const localContribs = safeReadLocalArray<ContribuinteProfile>(LS_CONTRIBUINTES);
        const existingContrib =
          localContribs.find(
            (c) =>
              (currentUser?.contribuinte_id && c.id === currentUser.contribuinte_id) ||
              (currentUser?.id && c.id === currentUser.id) ||
              cleanDoc(c.cnpj_cpf) === limpo
          ) || null;
        const [munParsed, ufParsed] = perfilMunicipioUf.split('/').map((s) => s.trim());
        const updatedContrib: ContribuinteProfile = {
          ...(existingContrib || {}),
          id: existingContrib?.id || currentUser?.contribuinte_id || currentUser?.id || `contrib-${limpo || Date.now()}`,
          tipo_pessoa: limpo.length === 14 ? 'PJ' : 'PF',
          categoria: existingContrib?.categoria || currentUser?.categoria_contribuinte || 'EMPRESARIO',
          cnpj_cpf: formatDoc(perfilCpfCnpj),
          razao_social: perfilNome.trim(),
          nome_fantasia: existingContrib?.nome_fantasia || perfilNome.trim(),
          porte: existingContrib?.porte || empresaPorte,
          responsavel: perfilProprietario.trim() || existingContrib?.responsavel || perfilNome.trim(),
          nome_proprietario: perfilProprietario.trim() || existingContrib?.nome_proprietario || '',
          email: perfilEmail.trim().toLowerCase(),
          telefone: perfilTelefone.trim(),
          bairro: perfilBairro.trim() || 'Centro',
          endereco: perfilEndereco.trim(),
          cep: perfilCep.trim() || existingContrib?.cep || '',
          municipio: munParsed || existingContrib?.municipio || '',
          estado: ufParsed || existingContrib?.estado || '',
          senha: perfilSenha || existingContrib?.senha || '123456',
          data_cadastro: existingContrib?.data_cadastro || new Date().toISOString().slice(0, 10),
        };
        const baseList = localContribs.length > 0 ? localContribs : INITIAL_CONTRIBUINTES;
        const nextContribs = [
          updatedContrib,
          ...baseList.filter((c) => cleanDoc(c.cnpj_cpf) !== limpo && c.id !== updatedContrib.id),
        ];
        saveLocalArray(LS_CONTRIBUINTES, nextContribs);
        await saveContribuinteToSupabase(updatedContrib);
        window.dispatchEvent(new Event('visa_contribuintes_updated'));
        onRefreshState();
        setReceitaPerfilAviso(null);
        setFeedback('Dados da empresa (incluindo endereço e proprietário) salvos com sucesso.');
        return;
      }

      const novoCid: CidadaoProfile = {
        id: `cid-${Date.now()}`,
        nome_completo: perfilNome.trim(),
        cpf: formatDoc(perfilCpfCnpj),
        email: perfilEmail.trim().toLowerCase(),
        telefone: perfilTelefone.trim(),
        bairro: perfilBairro.trim(),
        endereco: perfilEndereco.trim(),
        senha: perfilSenha || '123456',
        data_cadastro: new Date().toISOString().slice(0, 10),
      };
      const updated = [novoCid, ...cidadaos.filter((c) => cleanDoc(c.cpf) !== limpo)];
      setCidadaos(updated);
      saveLocalArray(LS_CIDADAO, updated);
      await saveCidadaoToSupabase(novoCid);
      onRefreshState();
      setBuscaDoc(limpo);
      setFeedback(
        pastaVinculada
          ? `Cadastro salvo e vinculado à Pasta VISA ${getDisplayPastaNumero(pastaVinculada)}.`
          : 'Dados cadastrais salvos. A abertura de Pasta VISA é realizada exclusivamente por servidores após envio de solicitação.'
      );
    } finally {
      setSalvandoPerfil(false);
    }
  };

  return (
    <div className="space-y-5 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
        <div>
          <h1 className="text-[17px] font-semibold text-slate-800 tracking-tight">
            {isContribuinte
              ? 'Área do Contribuinte & Empresa'
              : externalScope?.mode === 'CIDADAO'
              ? 'Portal do Munícipe'
              : 'Portal do Munícipe & Contribuinte'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isExternal
              ? 'Acompanhamento exclusivo dos seus processos, notificações, alvarás e solicitações vinculados à sua conta'
              : 'Acompanhamento de processos, resposta a notificações, consulta de alvarás e autoatendimento vinculados à Pasta VISA'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenWorkflowModal('nova_demanda', pastaEncontrada)}
            className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Solicitação</span>
          </button>
          {!isExternal && (
            <button
              type="button"
              onClick={() => onNavigateClassic('cidadao')}
              className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Portal clássico</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isExternal && (
        <div className="px-3.5 py-2 rounded-md border border-[#cfe0ee] bg-[#f4f8fc] text-xs text-[#285277] flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-medium">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              Sessão protegida: exibindo exclusivamente os dados do documento{' '}
              <span className="font-mono font-semibold">
                {externalScope?.primaryDoc ? formatDoc(externalScope.primaryDoc) : currentUser?.email || 'vinculado'}
              </span>
            </span>
          </span>
        </div>
      )}

      {feedback && (
        <div className="px-3.5 py-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Barra de identificação por CPF/CNPJ/Pasta + Abas */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={buscaDoc}
            onChange={(e) => setBuscaDoc(e.target.value)}
            placeholder={
              isExternal
                ? 'Filtrar meus processos por protocolo, assunto ou status...'
                : 'Digite CPF, CNPJ, Pasta (000001) ou protocolo...'
            }
            className="!pl-8 !py-1.5 !px-3 !text-xs !font-normal !rounded-md !border-slate-300 !bg-white"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md overflow-x-auto">
          {[
            { id: 'acompanhamento', label: `Processos & Notificações (${processosMunicipe.length})` },
            { id: 'servicos', label: 'Solicitar Serviços' },
            { id: 'alvaras', label: `Meus Alvarás (${alvarasMunicipe.length})` },
            ...(isContribuinte ? [{ id: 'documentos', label: `Cofre & Checklist (${docsCompartilhadosEmpresa.length})` }] : []),
            { id: 'perfil', label: isContribuinte ? 'Dados da Empresa' : 'Cadastro de Munícipe' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === t.id
                  ? 'bg-white text-slate-900 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {pastaEncontrada && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="font-semibold text-slate-800 flex items-center gap-2">
              <span className="font-mono text-[#285277]">Pasta {getDisplayPastaNumero(pastaEncontrada)}</span>
              <span>·</span>
              <span>{pastaEncontrada.razao_social}</span>
            </div>
            <div className="text-[11px] text-slate-500 font-mono">
              {pastaEncontrada.cnpj_cpf} · Alvará: {pastaEncontrada.alvara_atualizado || '—'} · Setor: {pastaEncontrada.setor}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenDossiePorDoc(pastaEncontrada.cnpj_cpf, pastaEncontrada.razao_social)}
            className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-[#285277] flex items-center gap-1.5 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Ver Dossiê 360°</span>
          </button>
        </div>
      )}

      {subTab === 'acompanhamento' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Pasta VISA</th>
                    <th className="py-2.5 px-3.5">Protocolo</th>
                    <th className="py-2.5 px-3.5">Solicitação / Assunto</th>
                    <th className="py-2.5 px-3.5">Situação</th>
                    <th className="py-2.5 px-3.5">Prazo</th>
                    <th className="py-2.5 px-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-xs">
                  {processosMunicipe.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        Nenhum processo localizado para o filtro informado.
                      </td>
                    </tr>
                  ) : (
                    processosMunicipe.slice(0, 50).map((proc) => {
                      const dias = diffDaysFromToday(proc.prazo_vistoria || proc.venc_1doc || proc.agendado_para);
                      const needsReply = proc.status === 'NOTIFICADO' || proc.status === 'PENDENTE DOCS';
                      return (
                        <tr key={proc.id} className="hover:bg-[#f8fafc] transition-colors">
                          <td className={`${rowPad} font-mono font-semibold text-[#285277] whitespace-nowrap`}>
                            {proc.numero_pasta || proc.pasta || '—'}
                          </td>
                          <td className={`${rowPad} font-mono text-slate-700 tabular-nums whitespace-nowrap`}>
                            {proc.num_processo || proc.id}
                          </td>
                          <td className={`${rowPad} min-w-[200px]`}>
                            <div className="font-medium text-slate-800">{proc.assunto || 'Solicitação Sanitária'}</div>
                            <div className="text-[11px] text-slate-500">
                              {proc.razao_social} · Fiscal: {proc.fiscal_responsavel || 'Em triagem'}
                              {proc.origem_solicitacao === 'PORTAL_CONTADOR' && (
                                <span className="ml-1.5 text-[#285277] font-medium">
                                  · Via Contabilidade ({proc.solicitante_nome || 'Contador'})
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={`${rowPad} whitespace-nowrap`}>
                            <span
                              className={`font-medium ${
                                proc.status === 'DEFERIDO'
                                  ? 'text-emerald-700'
                                  : needsReply
                                  ? 'text-amber-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {proc.cumprimento_cidadao?.status === 'AGUARDANDO_CONFERENCIA'
                                ? 'Cumprimento Enviado'
                                : proc.status}
                            </span>
                          </td>
                          <td className={`${rowPad} font-mono tabular-nums whitespace-nowrap ${dias !== null && dias < 0 ? 'text-[#a13c46] font-semibold' : 'text-slate-600'}`}>
                            {proc.prazo_vistoria ? formatShortBrDate(proc.prazo_vistoria) : '—'}
                          </td>
                          <td className={`${rowPad} text-right whitespace-nowrap space-x-2`}>
                            {needsReply && (
                              <button
                                type="button"
                                onClick={() => setSelectedProcId(proc.id)}
                                className="px-2.5 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
                              >
                                Responder Exigência
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectProcesso(proc)}
                              className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium cursor-pointer"
                            >
                              Detalhes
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

          {processoSelecionado && (
            <form onSubmit={handleEnviarCumprimento} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-slate-800">
                    Enviar Cumprimento de Exigência — Proc. {processoSelecionado.num_processo}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    O retorno será enviado diretamente para {processoSelecionado.fiscal_responsavel || 'o fiscal responsável'} sem voltar à fila inicial.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProcId(null)}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
              <textarea
                rows={3}
                value={respostaTexto}
                onChange={(e) => setRespostaTexto(e.target.value)}
                placeholder="Descreva as adequações realizadas e documentos comprobatórios anexados..."
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 bg-[#f8fafc] hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Anexar foto ou comprovante ({anexosResposta.length})</span>
                  <input type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={handleAnexarArquivo} />
                </label>
                <button
                  type="submit"
                  disabled={enviando}
                  className="px-4 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{enviando ? 'Enviando...' : 'Enviar para Conferência do Fiscal'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {subTab === 'servicos' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[
            {
              title: 'Alvará Sanitário Inicial',
              desc: isExternal
                ? 'Solicitação inicial de licenciamento sanitário com preenchimento de ramo/CNAE e endereço.'
                : 'Solicitação de licenciamento sanitário inicial vinculada à Pasta VISA.',
              actionLabel: 'Solicitar Alvará',
              onClick: () => onOpenWorkflowModal('nova_demanda', pastaEncontrada, 'alvara_inicial'),
            },
            {
              title: 'Renovação de Alvará Sanitário',
              desc: 'Pedido de revalidação periódica informando o número do alvará anterior e dados atualizados.',
              actionLabel: 'Solicitar Renovação',
              onClick: () => onOpenWorkflowModal('nova_demanda', pastaEncontrada, 'renovacao_alvara'),
            },
            {
              title: 'Defesa de Auto / Prorrogação de Prazo',
              desc: 'Apresentação de defesa a Auto de Infração, penalidade ou pedido de prorrogação de intimação.',
              actionLabel: 'Enviar Defesa / Prazo',
              onClick: () => onOpenWorkflowModal('nova_demanda', pastaEncontrada, 'defesa_auto'),
            },
            {
              title: 'Desinterdição de Estabelecimento',
              desc: 'Requerimento de revogação de termo de interdição após cumprimento das adequações sanitárias.',
              actionLabel: 'Solicitar Desinterdição',
              onClick: () => onOpenWorkflowModal('nova_demanda', pastaEncontrada, 'desinterdicao'),
            },
            {
              title: 'Habite-se Sanitário (LC 40/2019)',
              desc: 'Requerimento de vistoria de conclusão de obra com dados de edificação, DIC, área e RT.',
              actionLabel: 'Requerer Habite-se',
              onClick: () => onOpenWorkflowModal('nova_demanda', pastaEncontrada, 'habite_se'),
            },
            {
              title: 'Livros (Unidade de Saúde & Piscina)',
              desc: 'Abertura, autenticação ou encerramento de Livro de Unidade de Saúde ou Livro Piscina.',
              actionLabel: 'Solicitar Livro',
              onClick: () => onOpenWorkflowModal('nova_demanda', pastaEncontrada, 'livro_saude'),
            },
            {
              title: 'Responsabilidade Técnica / Parecer',
              desc: 'Assunção/baixa de Termo de Responsabilidade Técnica (TRT) ou análise de projeto sanitário.',
              actionLabel: 'Solicitar RT / Parecer',
              onClick: () => onOpenWorkflowModal('nova_demanda', pastaEncontrada, 'responsabilidade_tecnica'),
            },
            {
              title: 'Análise de Potabilidade da Água',
              desc: 'Solicitação oficial de coleta e laudo laboratorial enviada ao Laboratório Municipal VISA.',
              actionLabel: 'Solicitar coleta',
              onClick: () => onOpenSolicitarLab(pastaEncontrada),
            },
            ...(!isExternal || isFeirante
              ? [
                  {
                    title: 'Feirantes & Ambulantes',
                    desc: 'Autorização ou renovação sanitária para box de feira livre ou comércio ambulante.',
                    actionLabel: isExternal ? 'Solicitar permissão' : 'Vincular permissão',
                    onClick: () =>
                      isExternal
                        ? onOpenWorkflowModal('nova_demanda', pastaEncontrada, 'feirante_ambulante')
                        : onOpenWorkflowModal('novo_feirante', pastaEncontrada),
                  },
                ]
              : []),
            {
              title: 'Denúncia Sanitária / Ouvidoria',
              desc: 'Registro de ocorrência sanitária para triagem e averiguação fiscal (com opção anônima).',
              actionLabel: 'Registrar denúncia',
              onClick: () => onOpenWorkflowModal('nova_demanda', null, 'denuncia_sanitaria'),
            },
          ].map((srv) => (
            <div key={srv.title} className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-800">{srv.title}</h3>
                <p className="text-[11.5px] text-slate-500 mt-1 leading-relaxed">{srv.desc}</p>
              </div>
              <button
                type="button"
                onClick={srv.onClick}
                className="self-start px-3 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium cursor-pointer"
              >
                {srv.actionLabel}
              </button>
            </div>
          ))}
        </div>
      )}

      {subTab === 'alvaras' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 tabular-nums">
              Alvarás Sanitários Emitidos ({alvarasMunicipe.length})
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="text-[11px] font-medium text-[#3b6d96] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3 h-3" />
              <span>Imprimir</span>
            </button>
          </div>
          <div className="divide-y divide-slate-200/80 text-xs">
            {alvarasMunicipe.length === 0 ? (
              <p className="p-6 text-center text-slate-400">Nenhum alvará encontrado para o filtro atual.</p>
            ) : (
              alvarasMunicipe.slice(0, 30).map((alv) => (
                <div
                  key={alv.id}
                  onClick={() => alv.cnpj_cpf && onOpenDossiePorDoc(alv.cnpj_cpf, alv.razao_social)}
                  className="p-3.5 hover:bg-[#f8fafc] flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">{alv.razao_social}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      Pasta {alv.numero_pasta || alv.pasta || '—'} · Alvará {alv.numero_alvara} · {alv.cnpj_cpf}
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="font-medium text-slate-800">{alv.status}</div>
                    <div className="text-[11px] text-slate-500">Validade: {formatShortBrDate(alv.validade)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'documentos' && isContribuinte && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-800">
                  Checklist Sanitário da Empresa — Porte {empresaPorte}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Itens adaptados ao porte e grau de risco. Alterações são visíveis em tempo real para o escritório contábil vinculado.
                </p>
              </div>
              <select
                value={empresaPorte}
                onChange={(e) => {
                  if (!primaryDocClean) return;
                  saveContabClienteMeta({
                    docLimpo: primaryDocClean,
                    porte: e.target.value as PorteEmpresa,
                  });
                }}
                className="rounded border border-slate-300 bg-[#f8fafc] px-2.5 py-1 text-xs font-medium text-slate-800"
              >
                <option value="MEI">Porte: MEI</option>
                <option value="ME">Porte: ME</option>
                <option value="EPP">Porte: EPP</option>
                <option value="DEMAIS">Porte: Demais Portes</option>
              </select>
            </div>
            <div className="divide-y divide-slate-200/70 border border-slate-200/80 rounded-md overflow-hidden">
              {checklistEmpresaItems.map((item) => {
                const st = checklistEmpresaState[item.id] || 'PENDENTE';
                return (
                  <div key={item.id} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white hover:bg-[#f8fafc]">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 flex items-center gap-2">
                        <span>{item.titulo}</span>
                        <span className="text-[10px] font-semibold text-slate-500 uppercase">{item.categoria}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">{item.descricao}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={st}
                        onChange={(e) => {
                          if (!primaryDocClean) return;
                          saveContabChecklistItemStatus(primaryDocClean, item.id, e.target.value as ChecklistStatusValue);
                        }}
                        className={`rounded border px-2 py-1 text-[11px] font-medium ${
                          st === 'EM_DIA'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : st === 'NAO_APLICAVEL'
                            ? 'border-slate-200 bg-slate-100 text-slate-500'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        <option value="PENDENTE">Pendente</option>
                        <option value="EM_DIA">Em Dia</option>
                        <option value="NAO_APLICAVEL">Não Aplicável</option>
                      </select>
                      {item.servicoSugerido && (
                        <button
                          type="button"
                          onClick={() => onOpenWorkflowModal('nova_demanda', pastaEncontrada, item.servicoSugerido)}
                          className="px-2 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
                        >
                          Solicitar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form onSubmit={handleEnviarDocEmpresa} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs">
              <h3 className="text-xs font-semibold text-slate-800">Enviar Documento para o Cofre Compartilhado</h3>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipo de Documento</label>
                <select value={docTipoEmp} onChange={(e) => setDocTipoEmp(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
                  <option value="PGRSS">PGRSS</option>
                  <option value="Manual de Boas Práticas">Manual de Boas Práticas</option>
                  <option value="Laudo de Dedetização">Laudo de Dedetização (CCPU)</option>
                  <option value="Laudo de Potabilidade">Laudo de Potabilidade da Água</option>
                  <option value="Contrato Social / Alteração">Contrato Social / Alteração</option>
                  <option value="Comprovante de Taxa / TMI">Comprovante de Taxa / TMI</option>
                  <option value="ART / CRT Responsável Técnico">ART / CRT Responsável Técnico</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Arquivo / Referência *</label>
                  <input
                    type="text"
                    required
                    value={docArquivoEmp}
                    onChange={(e) => setDocArquivoEmp(e.target.value)}
                    placeholder="Ex: Dedetizacao_2026.pdf"
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Validade (opcional)</label>
                  <input
                    type="date"
                    value={docValidadeEmp}
                    onChange={(e) => setDocValidadeEmp(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Observações</label>
                <textarea rows={2} value={docObsEmp} onChange={(e) => setDocObsEmp(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
              </div>
              <button type="submit" className="px-3.5 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium cursor-pointer">
                Salvar no Cofre da Empresa
              </button>
            </form>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 text-xs font-semibold text-slate-700">
                Documentos da Empresa &amp; Contabilidade ({docsCompartilhadosEmpresa.length})
              </div>
              <div className="divide-y divide-slate-200/80 text-xs">
                {docsCompartilhadosEmpresa.length === 0 ? (
                  <p className="p-6 text-center text-slate-400">Nenhum documento enviado ainda.</p>
                ) : (
                  docsCompartilhadosEmpresa.map((d) => {
                    const diasVal = d.validade ? diffDaysFromToday(d.validade) : null;
                    return (
                      <div key={d.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 truncate">{d.tipo_documento} · {d.nome_arquivo}</div>
                          <div className="text-[11px] text-slate-500">
                            Enviado em {formatShortBrDate(d.data_envio)}
                            {d.enviado_por ? ` · Por: ${d.enviado_por}` : ''}
                            {d.validade ? ` · Validade: ${formatShortBrDate(d.validade)}` : ''}
                          </div>
                        </div>
                        <span className={`text-[11px] font-semibold shrink-0 ${diasVal !== null && diasVal < 0 ? 'text-[#a13c46]' : diasVal !== null && diasVal <= 30 ? 'text-amber-700' : 'text-slate-700'}`}>
                          {diasVal !== null && diasVal < 0 ? 'VENCIDO' : diasVal !== null && diasVal <= 30 ? `Vence em ${diasVal}d` : d.status}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'perfil' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={handleSalvarPerfilMunicipe} className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-800">
                {isContribuinte ? 'Dados Cadastrais da Empresa / Contribuinte' : 'Cadastro Rápido de Munícipe / Contribuinte'}
              </h3>
              {cleanDoc(perfilCpfCnpj || externalScope?.primaryDoc).length === 14 && (
                <button
                  type="button"
                  onClick={() => void consultarDadosReceitaEmpresa(true)}
                  disabled={buscandoReceitaPerfil}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#cfe0ee] bg-[#f4f8fc] hover:bg-[#e6eef6] text-[#285277] text-[11px] font-medium cursor-pointer disabled:opacity-60"
                  title="Buscar endereço, proprietário e razão social na Receita Federal"
                >
                  <RefreshCw className={`w-3 h-3 ${buscandoReceitaPerfil ? 'animate-spin' : ''}`} />
                  <span>{buscandoReceitaPerfil ? 'Consultando Receita...' : 'Atualizar da Receita'}</span>
                </button>
              )}
            </div>
            {receitaPerfilAviso && (
              <div className="px-2.5 py-1.5 rounded border border-[#cfe0ee] bg-[#f4f8fc] text-[11px] text-[#285277]">
                {receitaPerfilAviso}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {isContribuinte ? 'Razão Social / Nome Oficial *' : 'Nome Completo / Razão Social *'}
                </label>
                <input
                  type="text"
                  required
                  value={perfilNome}
                  onChange={(e) => setPerfilNome(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">CPF ou CNPJ *</label>
                <input
                  type="text"
                  required
                  readOnly={Boolean(isExternal && externalScope?.primaryDoc)}
                  value={perfilCpfCnpj}
                  onChange={(e) => setPerfilCpfCnpj(e.target.value)}
                  placeholder="Somente números ou formatado"
                  className={`w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono ${
                    isExternal && externalScope?.primaryDoc ? 'bg-slate-100 text-slate-600' : ''
                  }`}
                />
              </div>
              {isContribuinte && (
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Proprietário / Sócio Administrador (Receita Federal)
                  </label>
                  <input
                    type="text"
                    value={perfilProprietario}
                    onChange={(e) => setPerfilProprietario(e.target.value)}
                    placeholder="Nome do proprietário ou sócio administrador"
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">E-mail</label>
                <input
                  type="email"
                  value={perfilEmail}
                  onChange={(e) => setPerfilEmail(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Telefone / WhatsApp</label>
                <input
                  type="text"
                  value={perfilTelefone}
                  onChange={(e) => setPerfilTelefone(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Bairro</label>
                <input
                  type="text"
                  value={perfilBairro}
                  onChange={(e) => setPerfilBairro(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              {isContribuinte ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">CEP</label>
                    <input
                      type="text"
                      value={perfilCep}
                      onChange={(e) => setPerfilCep(e.target.value)}
                      placeholder="00000-000"
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Município / UF</label>
                    <input
                      type="text"
                      value={perfilMunicipioUf}
                      onChange={(e) => setPerfilMunicipioUf(e.target.value)}
                      placeholder="Cidade/UF"
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Senha de Acesso Portal</label>
                  <input
                    type="password"
                    value={perfilSenha}
                    onChange={(e) => setPerfilSenha(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Endereço Completo (Logradouro, Número e Complemento)
              </label>
              <input
                type="text"
                value={perfilEndereco}
                onChange={(e) => setPerfilEndereco(e.target.value)}
                placeholder="Ex: Av. Brasil, 1500 - Sala 02"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            {isContribuinte && (
              <div className="max-w-xs">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Senha de Acesso Portal</label>
                <input
                  type="password"
                  value={perfilSenha}
                  onChange={(e) => setPerfilSenha(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={salvandoPerfil}
              className="px-4 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium cursor-pointer"
            >
              {salvandoPerfil
                ? 'Salvando...'
                : isExternal
                ? 'Salvar Dados Cadastrais'
                : 'Salvar Cadastro e Gerar Pasta VISA'}
            </button>
          </form>

          {isExternal ? (
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#3b6d96]" />
                <span>Resumo da Conta Vinculada</span>
              </div>
              <div className="space-y-2 text-slate-600">
                <div className="flex justify-between gap-3 py-1.5 border-b border-slate-100">
                  <span className="shrink-0">Titular</span>
                  <span className="font-medium text-slate-800 text-right">{perfilNome || currentUser?.nome_completo || '—'}</span>
                </div>
                {isContribuinte && (
                  <div className="flex justify-between gap-3 py-1.5 border-b border-slate-100">
                    <span className="shrink-0">Proprietário</span>
                    <span className="font-medium text-slate-800 text-right">
                      {perfilProprietario || externalScope?.prefillProfile?.proprietario || '—'}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-3 py-1.5 border-b border-slate-100">
                  <span className="shrink-0">Documento</span>
                  <span className="font-mono text-slate-800 text-right">
                    {externalScope?.primaryDoc ? formatDoc(externalScope.primaryDoc) : '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-1.5 border-b border-slate-100">
                  <span className="shrink-0">Endereço</span>
                  <span className="font-medium text-slate-800 text-right">
                    {[
                      perfilEndereco || externalScope?.prefillProfile?.endereco,
                      perfilBairro || externalScope?.prefillProfile?.bairro,
                      perfilCep,
                      perfilMunicipioUf,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </span>
                </div>
                {isContribuinte && (
                  <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
                    <span>Porte da Empresa</span>
                    <select
                      value={empresaPorte}
                      onChange={(e) => {
                        if (!primaryDocClean) return;
                        saveContabClienteMeta({ docLimpo: primaryDocClean, porte: e.target.value as PorteEmpresa });
                      }}
                      className="rounded border border-slate-300 bg-[#f8fafc] px-2 py-0.5 text-[11px] font-semibold text-[#285277]"
                    >
                      <option value="MEI">MEI</option>
                      <option value="ME">ME</option>
                      <option value="EPP">EPP</option>
                      <option value="DEMAIS">Demais Portes</option>
                    </select>
                  </div>
                )}
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span>Pasta(s) VISA</span>
                  <span className="font-mono font-semibold text-[#285277]">{metrics.pastasLocais.length}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span>Processos / Alvarás</span>
                  <span className="font-mono text-slate-800">
                    {processos.length} proc. · {metrics.alvarasLocais.length} alvará(s)
                  </span>
                </div>
                {isContribuinte && (
                  <div className="pt-1 space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span>Escritório Contábil</span>
                      <span className="font-medium text-slate-800 text-right truncate max-w-[190px]">
                        {contabilidadeVinculada?.razao_social || 'Nenhum vinculado'}
                      </span>
                    </div>
                    {contabilidadeVinculada && (
                      <div className="flex justify-between items-center">
                        <span>Permissão da Contabilidade</span>
                        <select
                          value={permissaoContadorAtual}
                          onChange={(e) => {
                            if (!primaryDocClean) return;
                            saveContabClienteMeta({
                              docLimpo: primaryDocClean,
                              porte: empresaPorte,
                              permissaoContador: e.target.value as 'TOTAL' | 'CONSULTA',
                            });
                          }}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          <option value="TOTAL">Acesso Total (Protocolar & Docs)</option>
                          <option value="CONSULTA">Somente Consulta</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 text-xs font-semibold text-slate-700">
                Munícipes Cadastrados ({cidadaos.length})
              </div>
              <div className="divide-y divide-slate-200/80 max-h-80 overflow-y-auto text-xs">
                {cidadaos.length === 0 ? (
                  <p className="p-6 text-center text-slate-400">Nenhum munícipe registrado localmente.</p>
                ) : (
                  cidadaos.slice(0, 20).map((cid) => (
                    <button
                      key={cid.id}
                      type="button"
                      onClick={() => {
                        setBuscaDoc(cid.cpf);
                        setSubTab('acompanhamento');
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#f8fafc] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800 truncate">{cid.nome_completo}</div>
                        <div className="text-[11px] font-mono text-slate-500">{cid.cpf} · {cid.email}</div>
                      </div>
                      <span className="text-[11px] text-[#3b6d96] font-medium shrink-0">Filtrar</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. PORTAL DO CONTADOR & ESCRITÓRIO CONTÁBIL (ESTÉTICA CAPA TESTE)
// ============================================================================
interface SinncContadorViewProps {
  currentUser: UserProfile | null;
  externalScope?: ExternalUserScope;
  metrics: SinncDashboardMetrics;
  processos: ProcessoItem[];
  portfolioPastas?: PastaVisaItem[];
  portfolioAlvaras?: AlvaraSanitarioItem[];
  portfolioProcessos?: ProcessoItem[];
  selectedClientDoc?: string | null;
  onSelectClientDoc?: (docLimpo: string | null) => void;
  onSelectProcesso: (proc: ProcessoItem) => void;
  onOpenDossiePorDoc: (doc: string, razaoFallback?: string) => void;
  onOpenWorkflowModal: (kind: SinncWorkflowModalKind, initialPasta?: PastaVisaItem | null, initialServicoId?: string | null) => void;
  onRefreshState: () => void;
  onNavigateClassic: (view: string) => void;
  compactDensity: boolean;
}

export const SinncContadorView: React.FC<SinncContadorViewProps> = ({
  currentUser,
  externalScope,
  metrics,
  processos,
  portfolioPastas,
  portfolioAlvaras,
  portfolioProcessos,
  selectedClientDoc,
  onSelectClientDoc,
  onSelectProcesso,
  onOpenDossiePorDoc,
  onOpenWorkflowModal,
  onRefreshState,
  onNavigateClassic,
  compactDensity,
}) => {
  const isExternalContador = externalScope?.mode === 'CONTABILIDADE';
  const [contabilidades, setContabilidades] = useState<ContabilidadeProfile[]>(() =>
    safeReadLocalArray<ContabilidadeProfile>(LS_CONTABILIDADES)
  );
  const [contribuintes, setContribuintes] = useState<ContribuinteProfile[]>(() => {
    const local = safeReadLocalArray<ContribuinteProfile>(LS_CONTRIBUINTES);
    return local.length > 0 ? local : INITIAL_CONTRIBUINTES;
  });
  const [documentos, setDocumentos] = useState<DocumentoContabilidade[]>(() =>
    safeReadLocalArray<DocumentoContabilidade>(LS_DOCS_CONTAB)
  );
  const [selectedContabId, setSelectedContabId] = useState<string>('');
  const [subTab, setSubTab] = useState<
    'geral' | 'individual' | 'carteira' | 'processos' | 'documentos' | 'agenda_carteira' | 'escritorio'
  >('geral');

  // Filtros Torre de Controle Geral
  const [filtroBuscaGeral, setFiltroBuscaGeral] = useState('');
  const [filtroPorte, setFiltroPorte] = useState<'TODOS' | PorteEmpresa>('TODOS');
  const [filtroRisco, setFiltroRisco] = useState<'TODOS' | 'ALTO' | 'MÉDIO' | 'BAIXO'>('TODOS');
  const [filtroSemaforo, setFiltroSemaforo] = useState<'TODOS' | 'VIGENTE' | 'VENCENDO' | 'VENCIDO' | 'PENDENTE'>('TODOS');
  const [filtroAgendaJanela, setFiltroAgendaJanela] = useState<'TODOS' | 'VENCIDOS' | '30D' | '90D'>('TODOS');

  // Controle individual & acesso próprio da empresa
  const [localIndividualDoc, setLocalIndividualDoc] = useState<string>('');
  const [liberarAcessoDoc, setLiberarAcessoDoc] = useState<string | null>(null);
  const [acessoEmail, setAcessoEmail] = useState('');
  const [acessoSenha, setAcessoSenha] = useState('123456');
  const [resumoModalDoc, setResumoModalDoc] = useState<string | null>(null);
  const [metaTick, setMetaTick] = useState(0);

  // Novo vínculo
  const [novoClienteDoc, setNovoClienteDoc] = useState('');
  const [novoClienteRazao, setNovoClienteRazao] = useState('');
  const [novoClientePorte, setNovoClientePorte] = useState<PorteEmpresa>('ME');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Novo documento contábil
  const [docCnpj, setDocCnpj] = useState('');
  const [docTipo, setDocTipo] = useState('PGRSS');
  const [docArquivo, setDocArquivo] = useState('');
  const [docValidade, setDocValidade] = useState('');
  const [docObs, setDocObs] = useState('');

  // Cadastro de escritório contábil
  const [escRazao, setEscRazao] = useState('');
  const [escCnpj, setEscCnpj] = useState('');
  const [escCrc, setEscCrc] = useState('');
  const [escResp, setEscResp] = useState('');
  const [escEmail, setEscEmail] = useState('');
  const [escTel, setEscTel] = useState('');

  useEffect(() => {
    void fetchContabilidadesFromSupabase().then((remote) => {
      if (remote && remote.length > 0) {
        setContabilidades(remote);
        saveLocalArray(LS_CONTABILIDADES, remote);
        setSelectedContabId((prev) => prev || currentUser?.contabilidade_id || remote[0].id);
      }
    });
    void fetchContribuintesFromSupabase().then((remoteContrib) => {
      if (remoteContrib && remoteContrib.length > 0) {
        setContribuintes(remoteContrib);
        saveLocalArray(LS_CONTRIBUINTES, remoteContrib);
      }
    });
    void fetchDocumentosContabilidadeFromSupabase().then((remoteDocs) => {
      if (remoteDocs && remoteDocs.length > 0) {
        setDocumentos(remoteDocs);
        saveLocalArray(LS_DOCS_CONTAB, remoteDocs);
      }
    });
    const onMeta = () => setMetaTick((v) => v + 1);
    window.addEventListener('visa_contab_meta_updated', onMeta);
    return () => window.removeEventListener('visa_contab_meta_updated', onMeta);
  }, [currentUser?.contabilidade_id]);

  // Se usuário escolher empresa na barra global superior, sincroniza o foco individual
  useEffect(() => {
    if (selectedClientDoc) {
      setLocalIndividualDoc(selectedClientDoc);
    }
  }, [selectedClientDoc]);

  useEffect(() => {
    const activeDoc = selectedClientDoc || localIndividualDoc;
    if (liberarAcessoDoc && activeDoc && liberarAcessoDoc !== activeDoc) {
      setLiberarAcessoDoc(null);
      setAcessoEmail('');
    }
  }, [localIndividualDoc, selectedClientDoc, liberarAcessoDoc]);

  const activeContab = useMemo(() => {
    if (isExternalContador && externalScope?.contabilidade) {
      return (
        contabilidades.find((c) => c.id === externalScope.contabilidade?.id) ||
        externalScope.contabilidade
      );
    }
    return (
      contabilidades.find((c) => c.id === selectedContabId) ||
      contabilidades.find((c) => c.id === currentUser?.contabilidade_id) ||
      (isExternalContador ? null : contabilidades[0]) ||
      null
    );
  }, [contabilidades, selectedContabId, currentUser?.contabilidade_id, isExternalContador, externalScope?.contabilidade]);

  const allPastasBase = useMemo(
    () => (portfolioPastas && portfolioPastas.length > 0 ? portfolioPastas : loadAllPastasUnificadas()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [portfolioPastas, metrics.pastasLocais, metaTick]
  );

  const allAlvarasBase = useMemo(
    () => (portfolioAlvaras && portfolioAlvaras.length > 0 ? portfolioAlvaras : metrics.alvarasLocais),
    [portfolioAlvaras, metrics.alvarasLocais]
  );

  const allProcessosBase = useMemo(
    () => (portfolioProcessos && portfolioProcessos.length > 0 ? portfolioProcessos : processos),
    [portfolioProcessos, processos]
  );

  const carteiraDocs = useMemo(() => {
    const rawList = activeContab?.cnpjs_vinculados || [];
    if (isExternalContador || rawList.length > 0) return rawList;
    const fromPortal = Array.from(
      new Set(
        allProcessosBase
          .filter((p) => p.origem_solicitacao === 'PORTAL_CONTADOR' && p.cnpj_cpf)
          .map((p) => p.cnpj_cpf)
      )
    );
    return fromPortal;
  }, [activeContab, allProcessosBase, isExternalContador]);

  const cleanCarteiraSet = useMemo(
    () => new Set(carteiraDocs.map((d) => cleanDoc(d)).filter(Boolean)),
    [carteiraDocs]
  );

  // Enriquece cada empresa da carteira com pasta, alvará, porte, risco, pendências e acesso próprio
  const portfolioEmpresas = useMemo(() => {
    const metaMap = loadContabClientesMeta();
    return carteiraDocs.map((rawDoc) => {
      const limpo = cleanDoc(rawDoc);
      const pasta = allPastasBase.find((p) => cleanDoc(p.cpf_cnpj_limpo || p.cnpj_cpf) === limpo) || null;
      const contrib = contribuintes.find((c) => cleanDoc(c.cnpj_cpf) === limpo) || null;
      const alvaraMaisRecente =
        allAlvarasBase
          .filter((a) => cleanDoc(a.cpf_cnpj_limpo || a.cnpj_cpf) === limpo)
          .sort((a, b) => (b.validade || '').localeCompare(a.validade || ''))[0] || null;
      const procsEmpresa = allProcessosBase.filter((p) => cleanDoc(p.cpf_cnpj_limpo || p.cnpj_cpf) === limpo);
      const exigenciasAbertas = procsEmpresa.filter(
        (p) => p.status === 'NOTIFICADO' || p.status === 'PENDENTE DOCS'
      );

      const razaoSocial = pasta?.razao_social || contrib?.razao_social || 'Empresa da Carteira';
      const meta = metaMap[limpo];
      const porte = inferPorteEmpresa(razaoSocial, limpo, meta?.porte || contrib?.porte);
      const risco = (meta?.risco || pasta?.grau_risco || alvaraMaisRecente?.grau_risco || 'MÉDIO RISCO').toUpperCase();
      const permissaoContador = meta?.permissaoContador || 'TOTAL';

      const diasValidadeAlvara = alvaraMaisRecente?.validade ? diffDaysFromToday(alvaraMaisRecente.validade) : null;
      let semaforo: 'VIGENTE' | 'VENCENDO' | 'VENCIDO' | 'PENDENTE' = 'PENDENTE';
      if (alvaraMaisRecente) {
        if (alvaraMaisRecente.status === 'VENCIDO' || (diasValidadeAlvara !== null && diasValidadeAlvara < 0)) {
          semaforo = 'VENCIDO';
        } else if (diasValidadeAlvara !== null && diasValidadeAlvara <= 30) {
          semaforo = 'VENCENDO';
        } else if (alvaraMaisRecente.status === 'ATIVO') {
          semaforo = 'VIGENTE';
        }
      } else if (pasta?.alvara_atualizado === 'SIM') {
        semaforo = 'VIGENTE';
      }

      const pastaParaModal: PastaVisaItem = pasta || {
        id: `temp-cont-${limpo}`,
        cnpj_cpf: contrib?.cnpj_cpf || formatDoc(limpo) || rawDoc,
        cpf_cnpj_limpo: limpo,
        pasta: '',
        razao_social: razaoSocial !== 'Empresa da Carteira' ? razaoSocial : '',
        status_rf: 'ATIVA',
        alvara_atualizado: 'NÃO',
        setor: 'VIGILÂNCIA SANITÁRIA',
        telefone: contrib?.telefone || '',
        email: contrib?.email || '',
        endereco: contrib?.endereco || '',
        bairro: contrib?.bairro || 'Centro',
        cnae_principal: contrib?.cnae_principal || '',
        grau_risco: risco,
      };

      return {
        rawDoc,
        docFormatado: pasta?.cnpj_cpf || contrib?.cnpj_cpf || formatDoc(limpo) || rawDoc,
        limpo,
        razaoSocial,
        pasta,
        pastaParaModal,
        contrib,
        alvaraMaisRecente,
        diasValidadeAlvara,
        semaforo,
        porte,
        risco,
        permissaoContador,
        empresaTemAcessoProprio: Boolean(contrib),
        procsEmpresa,
        exigenciasAbertas,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carteiraDocs, allPastasBase, contribuintes, allAlvarasBase, allProcessosBase, metaTick]);

  const semaforoContagem = useMemo(() => {
    const vigentes = portfolioEmpresas.filter((e) => e.semaforo === 'VIGENTE').length;
    const vencendo = portfolioEmpresas.filter((e) => e.semaforo === 'VENCENDO').length;
    const vencidos = portfolioEmpresas.filter((e) => e.semaforo === 'VENCIDO').length;
    const pendentes = portfolioEmpresas.filter((e) => e.semaforo === 'PENDENTE').length;
    const exigenciasTotal = portfolioEmpresas.reduce((acc, e) => acc + e.exigenciasAbertas.length, 0);
    return { vigentes, vencendo, vencidos, pendentes, exigenciasTotal };
  }, [portfolioEmpresas]);

  const empresasFiltradasGeral = useMemo(() => {
    const q = filtroBuscaGeral.trim().toLowerCase();
    const qDigits = cleanDoc(filtroBuscaGeral);
    return portfolioEmpresas.filter((emp) => {
      if (selectedClientDoc && emp.limpo !== selectedClientDoc && subTab !== 'geral' && subTab !== 'carteira') {
        return false;
      }
      if (filtroPorte !== 'TODOS' && emp.porte !== filtroPorte) return false;
      if (filtroRisco !== 'TODOS') {
        if (filtroRisco === 'ALTO' && !emp.risco.includes('ALTO')) return false;
        if (filtroRisco === 'MÉDIO' && !emp.risco.includes('MÉDIO') && !emp.risco.includes('MEDIO')) return false;
        if (filtroRisco === 'BAIXO' && !emp.risco.includes('BAIXO')) return false;
      }
      if (filtroSemaforo !== 'TODOS' && emp.semaforo !== filtroSemaforo) return false;
      if (q) {
        const matchText =
          emp.razaoSocial.toLowerCase().includes(q) ||
          emp.docFormatado.toLowerCase().includes(q) ||
          (emp.pasta && getDisplayPastaNumero(emp.pasta).toLowerCase().includes(q)) ||
          (qDigits.length >= 3 && emp.limpo.includes(qDigits));
        if (!matchText) return false;
      }
      return true;
    });
  }, [portfolioEmpresas, filtroPorte, filtroRisco, filtroSemaforo, filtroBuscaGeral, selectedClientDoc, subTab]);

  const processosCarteira = useMemo(() => {
    const base = selectedClientDoc
      ? allProcessosBase.filter((p) => cleanDoc(p.cpf_cnpj_limpo || p.cnpj_cpf) === selectedClientDoc)
      : isExternalContador
      ? allProcessosBase.filter((p) => p.cnpj_cpf && cleanCarteiraSet.has(cleanDoc(p.cnpj_cpf)))
      : allProcessosBase.filter(
          (p) =>
            p.origem_solicitacao === 'PORTAL_CONTADOR' ||
            (p.cnpj_cpf && cleanCarteiraSet.has(cleanDoc(p.cnpj_cpf)))
        );
    return base;
  }, [allProcessosBase, cleanCarteiraSet, isExternalContador, selectedClientDoc]);

  const documentosVisiveis = useMemo(() => {
    const base = !isExternalContador
      ? documentos
      : documentos.filter((d) => cleanCarteiraSet.has(cleanDoc(d.cnpj_empresa)));
    if (selectedClientDoc) {
      return base.filter((d) => cleanDoc(d.cnpj_empresa) === selectedClientDoc);
    }
    return base;
  }, [documentos, isExternalContador, cleanCarteiraSet, selectedClientDoc]);

  const individualCleanDoc =
    selectedClientDoc ||
    (localIndividualDoc && portfolioEmpresas.some((e) => e.limpo === localIndividualDoc) ? localIndividualDoc : '') ||
    portfolioEmpresas[0]?.limpo ||
    '';

  const empresaIndividual = useMemo(
    () => portfolioEmpresas.find((e) => e.limpo === individualCleanDoc) || null,
    [portfolioEmpresas, individualCleanDoc]
  );

  const checklistIndividualItems = useMemo(() => {
    if (!empresaIndividual) return [];
    return getChecklistTemplateByPorte(empresaIndividual.porte, empresaIndividual.risco);
  }, [empresaIndividual]);

  const checklistIndividualState = useMemo(() => {
    if (!empresaIndividual) return {};
    return loadContabChecklistState(empresaIndividual.limpo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaIndividual, metaTick]);

  const agendaVencimentos = useMemo(() => {
    type AgendaItem = {
      id: string;
      tipo: 'ALVARÁ' | 'DOCUMENTO' | 'EXIGÊNCIA';
      empresa: string;
      docFormatado: string;
      docLimpo: string;
      titulo: string;
      dataRef: string;
      dias: number | null;
      pastaParaModal: PastaVisaItem;
      proc?: ProcessoItem;
    };
    const items: AgendaItem[] = [];
    for (const emp of portfolioEmpresas) {
      if (selectedClientDoc && emp.limpo !== selectedClientDoc) continue;
      if (emp.alvaraMaisRecente?.validade) {
        items.push({
          id: `ag-alv-${emp.limpo}`,
          tipo: 'ALVARÁ',
          empresa: emp.razaoSocial,
          docFormatado: emp.docFormatado,
          docLimpo: emp.limpo,
          titulo: `Alvará ${emp.alvaraMaisRecente.numero_alvara} (${emp.alvaraMaisRecente.status})`,
          dataRef: emp.alvaraMaisRecente.validade,
          dias: emp.diasValidadeAlvara,
          pastaParaModal: emp.pastaParaModal,
        });
      }
      for (const p of emp.exigenciasAbertas) {
        const dt = p.prazo_vistoria || p.venc_1doc || '';
        items.push({
          id: `ag-proc-${p.id}`,
          tipo: 'EXIGÊNCIA',
          empresa: emp.razaoSocial,
          docFormatado: emp.docFormatado,
          docLimpo: emp.limpo,
          titulo: `Proc. ${p.num_processo} — ${p.assunto}`,
          dataRef: dt,
          dias: dt ? diffDaysFromToday(dt) : null,
          pastaParaModal: emp.pastaParaModal,
          proc: p,
        });
      }
    }
    for (const d of documentosVisiveis) {
      if (!d.validade) continue;
      const limpo = cleanDoc(d.cnpj_empresa);
      const emp = portfolioEmpresas.find((e) => e.limpo === limpo);
      if (!emp) continue;
      items.push({
        id: `ag-doc-${d.id}`,
        tipo: 'DOCUMENTO',
        empresa: emp.razaoSocial,
        docFormatado: emp.docFormatado,
        docLimpo: emp.limpo,
        titulo: `${d.tipo_documento} (${d.nome_arquivo})`,
        dataRef: d.validade,
        dias: diffDaysFromToday(d.validade),
        pastaParaModal: emp.pastaParaModal,
      });
    }
    return items
      .filter((it) => {
        if (filtroAgendaJanela === 'VENCIDOS') return it.dias !== null && it.dias < 0;
        if (filtroAgendaJanela === '30D') return it.dias !== null && it.dias <= 30;
        if (filtroAgendaJanela === '90D') return it.dias !== null && it.dias <= 90;
        return true;
      })
      .sort((a, b) => (a.dias ?? 9999) - (b.dias ?? 9999));
  }, [portfolioEmpresas, documentosVisiveis, filtroAgendaJanela, selectedClientDoc]);

  const rowPad = compactDensity ? 'py-2 px-3' : 'py-2.5 px-3.5';

  const handleVincularEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidDocLength(novoClienteDoc)) {
      setFeedback('Informe um CNPJ (14 dígitos) ou CPF (11 dígitos) válido para vincular à carteira.');
      return;
    }
    const limpo = cleanDoc(novoClienteDoc);
    let razaoDetectada = novoClienteRazao.trim();
    if (!razaoDetectada && limpo.length === 14) {
      try {
        const rf = await fetchCnpj(limpo);
        if (rf?.razao) razaoDetectada = rf.razao;
      } catch {
        // ignore RF lookup failures
      }
    }

    let pastaExistente: PastaVisaItem | null =
      loadAllPastasUnificadas().find((p) => cleanDoc(p.cpf_cnpj_limpo || p.cnpj_cpf) === limpo) || null;

    if (!isExternalContador) {
      const { pasta } = await obterOuCriarPastaPorCpfCnpj(novoClienteDoc, {
        razao_social: razaoDetectada || undefined,
        criado_por: activeContab?.responsavel || currentUser?.nome_completo || 'Portal do Contador',
      });
      pastaExistente = pasta;
    }

    saveContabClienteMeta({
      docLimpo: limpo,
      porte: novoClientePorte,
      risco: pastaExistente?.grau_risco || 'MÉDIO RISCO',
      permissaoContador: 'TOTAL',
    });

    const docFormatado = formatDoc(novoClienteDoc);
    if (activeContab) {
      const updatedCnpjs = Array.from(new Set([docFormatado, ...(activeContab.cnpjs_vinculados || [])]));
      const updatedContab: ContabilidadeProfile = { ...activeContab, cnpjs_vinculados: updatedCnpjs };
      const updatedList = contabilidades.some((c) => c.id === activeContab.id)
        ? contabilidades.map((c) => (c.id === activeContab.id ? updatedContab : c))
        : [updatedContab, ...contabilidades];
      setContabilidades(updatedList);
      saveLocalArray(LS_CONTABILIDADES, updatedList);
      await saveContabilidadeToSupabase(updatedContab);
      window.dispatchEvent(new Event('visa_contabilidades_updated'));
    }
    onRefreshState();
    setNovoClienteDoc('');
    setNovoClienteRazao('');
    setFeedback(
      pastaExistente
        ? `Empresa (${novoClientePorte}) vinculada à carteira e associada à Pasta VISA ${getDisplayPastaNumero(pastaExistente)}.`
        : `Empresa (${novoClientePorte}) vinculada à carteira. A Pasta VISA será aberta por um servidor após envio de solicitação.`
    );
  };

  const handleLiberarAcessoEmpresa = async (e: React.FormEvent, targetLimpo?: string) => {
    e.preventDefault();
    const docKey = targetLimpo || liberarAcessoDoc;
    if (!docKey) return;
    const emp = portfolioEmpresas.find((item) => item.limpo === docKey);
    if (!emp || !acessoEmail.trim()) return;
    const novoContrib: ContribuinteProfile = {
      id: emp.contrib?.id || `contrib-${emp.limpo}`,
      tipo_pessoa: emp.limpo.length === 14 ? 'PJ' : 'PF',
      categoria: 'EMPRESARIO',
      cnpj_cpf: emp.docFormatado,
      razao_social: emp.razaoSocial,
      nome_fantasia: emp.razaoSocial,
      porte: emp.porte,
      email: acessoEmail.trim().toLowerCase(),
      telefone: emp.pasta?.telefone || emp.contrib?.telefone || '',
      endereco: emp.pasta?.endereco || emp.contrib?.endereco || '',
      bairro: emp.pasta?.bairro || emp.contrib?.bairro || 'Centro',
      cnae_principal: emp.pasta?.cnae_principal || emp.contrib?.cnae_principal || '',
      senha: acessoSenha.trim() || '123456',
      data_cadastro: new Date().toISOString().slice(0, 10),
    };
    const nextContrib = [novoContrib, ...contribuintes.filter((c) => cleanDoc(c.cnpj_cpf) !== emp.limpo)];
    setContribuintes(nextContrib);
    saveLocalArray(LS_CONTRIBUINTES, nextContrib);
    await saveContribuinteToSupabase(novoContrib);
    window.dispatchEvent(new Event('visa_contribuintes_updated'));
    onRefreshState();
    setLiberarAcessoDoc(null);
    setAcessoEmail('');
    setFeedback(
      `Acesso próprio liberado para ${emp.razaoSocial} (${emp.docFormatado}) com o e-mail ${novoContrib.email}.`
    );
  };

  const handleEnviarDocumento = async (e: React.FormEvent) => {
    e.preventDefault();
    const cnpjAlvo = docCnpj.trim() || (isExternalContador ? empresaIndividual?.docFormatado || '' : '');
    if (!cnpjAlvo || !docArquivo.trim()) {
      setFeedback('Selecione a empresa e informe o arquivo/protocolo do documento.');
      return;
    }
    const novoDoc: DocumentoContabilidade = {
      id: `doc-cont-${Date.now()}`,
      cnpj_empresa: formatDoc(cnpjAlvo),
      tipo_documento: docTipo,
      nome_arquivo: docArquivo.trim(),
      data_envio: new Date().toISOString().slice(0, 10),
      validade: docValidade || undefined,
      enviado_por: `Contabilidade (${activeContab?.nome_fantasia || activeContab?.razao_social || currentUser?.nome_completo || 'Contador'})`,
      origem_perfil: isExternalContador ? 'CONTABILIDADE' : 'SERVIDOR',
      status: 'ANALISE',
      observacao: docObs.trim(),
    };
    const nextDocs = [novoDoc, ...documentos];
    setDocumentos(nextDocs);
    saveLocalArray(LS_DOCS_CONTAB, nextDocs);
    await saveDocumentoContabilidadeToSupabase({
      ...novoDoc,
      contabilidade_id: activeContab?.id,
    });
    setDocArquivo('');
    setDocValidade('');
    setDocObs('');
    setFeedback(`Documento ${docTipo} registrado para o CNPJ ${novoDoc.cnpj_empresa}.`);
  };

  const handleBaixarResumoHtml = (emp: typeof portfolioEmpresas[number]) => {
    const docsEmp = documentos.filter((d) => cleanDoc(d.cnpj_empresa) === emp.limpo);
    const ckState = loadContabChecklistState(emp.limpo);
    const ckItems = getChecklistTemplateByPorte(emp.porte, emp.risco);
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Resumo Sanitário - ${emp.razaoSocial}</title><style>body{font-family:system-ui,-apple-system,sans-serif;color:#1e293b;margin:32px;line-height:1.45}h1{font-size:18px;margin:0 0 4px}h2{font-size:13px;margin:18px 0 8px;border-bottom:1px solid #cbd5e1;padding-bottom:4px;color:#285277}.meta{font-size:12px;color:#475569}table{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px}th,td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left}th{background:#f8fafc}</style></head><body><h1>Resumo de Regularidade Sanitária — VISA Balneário Camboriú</h1><div class="meta">Empresa: <strong>${emp.razaoSocial}</strong> · CNPJ/CPF: ${emp.docFormatado} · Porte: ${emp.porte} · Risco: ${emp.risco}</div><div class="meta">Pasta VISA: ${emp.pasta ? getDisplayPastaNumero(emp.pasta) : 'Aguardando abertura'} · Alvará: ${emp.alvaraMaisRecente ? `${emp.alvaraMaisRecente.numero_alvara} (${emp.alvaraMaisRecente.status} · Validade ${formatShortBrDate(emp.alvaraMaisRecente.validade)})` : 'Sem alvará vigente'}</div><h2>Checklist Sanitário por Porte (${emp.porte})</h2><table><thead><tr><th>Item</th><th>Exigência</th><th>Status</th></tr></thead><tbody>${ckItems.map((c) => `<tr><td>${c.titulo}</td><td>${c.categoria}</td><td>${ckState[c.id] || 'PENDENTE'}</td></tr>`).join('')}</tbody></table><h2>Processos e Exigências (${emp.procsEmpresa.length})</h2><table><thead><tr><th>Protocolo</th><th>Assunto</th><th>Situação</th><th>Prazo</th></tr></thead><tbody>${emp.procsEmpresa.length === 0 ? '<tr><td colspan="4">Nenhum processo registrado.</td></tr>' : emp.procsEmpresa.map((p) => `<tr><td>${p.num_processo}</td><td>${p.assunto}</td><td>${p.status}</td><td>${formatShortBrDate(p.prazo_vistoria || p.validade)}</td></tr>`).join('')}</tbody></table><h2>Documentos no Cofre (${docsEmp.length})</h2><table><thead><tr><th>Documento</th><th>Arquivo</th><th>Validade</th><th>Enviado por</th></tr></thead><tbody>${docsEmp.length === 0 ? '<tr><td colspan="4">Nenhum documento anexado.</td></tr>' : docsEmp.map((d) => `<tr><td>${d.tipo_documento}</td><td>${d.nome_arquivo}</td><td>${d.validade ? formatShortBrDate(d.validade) : '—'}</td><td>${d.enviado_por || '—'}</td></tr>`).join('')}</tbody></table><p style="font-size:11px;color:#64748b;margin-top:20px">Gerado em ${new Date().toLocaleDateString('pt-BR')} por ${activeContab?.razao_social || 'Portal VISA-BC'}.</p></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resumo_visa_${emp.limpo}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSalvarEscritorio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!escRazao.trim() || !isValidDocLength(escCnpj)) {
      setFeedback('Informe a Razão Social e CNPJ válido do escritório contábil.');
      return;
    }
    const novoEsc: ContabilidadeProfile = {
      id: `contab-${Date.now()}`,
      razao_social: escRazao.trim(),
      nome_fantasia: escRazao.trim(),
      cnpj: formatDoc(escCnpj),
      crc: escCrc.trim(),
      responsavel: escResp.trim() || 'Contador Responsável',
      email: escEmail.trim().toLowerCase(),
      telefone: escTel.trim(),
      cnpjs_vinculados: [],
      data_cadastro: new Date().toISOString().slice(0, 10),
    };
    const next = [novoEsc, ...contabilidades];
    setContabilidades(next);
    saveLocalArray(LS_CONTABILIDADES, next);
    setSelectedContabId(novoEsc.id);
    await saveContabilidadeToSupabase(novoEsc);
    setEscRazao('');
    setEscCnpj('');
    setEscCrc('');
    setEscResp('');
    setEscEmail('');
    setEscTel('');
    setSubTab('carteira');
    setFeedback(`Escritório ${novoEsc.razao_social} cadastrado.`);
  };

  const empresaResumoModal = resumoModalDoc
    ? portfolioEmpresas.find((e) => e.limpo === resumoModalDoc) || null
    : null;

  return (
    <div className="space-y-5 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
        <div>
          <h1 className="text-[17px] font-semibold text-slate-800 tracking-tight">
            Portal do Contador &amp; Carteira de Empresas
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isExternalContador
              ? 'Controle geral da carteira, gestão individual por porte da empresa, cofre de validades e acesso compartilhado'
              : 'Gestão multi-CNPJ com resolução automática da Pasta VISA de 6 dígitos, controle por porte e envio de documentos sanitários'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              onOpenWorkflowModal(
                'nova_demanda',
                empresaIndividual?.pastaParaModal || null,
                'alvara_inicial'
              )
            }
            className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isExternalContador ? 'Nova Solicitação' : 'Nova Demanda (Cliente)'}</span>
          </button>
          {!externalScope?.isExternal && (
            <button
              type="button"
              onClick={() => onNavigateClassic('portal_contador')}
              className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Portal clássico</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="px-3.5 py-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-emerald-700 hover:underline text-[11px] cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* Seleção do escritório ativo + Sub-tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-slate-600 whitespace-nowrap">Escritório ativo:</span>
          {isExternalContador ? (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-[#cfe0ee] bg-[#f4f8fc] px-2.5 py-1.5 text-xs font-medium text-[#285277]">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {activeContab?.razao_social || currentUser?.nome_completo}
                {activeContab?.crc || activeContab?.cnpj ? ` (${activeContab?.crc || activeContab?.cnpj})` : ''}
              </span>
            </div>
          ) : (
            <select
              value={activeContab?.id || ''}
              onChange={(e) => setSelectedContabId(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 min-w-[240px]"
            >
              {contabilidades.length === 0 ? (
                <option value="">Nenhum escritório cadastrado</option>
              ) : (
                contabilidades.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.razao_social} ({c.crc || c.cnpj})
                  </option>
                ))
              )}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md overflow-x-auto">
          {[
            { id: 'geral', label: `Torre de Controle (${portfolioEmpresas.length})` },
            { id: 'individual', label: 'Controle Individual & Porte' },
            { id: 'carteira', label: `Carteira & Acessos (${carteiraDocs.length})` },
            { id: 'documentos', label: `Cofre Documental (${documentosVisiveis.length})` },
            { id: 'agenda_carteira', label: `Agenda (${agendaVencimentos.length})` },
            { id: 'processos', label: `Processos (${processosCarteira.length})` },
            ...(!isExternalContador ? [{ id: 'escritorio', label: '+ Novo Escritório' }] : []),
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === t.id
                  ? 'bg-white text-slate-900 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ABA 1: TORRE DE CONTROLE GERAL */}
      {subTab === 'geral' && (
        <div className="space-y-4">
          {/* Semáforo clicável */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { id: 'TODOS' as const, label: 'Total da Carteira', val: portfolioEmpresas.length, tone: 'bg-[#f4f6f9] border-slate-200 text-slate-800' },
              { id: 'VIGENTE' as const, label: 'Alvarás Vigentes', val: semaforoContagem.vigentes, tone: 'bg-emerald-50/70 border-emerald-200 text-emerald-800' },
              { id: 'VENCENDO' as const, label: 'Vencendo ≤ 30d', val: semaforoContagem.vencendo, tone: 'bg-amber-50/80 border-amber-200 text-amber-800' },
              { id: 'VENCIDO' as const, label: 'Alvarás Vencidos', val: semaforoContagem.vencidos, tone: 'bg-[#f6ecef] border-[#e4cdd2] text-[#a13c46]' },
              { id: 'PENDENTE' as const, label: 'Sem Alvará / Triagem', val: semaforoContagem.pendentes, tone: 'bg-slate-50 border-slate-200 text-slate-700' },
            ].map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => setFiltroSemaforo(card.id)}
                className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${card.tone} ${
                  filtroSemaforo === card.id ? 'ring-1 ring-[#3b6d96]' : ''
                }`}
              >
                <div className="text-[11px] font-medium opacity-85">{card.label}</div>
                <div className="text-xl font-semibold tabular-nums mt-1">{card.val}</div>
              </button>
            ))}
          </div>

          {/* Filtros por Porte, Risco e Busca */}
          <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-2.5 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filtroBuscaGeral}
                onChange={(e) => setFiltroBuscaGeral(e.target.value)}
                placeholder="Buscar empresa por CNPJ, Razão Social ou Pasta..."
                className="w-full !pl-8 !py-1.5 !px-2.5 !text-xs rounded border border-slate-300"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={filtroPorte}
                onChange={(e) => setFiltroPorte(e.target.value as any)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="TODOS">Porte: Todos</option>
                <option value="MEI">Porte: MEI</option>
                <option value="ME">Porte: ME</option>
                <option value="EPP">Porte: EPP</option>
                <option value="DEMAIS">Porte: Demais Portes</option>
              </select>
              <select
                value={filtroRisco}
                onChange={(e) => setFiltroRisco(e.target.value as any)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="TODOS">Risco: Todos</option>
                <option value="ALTO">Alto Risco</option>
                <option value="MÉDIO">Médio Risco</option>
                <option value="BAIXO">Baixo Risco</option>
              </select>
            </div>
          </div>

          {/* Alerta de exigências abertas na carteira */}
          {semaforoContagem.exigenciasTotal > 0 && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3 space-y-1.5 text-xs">
              <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Exigências &amp; Notificações em Aberto na Carteira ({semaforoContagem.exigenciasTotal})</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {portfolioEmpresas.flatMap((emp) =>
                  emp.exigenciasAbertas.map((proc) => (
                    <button
                      key={proc.id}
                      type="button"
                      onClick={() => onSelectProcesso(proc)}
                      className="px-2.5 py-1 rounded bg-white border border-amber-200 hover:border-amber-400 text-[11px] text-slate-800 cursor-pointer"
                    >
                      <span className="font-mono font-semibold text-[#285277]">{proc.num_processo}</span> · {emp.razaoSocial} ({proc.status})
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tabela consolidada */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Pasta</th>
                    <th className="py-2.5 px-3.5">Empresa / CNPJ</th>
                    <th className="py-2.5 px-3.5">Porte</th>
                    <th className="py-2.5 px-3.5">Risco</th>
                    <th className="py-2.5 px-3.5">Alvará &amp; Validade</th>
                    <th className="py-2.5 px-3.5">Acesso Empresa</th>
                    <th className="py-2.5 px-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-xs">
                  {empresasFiltradasGeral.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        Nenhuma empresa encontrada para os filtros selecionados.
                      </td>
                    </tr>
                  ) : (
                    empresasFiltradasGeral.map((emp) => {
                      const isFocused = selectedClientDoc === emp.limpo;
                      return (
                        <tr
                          key={emp.limpo}
                          className={`transition-colors ${isFocused ? 'bg-[#eef5fb]' : 'hover:bg-[#f8fafc]'}`}
                        >
                          <td className={`${rowPad} font-mono font-semibold text-[#285277] whitespace-nowrap`}>
                            {emp.pasta ? getDisplayPastaNumero(emp.pasta) : 'Em triagem'}
                          </td>
                          <td className={`${rowPad} min-w-[200px]`}>
                            <div className="font-medium text-slate-800">{emp.razaoSocial}</div>
                            <div className="text-[11px] font-mono text-slate-500">{emp.docFormatado}</div>
                          </td>
                          <td className={`${rowPad} whitespace-nowrap`}>
                            <select
                              value={emp.porte}
                              onChange={(e) =>
                                saveContabClienteMeta({
                                  docLimpo: emp.limpo,
                                  porte: e.target.value as PorteEmpresa,
                                })
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#285277]"
                            >
                              <option value="MEI">MEI</option>
                              <option value="ME">ME</option>
                              <option value="EPP">EPP</option>
                              <option value="DEMAIS">DEMAIS</option>
                            </select>
                          </td>
                          <td className={`${rowPad} text-[11px] font-medium text-slate-700 whitespace-nowrap`}>
                            {emp.risco}
                          </td>
                          <td className={`${rowPad} whitespace-nowrap`}>
                            <span
                              className={`text-[11px] font-semibold ${
                                emp.semaforo === 'VIGENTE'
                                  ? 'text-emerald-700'
                                  : emp.semaforo === 'VENCENDO'
                                  ? 'text-amber-700'
                                  : emp.semaforo === 'VENCIDO'
                                  ? 'text-[#a13c46]'
                                  : 'text-slate-500'
                              }`}
                            >
                              {emp.semaforo === 'VIGENTE'
                                ? 'Vigente'
                                : emp.semaforo === 'VENCENDO'
                                ? `Vence em ${emp.diasValidadeAlvara}d`
                                : emp.semaforo === 'VENCIDO'
                                ? 'Vencido'
                                : 'Sem Alvará'}
                            </span>
                            {emp.alvaraMaisRecente?.validade && (
                              <div className="text-[10.5px] font-mono text-slate-500">
                                {formatShortBrDate(emp.alvaraMaisRecente.validade)}
                              </div>
                            )}
                          </td>
                          <td className={`${rowPad} whitespace-nowrap text-[11px]`}>
                            {emp.empresaTemAcessoProprio ? (
                              <span className="text-emerald-700 font-medium">Conta ativa</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setLiberarAcessoDoc(emp.limpo);
                                  setAcessoEmail(emp.pasta?.email || '');
                                  setSubTab('individual');
                                  setLocalIndividualDoc(emp.limpo);
                                }}
                                className="text-[#3b6d96] hover:underline font-medium cursor-pointer"
                              >
                                Liberar acesso
                              </button>
                            )}
                          </td>
                          <td className={`${rowPad} text-right space-x-2 whitespace-nowrap`}>
                            {onSelectClientDoc && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectClientDoc(isFocused ? null : emp.limpo);
                                }}
                                className="text-[#285277] font-semibold hover:underline cursor-pointer"
                              >
                                {isFocused ? 'Sair do foco' : 'Focar'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setLocalIndividualDoc(emp.limpo);
                                if (onSelectClientDoc) onSelectClientDoc(emp.limpo);
                                setSubTab('individual');
                              }}
                              className="text-slate-700 font-medium hover:underline cursor-pointer"
                            >
                              Controle
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenWorkflowModal(
                                  'nova_demanda',
                                  emp.pastaParaModal,
                                  emp.semaforo === 'VENCIDO' || emp.semaforo === 'VENCENDO'
                                    ? 'renovacao_alvara'
                                    : 'alvara_inicial'
                                )
                              }
                              className="text-emerald-700 font-medium hover:underline cursor-pointer"
                            >
                              + Solicitar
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

      {/* ABA 2: CONTROLE INDIVIDUAL POR PORTE + RESUMO DO CLIENTE */}
      {subTab === 'individual' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <span className="font-semibold text-slate-700 whitespace-nowrap">Empresa selecionada:</span>
              <select
                value={individualCleanDoc}
                onChange={(e) => {
                  const v = e.target.value;
                  setLocalIndividualDoc(v);
                  if (onSelectClientDoc) onSelectClientDoc(v || null);
                }}
                className="rounded border border-slate-300 bg-[#f8fafc] px-2.5 py-1.5 text-xs font-medium text-slate-900 max-w-md w-full"
              >
                {portfolioEmpresas.length === 0 ? (
                  <option value="">Nenhuma empresa vinculada</option>
                ) : (
                  portfolioEmpresas.map((emp) => (
                    <option key={emp.limpo} value={emp.limpo}>
                      {emp.docFormatado} — {emp.razaoSocial} ({emp.porte})
                    </option>
                  ))
                )}
              </select>
            </div>
            {empresaIndividual && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setResumoModalDoc(empresaIndividual.limpo)}
                  className="px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Gerar Resumo do Cliente</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenWorkflowModal('nova_demanda', empresaIndividual.pastaParaModal, 'alvara_inicial')
                  }
                  className="px-2.5 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
                >
                  + Solicitar Serviço
                </button>
              </div>
            )}
          </div>

          {!empresaIndividual ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-400">
              Vincule uma empresa na aba Carteira &amp; Acessos para visualizar o controle individual.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Cartão da Empresa + Porte + Acesso Próprio */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{empresaIndividual.razaoSocial}</h3>
                      <p className="text-[11px] font-mono text-slate-500">
                        {empresaIndividual.docFormatado} · Pasta VISA{' '}
                        {empresaIndividual.pasta ? getDisplayPastaNumero(empresaIndividual.pasta) : 'Aguardando abertura'}
                      </p>
                    </div>
                    {(empresaIndividual.pasta || !isExternalContador) && (
                      <button
                        type="button"
                        onClick={() => onOpenDossiePorDoc(empresaIndividual.docFormatado, empresaIndividual.razaoSocial)}
                        className="px-2.5 py-1 rounded border border-slate-300 text-[#285277] text-[11px] font-medium hover:bg-slate-50 cursor-pointer"
                      >
                        Dossiê 360°
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-[10.5px] text-slate-500 mb-0.5">Porte</label>
                      <select
                        value={empresaIndividual.porte}
                        onChange={(e) =>
                          saveContabClienteMeta({
                            docLimpo: empresaIndividual.limpo,
                            porte: e.target.value as PorteEmpresa,
                          })
                        }
                        className="w-full rounded border border-slate-300 bg-[#f8fafc] px-2 py-1 text-xs font-semibold text-[#285277]"
                      >
                        <option value="MEI">MEI</option>
                        <option value="ME">ME</option>
                        <option value="EPP">EPP</option>
                        <option value="DEMAIS">DEMAIS</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-slate-500 mb-0.5">Risco Sanitário</label>
                      <div className="px-2 py-1 rounded bg-slate-50 border border-slate-200 font-medium text-slate-700 truncate">
                        {empresaIndividual.risco}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-slate-500 mb-0.5">Alvará</label>
                      <div className="px-2 py-1 rounded bg-slate-50 border border-slate-200 font-medium text-slate-800 truncate">
                        {empresaIndividual.alvaraMaisRecente
                          ? `${empresaIndividual.alvaraMaisRecente.status}`
                          : empresaIndividual.pasta?.alvara_atualizado || 'Sem Alvará'}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-slate-500 mb-0.5">Permissão Escritório</label>
                      <select
                        value={empresaIndividual.permissaoContador}
                        onChange={(e) =>
                          saveContabClienteMeta({
                            docLimpo: empresaIndividual.limpo,
                            porte: empresaIndividual.porte,
                            permissaoContador: e.target.value as 'TOTAL' | 'CONSULTA',
                          })
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                      >
                        <option value="TOTAL">Acesso Total</option>
                        <option value="CONSULTA">Somente Consulta</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Acesso Direto da Empresa */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-[#3b6d96]" />
                      <span>Acesso Direto da Própria Empresa</span>
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        empresaIndividual.empresaTemAcessoProprio ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {empresaIndividual.empresaTemAcessoProprio ? 'Conta Ativa' : 'Sem Conta Própria'}
                    </span>
                  </div>
                  {empresaIndividual.empresaTemAcessoProprio && liberarAcessoDoc !== empresaIndividual.limpo ? (
                    <div className="space-y-2 text-[11.5px] text-slate-600">
                      <p>
                        Esta empresa já possui login próprio pelo e-mail{' '}
                        <strong className="text-slate-800">{empresaIndividual.contrib?.email}</strong> ou CNPJ{' '}
                        <strong className="font-mono">{empresaIndividual.docFormatado}</strong>, compartilhando os mesmos processos e cofre de documentos.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setLiberarAcessoDoc(empresaIndividual.limpo);
                          setAcessoEmail(empresaIndividual.contrib?.email || '');
                        }}
                        className="text-[#3b6d96] hover:underline font-medium cursor-pointer"
                      >
                        Atualizar e-mail / senha de acesso da empresa
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleLiberarAcessoEmpresa(e, empresaIndividual.limpo)} className="space-y-2">
                      <p className="text-[11px] text-slate-500">
                        Libere o acesso para que o empresário também entre na própria conta e acompanhe processos e documentos junto com a contabilidade.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="email"
                          required
                          value={acessoEmail}
                          onChange={(e) => {
                            if (liberarAcessoDoc !== empresaIndividual.limpo) {
                              setLiberarAcessoDoc(empresaIndividual.limpo);
                            }
                            setAcessoEmail(e.target.value);
                          }}
                          placeholder="E-mail da empresa *"
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={acessoSenha}
                          onChange={(e) => setAcessoSenha(e.target.value)}
                          placeholder="Senha inicial"
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-mono"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-3 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
                      >
                        {empresaIndividual.empresaTemAcessoProprio ? 'Atualizar Acesso da Empresa' : 'Liberar Acesso Próprio da Empresa'}
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {/* Checklist Sanitário Adaptado ao Porte */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    Checklist Sanitário Individual — Porte {empresaIndividual.porte} ({empresaIndividual.risco})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {checklistIndividualItems.filter((i) => checklistIndividualState[i.id] === 'EM_DIA').length} de{' '}
                    {checklistIndividualItems.length} item(ns) em dia
                  </span>
                </div>
                <div className="divide-y divide-slate-200/80 text-xs">
                  {checklistIndividualItems.map((item) => {
                    const st = checklistIndividualState[item.id] || 'PENDENTE';
                    return (
                      <div key={item.id} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800">
                            {item.titulo}{' '}
                            <span className="text-[10px] font-semibold text-slate-500 uppercase ml-1">
                              ({item.categoria})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">{item.descricao}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={st}
                            onChange={(e) =>
                              saveContabChecklistItemStatus(
                                empresaIndividual.limpo,
                                item.id,
                                e.target.value as ChecklistStatusValue
                              )
                            }
                            className={`rounded border px-2 py-1 text-[11px] font-medium ${
                              st === 'EM_DIA'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : st === 'NAO_APLICAVEL'
                                ? 'border-slate-200 bg-slate-100 text-slate-500'
                                : 'border-amber-200 bg-amber-50 text-amber-800'
                            }`}
                          >
                            <option value="PENDENTE">Pendente</option>
                            <option value="EM_DIA">Em Dia</option>
                            <option value="NAO_APLICAVEL">Não Aplicável</option>
                          </select>
                          {item.servicoSugerido && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenWorkflowModal('nova_demanda', empresaIndividual.pastaParaModal, item.servicoSugerido)
                              }
                              className="px-2.5 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
                            >
                              Solicitar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setDocCnpj(empresaIndividual.docFormatado);
                              setSubTab('documentos');
                            }}
                            className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium cursor-pointer"
                          >
                            Anexar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA 3: CARTEIRA & VÍNCULOS */}
      {subTab === 'carteira' && (
        <div className="space-y-4">
          <form onSubmit={handleVincularEmpresa} className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Vincular CNPJ/CPF à carteira *</label>
              <input
                type="text"
                value={novoClienteDoc}
                onChange={(e) => setNovoClienteDoc(e.target.value)}
                placeholder="00.000.000/0001-00 ou CPF"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Razão Social (opcional se CNPJ novo)</label>
              <input
                type="text"
                value={novoClienteRazao}
                onChange={(e) => setNovoClienteRazao(e.target.value)}
                placeholder="Consulta automática Receita se vazio"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Porte</label>
              <select
                value={novoClientePorte}
                onChange={(e) => setNovoClientePorte(e.target.value as PorteEmpresa)}
                className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs bg-white"
              >
                <option value="MEI">MEI</option>
                <option value="ME">ME</option>
                <option value="EPP">EPP</option>
                <option value="DEMAIS">DEMAIS</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full px-3 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                {isExternalContador ? 'Vincular CNPJ' : 'Vincular & Pasta'}
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Pasta VISA</th>
                  <th className="py-2.5 px-3.5">CNPJ / CPF</th>
                  <th className="py-2.5 px-3.5">Empresa / Cliente</th>
                  <th className="py-2.5 px-3.5">Porte / Permissão</th>
                  <th className="py-2.5 px-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-xs">
                {portfolioEmpresas.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Nenhuma empresa vinculada a este escritório ainda.
                    </td>
                  </tr>
                ) : (
                  portfolioEmpresas.map((emp) => (
                    <tr key={emp.limpo} className="hover:bg-[#f8fafc] transition-colors">
                      <td className={`${rowPad} font-mono font-semibold text-[#285277]`}>
                        {emp.pasta ? getDisplayPastaNumero(emp.pasta) : 'Aguardando VISA'}
                      </td>
                      <td className={`${rowPad} font-mono text-slate-600 tabular-nums`}>{emp.docFormatado}</td>
                      <td className={`${rowPad} font-medium text-slate-800`}>
                        <div>{emp.razaoSocial}</div>
                        <div className="text-[11px] text-slate-500">
                          {emp.empresaTemAcessoProprio ? `Conta própria ativa (${emp.contrib?.email})` : 'Somente via contabilidade'}
                        </div>
                      </td>
                      <td className={`${rowPad} text-slate-600`}>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[#285277]">{emp.porte}</span>
                          <span>·</span>
                          <select
                            value={emp.permissaoContador}
                            onChange={(e) =>
                              saveContabClienteMeta({
                                docLimpo: emp.limpo,
                                porte: emp.porte,
                                permissaoContador: e.target.value as 'TOTAL' | 'CONSULTA',
                              })
                            }
                            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px]"
                          >
                            <option value="TOTAL">Acesso Total</option>
                            <option value="CONSULTA">Somente Consulta</option>
                          </select>
                        </div>
                      </td>
                      <td className={`${rowPad} text-right space-x-2 whitespace-nowrap`}>
                        {(emp.pasta || !isExternalContador) && (
                          <button
                            type="button"
                            onClick={() => onOpenDossiePorDoc(emp.docFormatado, emp.razaoSocial)}
                            className="text-[#3b6d96] font-medium hover:underline cursor-pointer"
                          >
                            Dossiê 360°
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setLocalIndividualDoc(emp.limpo);
                            if (onSelectClientDoc) onSelectClientDoc(emp.limpo);
                            setSubTab('individual');
                          }}
                          className="text-slate-700 font-medium hover:underline cursor-pointer"
                        >
                          Controle &amp; Acesso
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenWorkflowModal('nova_demanda', emp.pastaParaModal, 'alvara_inicial')}
                          className="text-emerald-700 font-medium hover:underline cursor-pointer"
                        >
                          {isExternalContador ? '+ Solicitação' : '+ Demanda'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABA 4: PROCESSOS */}
      {subTab === 'processos' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3.5">Pasta</th>
                <th className="py-2.5 px-3.5">Protocolo</th>
                <th className="py-2.5 px-3.5">Empresa</th>
                <th className="py-2.5 px-3.5">Assunto</th>
                <th className="py-2.5 px-3.5">Status</th>
                <th className="py-2.5 px-3.5 text-right">Prazo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-xs">
              {processosCarteira.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Nenhum processo vinculado à seleção atual no momento.
                  </td>
                </tr>
              ) : (
                processosCarteira.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => onSelectProcesso(p)}
                    className="hover:bg-[#f8fafc] cursor-pointer"
                  >
                    <td className={`${rowPad} font-mono font-semibold text-[#285277]`}>
                      {p.numero_pasta || p.pasta || '—'}
                    </td>
                    <td className={`${rowPad} font-mono text-slate-700`}>{p.num_processo}</td>
                    <td className={`${rowPad} font-medium text-slate-800`}>{p.razao_social}</td>
                    <td className={`${rowPad} text-slate-600`}>
                      <div>{p.assunto}</div>
                      {p.solicitante_nome && (
                        <div className="text-[10.5px] text-slate-400">Por: {p.solicitante_nome}</div>
                      )}
                    </td>
                    <td className={`${rowPad} font-medium text-slate-700`}>{p.status}</td>
                    <td className={`${rowPad} text-right font-mono text-slate-500 tabular-nums`}>
                      {formatShortBrDate(p.prazo_vistoria || p.validade)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ABA 5: COFRE DOCUMENTAL COM VALIDADE */}
      {subTab === 'documentos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={handleEnviarDocumento} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs">
            <h3 className="text-xs font-semibold text-slate-800">Protocolar Documento no Cofre Compartilhado</h3>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">CNPJ da Empresa *</label>
              {isExternalContador ? (
                <select
                  required
                  value={docCnpj || (empresaIndividual?.docFormatado ?? '')}
                  onChange={(e) => setDocCnpj(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="">Selecione uma empresa da sua carteira...</option>
                  {portfolioEmpresas.map((emp) => (
                    <option key={emp.limpo} value={emp.docFormatado}>
                      {emp.docFormatado} — {emp.razaoSocial}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={docCnpj}
                  onChange={(e) => setDocCnpj(e.target.value)}
                  placeholder="00.000.000/0001-00"
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              )}
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipo de Documento</label>
              <select
                value={docTipo}
                onChange={(e) => setDocTipo(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="PGRSS">PGRSS</option>
                <option value="Manual de Boas Práticas">Manual de Boas Práticas</option>
                <option value="Laudo de Dedetização">Laudo de Dedetização (CCPU)</option>
                <option value="Laudo de Potabilidade">Laudo de Potabilidade da Água</option>
                <option value="Contrato Social / Alteração">Contrato Social / Alteração</option>
                <option value="Comprovante de Taxa / TMI">Comprovante de Taxa / TMI</option>
                <option value="ART / CRT Responsável Técnico">ART / CRT Responsável Técnico</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Nome / Arquivo *</label>
                <input
                  type="text"
                  required
                  value={docArquivo}
                  onChange={(e) => setDocArquivo(e.target.value)}
                  placeholder="Ex: PGRSS_2026.pdf"
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Validade (alerta)</label>
                <input
                  type="date"
                  value={docValidade}
                  onChange={(e) => setDocValidade(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Observações</label>
              <textarea
                rows={2}
                value={docObs}
                onChange={(e) => setDocObs(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium cursor-pointer"
            >
              Registrar no Cofre
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 text-xs font-semibold text-slate-700">
              Cofre Compartilhado ({documentosVisiveis.length})
            </div>
            <div className="divide-y divide-slate-200/80 text-xs">
              {documentosVisiveis.length === 0 ? (
                <p className="p-6 text-center text-slate-400">Nenhum documento enviado ainda.</p>
              ) : (
                documentosVisiveis.slice(0, 40).map((d) => {
                  const diasVal = d.validade ? diffDaysFromToday(d.validade) : null;
                  return (
                    <div key={d.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800 truncate">{d.tipo_documento} · {d.nome_arquivo}</div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-mono">{d.cnpj_empresa}</span> · {formatShortBrDate(d.data_envio)}
                          {d.enviado_por ? ` · ${d.enviado_por}` : ''}
                          {d.validade ? ` · Validade: ${formatShortBrDate(d.validade)}` : ''}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          diasVal !== null && diasVal < 0
                            ? 'text-[#a13c46]'
                            : diasVal !== null && diasVal <= 30
                            ? 'text-amber-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {diasVal !== null && diasVal < 0
                          ? 'VENCIDO'
                          : diasVal !== null && diasVal <= 30
                          ? `Vence em ${diasVal}d`
                          : d.status}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ABA 6: AGENDA DE VENCIMENTOS CONSOLIDADA */}
      {subTab === 'agenda_carteira' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-xs">
            <span className="font-semibold text-slate-800 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#3b6d96]" />
              <span>Agenda de Obrigações &amp; Vencimentos da Carteira</span>
            </span>
            <div className="flex items-center gap-1">
              {[
                { id: 'TODOS', label: 'Todos' },
                { id: 'VENCIDOS', label: 'Vencidos' },
                { id: '30D', label: 'Até 30 dias' },
                { id: '90D', label: 'Até 90 dias' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFiltroAgendaJanela(opt.id as any)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                    filtroAgendaJanela === opt.id
                      ? 'bg-[#3b6d96] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="divide-y divide-slate-200/80 text-xs">
              {agendaVencimentos.length === 0 ? (
                <p className="p-8 text-center text-slate-400">
                  Nenhum vencimento ou prazo pendente localizado nesta janela.
                </p>
              ) : (
                agendaVencimentos.map((item) => (
                  <div key={item.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#f8fafc]">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800">
                        <span className="font-semibold text-[#285277] mr-1.5">[{item.tipo}]</span>
                        {item.empresa} — {item.titulo}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {item.docFormatado} · Data ref.: {item.dataRef ? formatShortBrDate(item.dataRef) : 'Sem prazo'}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          item.dias !== null && item.dias < 0
                            ? 'text-[#a13c46]'
                            : item.dias !== null && item.dias <= 30
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {item.dias === null
                          ? 'Sem prazo'
                          : item.dias < 0
                          ? `Vencido há ${Math.abs(item.dias)}d`
                          : item.dias === 0
                          ? 'Vence hoje'
                          : `Faltam ${item.dias}d`}
                      </span>
                      {item.proc ? (
                        <button
                          type="button"
                          onClick={() => onSelectProcesso(item.proc!)}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium cursor-pointer"
                        >
                          Ver Processo
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenWorkflowModal(
                              'nova_demanda',
                              item.pastaParaModal,
                              item.tipo === 'ALVARÁ' ? 'renovacao_alvara' : 'alvara_inicial'
                            )
                          }
                          className="px-2.5 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
                        >
                          Renovar / Protocolar
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ABA 7: NOVO ESCRITÓRIO (INTERNO) */}
      {subTab === 'escritorio' && (
        <form onSubmit={handleSalvarEscritorio} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs max-w-2xl">
          <h3 className="text-xs font-semibold text-slate-800">Cadastrar Novo Escritório de Contabilidade</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Razão Social *</label>
              <input type="text" required value={escRazao} onChange={(e) => setEscRazao(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">CNPJ *</label>
              <input type="text" required value={escCnpj} onChange={(e) => setEscCnpj(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">CRC</label>
              <input type="text" value={escCrc} onChange={(e) => setEscCrc(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Contador Responsável</label>
              <input type="text" value={escResp} onChange={(e) => setEscResp(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">E-mail</label>
              <input type="email" value={escEmail} onChange={(e) => setEscEmail(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Telefone</label>
              <input type="text" value={escTel} onChange={(e) => setEscTel(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
            </div>
          </div>
          <button type="submit" className="px-4 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium cursor-pointer">
            Salvar Escritório Contábil
          </button>
        </form>
      )}

      {/* Modal de Resumo Executivo do Cliente */}
      {empresaResumoModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setResumoModalDoc(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-lg text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#f8fafc] border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Resumo Sanitário — {empresaResumoModal.razaoSocial}
                </h3>
                <p className="text-[11px] font-mono text-slate-500">
                  {empresaResumoModal.docFormatado} · Porte {empresaResumoModal.porte} · {empresaResumoModal.risco}
                </p>
              </div>
              <button type="button" onClick={() => setResumoModalDoc(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded bg-[#f4f6f9] border border-slate-200">
                  <div className="text-[10.5px] text-slate-500">Pasta VISA</div>
                  <div className="font-mono font-semibold text-[#285277]">
                    {empresaResumoModal.pasta ? getDisplayPastaNumero(empresaResumoModal.pasta) : 'Aguardando'}
                  </div>
                </div>
                <div className="p-2.5 rounded bg-[#f4f6f9] border border-slate-200">
                  <div className="text-[10.5px] text-slate-500">Alvará</div>
                  <div className="font-semibold text-slate-800">{empresaResumoModal.semaforo}</div>
                </div>
                <div className="p-2.5 rounded bg-[#f4f6f9] border border-slate-200">
                  <div className="text-[10.5px] text-slate-500">Processos</div>
                  <div className="font-semibold text-slate-800">{empresaResumoModal.procsEmpresa.length}</div>
                </div>
                <div className="p-2.5 rounded bg-[#f4f6f9] border border-slate-200">
                  <div className="text-[10.5px] text-slate-500">Exigências</div>
                  <div className="font-semibold text-amber-700">{empresaResumoModal.exigenciasAbertas.length}</div>
                </div>
              </div>
              <div>
                <h4 className="font-semibold text-slate-800 mb-1.5">Checklist por Porte ({empresaResumoModal.porte})</h4>
                <div className="border border-slate-200 rounded divide-y divide-slate-100">
                  {getChecklistTemplateByPorte(empresaResumoModal.porte, empresaResumoModal.risco).map((c) => {
                    const st = loadContabChecklistState(empresaResumoModal.limpo)[c.id] || 'PENDENTE';
                    return (
                      <div key={c.id} className="px-3 py-2 flex items-center justify-between">
                        <span>{c.titulo}</span>
                        <span className="font-semibold text-slate-700">{st}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-[#f8fafc] border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResumoModalDoc(null)}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-600 cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => handleBaixarResumoHtml(empresaResumoModal)}
                className="px-3.5 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Relatório para Cliente</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. LABORATÓRIO NA ESTÉTICA CAPA TESTE (SEM ALTERAR JANELAS ORIGINAIS DO LAB)
// ============================================================================
interface SinncLaboratorioAestheticViewProps {
  metrics: SinncDashboardMetrics;
  amostrasLaboratorio: AmostraLaboratorioItem[];
  pontosColeta: PontoColetaLaboratorio[];
  isExternal?: boolean;
  onOpenDossiePorDoc: (doc: string, razaoFallback?: string) => void;
  onOpenSolicitarLab: (pasta?: PastaVisaItem | null) => void;
  onOpenTermoColeta?: (amostra?: AmostraLaboratorioItem | null, solicitacao?: SolicitacaoLaudoPotabilidadeItem | null) => void;
  onOpenLaudoOficial?: (amostra?: AmostraLaboratorioItem | null, solicitacao?: SolicitacaoLaudoPotabilidadeItem | null) => void;
  onNavigateClassic: (view: string) => void;
  compactDensity: boolean;
}

export const SinncLaboratorioAestheticView: React.FC<SinncLaboratorioAestheticViewProps> = ({
  metrics,
  amostrasLaboratorio,
  pontosColeta,
  isExternal = false,
  onOpenDossiePorDoc,
  onOpenSolicitarLab,
  onOpenTermoColeta,
  onOpenLaudoOficial,
  onNavigateClassic,
  compactDensity,
}) => {
  const [subTab, setSubTab] = useState<'amostras' | 'solicitacoes' | 'pontos'>('amostras');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const rowPad = compactDensity ? 'py-2 px-3' : 'py-2.5 px-3.5';
  const q = query.trim().toLowerCase();

  const pastaByDoc = useMemo(() => {
    const map = new Map<string, PastaVisaItem>();
    metrics.pastasLocais.forEach((pt) => {
      const limpo = cleanDoc(pt.cpf_cnpj_limpo || pt.cnpj_cpf);
      if (limpo) map.set(limpo, pt);
    });
    return map;
  }, [metrics.pastasLocais]);

  const filtradasAmostras = useMemo(() => {
    return amostrasLaboratorio.filter((a) => {
      if (statusFilter === 'NAO_CONFORME') {
        if (a.status !== 'NÃO CONFORME' && a.status !== 'NAO_CONFORME' && a.status !== 'INTERDITADO') return false;
      } else if (statusFilter === 'CONFORME') {
        if (a.status !== 'CONFORME' && a.status !== 'LAUDO EMITIDO') return false;
      } else if (statusFilter === 'PENDENTES') {
        if (a.status === 'CONFORME' || a.status === 'LAUDO EMITIDO' || a.status === 'NÃO CONFORME') return false;
      }
      if (!q) return true;
      return (
        (a.codigo_amostra || '').toLowerCase().includes(q) ||
        (a.interessado || a.estabelecimento || '').toLowerCase().includes(q) ||
        (a.cnpj_cpf || '').toLowerCase().includes(q) ||
        (a.bairro || '').toLowerCase().includes(q) ||
        (a.local_coleta || '').toLowerCase().includes(q)
      );
    });
  }, [amostrasLaboratorio, statusFilter, q]);

  const filtradasSolicitacoes = useMemo(() => {
    return metrics.solicitacoesLabLocais.filter((s) => {
      if (!q) return true;
      return (
        (s.protocolo_1doc || '').toLowerCase().includes(q) ||
        (s.razao_social || '').toLowerCase().includes(q) ||
        (s.cnpj_cpf || '').toLowerCase().includes(q)
      );
    });
  }, [metrics.solicitacoesLabLocais, q]);

  return (
    <div className="space-y-5 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
        <div>
          <h1 className="text-[17px] font-semibold text-slate-800 tracking-tight">
            Laboratório Municipal de Água &amp; Potabilidade
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isExternal
              ? 'Solicitações e laudos de potabilidade vinculados exclusivamente à sua conta'
              : 'Painel integrado à Pasta VISA · Janelas, termos de coleta e laudos oficiais preservados sem alterações'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenSolicitarLab(null)}
            className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Droplet className="w-3.5 h-3.5" />
            <span>Solicitar Coleta / Potabilidade</span>
          </button>
          {!isExternal && (
            <button
              type="button"
              onClick={() => onNavigateClassic('laboratorio')}
              className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Abrir Laboratório original</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* KPIs Laboratório */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total de amostras', value: amostrasLaboratorio.length, sub: 'Registros físico-químicos e microbiológicos' },
          { label: 'Aguardando coleta / análise', value: metrics.amostrasAguardando, sub: 'Em andamento no laboratório' },
          { label: 'Resultados não conformes', value: metrics.amostrasInsatisfatorias, sub: isExternal ? 'Acompanhe análises fora do padrão' : 'Requerem ação fiscal na Pasta', danger: metrics.amostrasInsatisfatorias > 0 },
          { label: 'Solicitações de potabilidade', value: metrics.solicitacoesLabLocais.length, sub: isExternal ? 'Protocolos de coleta solicitados' : `${pontosColeta.length} ponto(s) monitorado(s)` },
        ].map((k) => (
          <div key={k.label} className="bg-[#f4f6f9] border border-slate-200/90 rounded-lg p-3.5">
            <div className="text-[11.5px] font-medium text-slate-600">{k.label}</div>
            <div className={`text-2xl font-semibold tabular-nums mt-1 ${k.danger ? 'text-[#a13c46]' : 'text-slate-800'}`}>
              {k.value}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Filtro e Sub-abas */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por amostra, estabelecimento, CNPJ ou bairro..."
            className="!pl-8 !py-1.5 !px-3 !text-xs !font-normal !rounded-md !border-slate-300 !bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md">
            {[
              { id: 'amostras', label: `Amostras (${amostrasLaboratorio.length})` },
              { id: 'solicitacoes', label: `Solicitações (${metrics.solicitacoesLabLocais.length})` },
              ...(!isExternal ? [{ id: 'pontos', label: `Pontos de Coleta (${pontosColeta.length})` }] : []),
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as any)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  subTab === t.id ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {subTab === 'amostras' && (
        <div className="space-y-3">
          <div className="flex items-center gap-1 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md w-fit">
            {[
              { id: 'TODOS', label: 'Todas' },
              { id: 'PENDENTES', label: 'Em andamento' },
              { id: 'CONFORME', label: 'Conformes' },
              { id: 'NAO_CONFORME', label: 'Não conformes' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                  statusFilter === f.id ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600'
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
                    <th className="py-2.5 px-3.5">Pasta</th>
                    <th className="py-2.5 px-3.5">Amostra</th>
                    <th className="py-2.5 px-3.5">Estabelecimento / Ponto</th>
                    <th className="py-2.5 px-3.5">Coleta</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5 text-right">Documentos Oficiais</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-xs">
                  {filtradasAmostras.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        Nenhuma amostra encontrada para este filtro.
                      </td>
                    </tr>
                  ) : (
                    filtradasAmostras.slice(0, 60).map((am) => {
                      const pt = am.cnpj_cpf ? pastaByDoc.get(cleanDoc(am.cnpj_cpf)) : undefined;
                      const isBad = am.status === 'NÃO CONFORME' || am.status === 'NAO_CONFORME' || am.status === 'INTERDITADO';
                      const isOk = am.status === 'CONFORME' || am.status === 'LAUDO EMITIDO';
                      return (
                        <tr key={am.id} className="hover:bg-[#f8fafc] transition-colors">
                          <td className={`${rowPad} font-mono whitespace-nowrap`}>
                            {pt ? (
                              <button
                                type="button"
                                onClick={() => onOpenDossiePorDoc(pt.cnpj_cpf, pt.razao_social)}
                                className="px-2 py-0.5 rounded bg-[#e6eef6] text-[#285277] font-semibold cursor-pointer"
                              >
                                {getDisplayPastaNumero(pt)}
                              </button>
                            ) : am.cnpj_cpf ? (
                              <button
                                type="button"
                                onClick={() => onOpenDossiePorDoc(am.cnpj_cpf!, am.interessado || am.estabelecimento)}
                                className="text-[#3b6d96] hover:underline cursor-pointer"
                              >
                                Vincular
                              </button>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className={`${rowPad} font-mono font-medium text-slate-800 whitespace-nowrap`}>
                            #{am.codigo_amostra}
                            {am.protocolo ? <div className="text-[10.5px] text-slate-500">Prot. {am.protocolo}</div> : null}
                          </td>
                          <td className={`${rowPad}`}>
                            <div className="font-medium text-slate-800">{am.interessado || am.estabelecimento || am.local_coleta}</div>
                            <div className="text-[11px] text-slate-500">{am.local_coleta} · {am.bairro}</div>
                          </td>
                          <td className={`${rowPad} text-slate-600 whitespace-nowrap tabular-nums`}>
                            <div>{am.data_coleta || '—'}</div>
                            <div className="text-[11px] text-slate-500">{am.fiscal_coletor || '—'}</div>
                          </td>
                          <td className={`${rowPad} font-semibold whitespace-nowrap ${isBad ? 'text-[#a13c46]' : isOk ? 'text-emerald-700' : 'text-slate-700'}`}>
                            {am.status}
                          </td>
                          <td className={`${rowPad} text-right whitespace-nowrap space-x-1.5`}>
                            {onOpenTermoColeta && (
                              <button
                                type="button"
                                onClick={() => onOpenTermoColeta(am, null)}
                                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer"
                              >
                                Termo Coleta
                              </button>
                            )}
                            {onOpenLaudoOficial && (
                              <button
                                type="button"
                                onClick={() => onOpenLaudoOficial(am, null)}
                                className="px-2.5 py-1 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-[11px] font-medium cursor-pointer"
                              >
                                Laudo Oficial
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
        </div>
      )}

      {subTab === 'solicitacoes' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3.5">Protocolo</th>
                <th className="py-2.5 px-3.5">Estabelecimento</th>
                <th className="py-2.5 px-3.5">Pontos / Taxa</th>
                <th className="py-2.5 px-3.5">Status</th>
                <th className="py-2.5 px-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-xs">
              {filtradasSolicitacoes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Nenhuma solicitação de potabilidade registrada.
                  </td>
                </tr>
              ) : (
                filtradasSolicitacoes.map((sol) => (
                  <tr key={sol.id} className="hover:bg-[#f8fafc]">
                    <td className={`${rowPad} font-mono text-slate-700`}>{sol.protocolo_1doc || sol.id}</td>
                    <td className={`${rowPad}`}>
                      <div className="font-medium text-slate-800">{sol.razao_social}</div>
                      <div className="text-[11px] font-mono text-slate-500">{sol.cnpj_cpf}</div>
                    </td>
                    <td className={`${rowPad} tabular-nums text-slate-600`}>
                      {sol.quantidade_pontos} ponto(s) · {sol.taxa_ufm_total} UFM
                    </td>
                    <td className={`${rowPad} font-medium text-slate-700`}>{sol.status_solicitacao}</td>
                    <td className={`${rowPad} text-right space-x-2 whitespace-nowrap`}>
                      {onOpenTermoColeta && (
                        <button
                          type="button"
                          onClick={() => onOpenTermoColeta(null, sol)}
                          className="text-slate-600 hover:underline font-medium cursor-pointer"
                        >
                          Termo
                        </button>
                      )}
                      {onOpenLaudoOficial && (
                        <button
                          type="button"
                          onClick={() => onOpenLaudoOficial(null, sol)}
                          className="text-[#3b6d96] hover:underline font-medium cursor-pointer"
                        >
                          Laudo
                        </button>
                      )}
                      {sol.cnpj_cpf && (
                        <button
                          type="button"
                          onClick={() => onOpenDossiePorDoc(sol.cnpj_cpf, sol.razao_social)}
                          className="text-slate-700 hover:underline font-medium cursor-pointer"
                        >
                          Pasta
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'pontos' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3.5">Ponto</th>
                <th className="py-2.5 px-3.5">Local</th>
                <th className="py-2.5 px-3.5">Endereço</th>
                <th className="py-2.5 px-3.5">Bairro</th>
                <th className="py-2.5 px-3.5 text-right">Matriz</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-xs">
              {pontosColeta.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Nenhum ponto de coleta cadastrado.
                  </td>
                </tr>
              ) : (
                pontosColeta.map((pt) => (
                  <tr key={pt.id} className="hover:bg-[#f8fafc]">
                    <td className={`${rowPad} font-semibold text-slate-800`}>{pt.ponto}</td>
                    <td className={`${rowPad} text-slate-700`}>{pt.local}</td>
                    <td className={`${rowPad} text-slate-600`}>{pt.endereco}</td>
                    <td className={`${rowPad} text-slate-600`}>{pt.bairro}</td>
                    <td className={`${rowPad} text-right font-mono text-slate-500`}>{pt.tipo_matriz_padrao || 'Água Tratada'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 4. CCPU NA ESTÉTICA CAPA TESTE (OCORRÊNCIAS, ANIMAIS RECOLHIDOS & ALMOXARIFADO)
// ============================================================================
export { SinncCcpuWorkspace as SinncCcpuAestheticView, type SinncCcpuSubTab } from './SinncCcpuWorkspace';

// ============================================================================
// 5. CONFIGURAÇÕES, CADASTRO DE USUÁRIOS, PERMISSÕES E SQL SUPABASE
// ============================================================================
interface SinncConfiguracoesUsuariosViewProps {
  currentUser: UserProfile | null;
  users: UserProfile[];
  escala?: EscalaItem[];
  onSaveUser?: (user: UserProfile) => Promise<boolean> | void;
  onDeleteUser?: (userId: string) => void;
  onSaveEscalaItem?: (item: EscalaItem) => Promise<EscalaItem | void> | void;
  onDeleteEscalaItem?: (itemId: string) => Promise<void> | void;
  initialSubTab?: 'usuarios' | 'agenda_coletiva' | 'externos' | 'sistema';
  onOpenDossiePorDoc: (doc: string, razaoFallback?: string) => void;
  onNavigateClassic: (view: string) => void;
  compactDensity: boolean;
  setCompactDensity: (v: boolean) => void;
}

const ROLES_OPCOES: UserRole[] = [
  'FISCAL DE VIGILÂNCIA SANITÁRIA',
  'FISCAL DE SAÚDE PÚBLICA',
  'DIRETOR-GERAL',
  'DIRETOR DE ALIMENTOS',
  'DIRETOR DE SAÚDE',
  'DIRETOR DE HABITE-SE E ENGENHARIA',
  'DIRETOR DE SANEAMENTO E AMBIENTAL',
  'ASSISTENTE ADMINISTRATIVO',
  'FARMACÊUTICO/BIOQUÍMICO',
  'MÉDICO VETERINÁRIO',
  'NUTRICIONISTA',
  'AGENTE DE ENDEMIAS',
  'MASTER ADM',
];

const NIVEIS_OPCOES: UserNivelAcesso[] = [
  'MASTER (TUDO)',
  'DIRETOR GERAL (TODOS OS SETORES)',
  'DIRETOR (ALIMENTOS)',
  'DIRETOR (SAÚDE)',
  'DIRETOR (HABITE-SE)',
  'DIRETOR (SANEAMENTO & AMBIENTAL)',
  'VISA (FISCAL)',
  'VISA (ALIMENTOS)',
  'VISA (SAÚDE)',
  'VISA (LABORATÓRIO)',
  'VISA (FEIRAS)',
];

const SETORES_OPCOES: UserSetor[] = [
  'VIGILÂNCIA SANITÁRIA',
  'VIGILÂNCIA AMBIENTAL',
  'VIGILÂNCIA SANITÁRIA E AMBIENTAL',
];

export const SinncConfiguracoesUsuariosView: React.FC<SinncConfiguracoesUsuariosViewProps> = ({
  currentUser,
  users,
  escala = [],
  onSaveUser,
  onDeleteUser,
  onSaveEscalaItem,
  onDeleteEscalaItem,
  initialSubTab,
  onOpenDossiePorDoc,
  onNavigateClassic,
  compactDensity,
  setCompactDensity,
}) => {
  const canManageCollective = canUserManageCollectiveAgenda(currentUser);
  const [subTab, setSubTab] = useState<'usuarios' | 'agenda_coletiva' | 'externos' | 'sistema'>(
    initialSubTab || 'usuarios'
  );
  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);
  const [userSearch, setUserSearch] = useState('');
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [savingUser, setSavingUser] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  // Campos do formulário de Operador/Servidor
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [dataNasc, setDataNasc] = useState('1990-01-01');
  const [cargo, setCargo] = useState<UserRole>('FISCAL DE VIGILÂNCIA SANITÁRIA');
  const [setor, setSetor] = useState<UserSetor>('VIGILÂNCIA SANITÁRIA');
  const [setorAlmoxarifado, setSetorAlmoxarifado] = useState<AlmoxarifadoSetor>('CCPU');
  const [setorAlmoxCustom, setSetorAlmoxCustom] = useState('');
  const [setoresAlmoxOpcoes, setSetoresAlmoxOpcoes] = useState<string[]>(() =>
    getAlmoxarifadoSetoresDisponiveis()
  );
  const [nivelAcesso, setNivelAcesso] = useState<UserNivelAcesso>('VISA (FISCAL)');
  const [conselho, setConselho] = useState('');
  const [matricula, setMatricula] = useState('');
  const [telefone, setTelefone] = useState('');
  const [cpf, setCpf] = useState('');
  const [paginasPermitidas, setPaginasPermitidas] = useState<string[]>(PRESET_PAGINAS.FISCAL);

  const inferDefaultSetorAlmox = (nivel: string, cargoStr: string): string => {
    const n = (nivel || '').toUpperCase();
    const c = (cargoStr || '').toUpperCase();
    if (n.includes('MASTER') || n.includes('GERAL') || c.includes('MASTER') || c.includes('ADMINISTRATIV')) {
      return 'TODOS OS SETORES';
    }
    if (c.includes('CCPU') || c.includes('ENDEM')) return 'CCPU';
    if (n.includes('ALIMENT') || c.includes('ALIMENT')) return 'ALIMENTOS';
    if (n.includes('SAÚDE') || n.includes('SAUDE') || c.includes('SAÚDE') || c.includes('SAUDE')) return 'SAÚDE';
    if (n.includes('HABITE') || c.includes('HABITE')) return 'HABITE-SE';
    if (n.includes('SANEAMENTO') || n.includes('AMBIENT') || c.includes('AMBIENT')) return 'SANEAMENTO & AMBIENTAL';
    if (n.includes('LABORAT') || c.includes('FARMAC') || c.includes('BIOQU')) return 'LABORATÓRIO';
    if (n.includes('FEIRA') || c.includes('FEIRA')) return 'FEIRAS';
    return 'CCPU';
  };

  // Bases externas (Contabilidades / Contribuintes / Cidadãos)
  const [contabilidades, setContabilidades] = useState<ContabilidadeProfile[]>(() =>
    safeReadLocalArray<ContabilidadeProfile>(LS_CONTABILIDADES)
  );
  const [contribuintes, setContribuintes] = useState<ContribuinteProfile[]>(() =>
    safeReadLocalArray<ContribuinteProfile>(LS_CONTRIBUINTES)
  );
  const [cidadaos, setCidadaos] = useState<CidadaoProfile[]>(() =>
    safeReadLocalArray<CidadaoProfile>(LS_CIDADAO)
  );

  useEffect(() => {
    if (subTab === 'externos') {
      void fetchContabilidadesFromSupabase().then((r) => r && setContabilidades(r));
      void fetchContribuintesFromSupabase().then((r) => r && setContribuintes(r));
      void fetchCidadaosFromSupabase().then((r) => r && setCidadaos(r));
    }
  }, [subTab]);

  const rowPad = compactDensity ? 'py-2 px-3' : 'py-2.5 px-3.5';

  const openCreateForm = () => {
    setEditingUser(null);
    setNome('');
    setEmail('');
    setSenha('123456');
    setDataNasc('1990-01-01');
    setCargo('FISCAL DE VIGILÂNCIA SANITÁRIA');
    setSetor('VIGILÂNCIA SANITÁRIA');
    setSetorAlmoxarifado('CCPU');
    setSetorAlmoxCustom('');
    setSetoresAlmoxOpcoes(getAlmoxarifadoSetoresDisponiveis());
    setNivelAcesso('VISA (FISCAL)');
    setConselho('');
    setMatricula('');
    setTelefone('');
    setCpf('');
    setPaginasPermitidas([...PRESET_PAGINAS.FISCAL]);
    setShowForm(true);
  };

  const openEditForm = (u: UserProfile) => {
    setEditingUser(u);
    setNome(u.nome_completo || '');
    setEmail(u.email || '');
    setSenha(u.senha || '123456');
    setDataNasc(u.data_nascimento || '1990-01-01');
    setCargo(u.cargo || 'FISCAL DE VIGILÂNCIA SANITÁRIA');
    setSetor(u.setor || 'VIGILÂNCIA SANITÁRIA');
    const scopeResolved = getUserAlmoxarifadoScope(u);
    const resolvedSetor = u.setor_almoxarifado
      ? u.setor_almoxarifado.toUpperCase()
      : scopeResolved.hasFullControl
      ? 'TODOS OS SETORES'
      : scopeResolved.allowedSetor || 'CCPU';
    const baseOpcoes = getAlmoxarifadoSetoresDisponiveis();
    if (
      resolvedSetor &&
      resolvedSetor !== 'TODOS OS SETORES' &&
      !baseOpcoes.includes(resolvedSetor)
    ) {
      baseOpcoes.push(resolvedSetor);
    }
    setSetoresAlmoxOpcoes(baseOpcoes);
    setSetorAlmoxarifado(resolvedSetor);
    setSetorAlmoxCustom('');
    setNivelAcesso(u.nivel_acesso || 'VISA (FISCAL)');
    setConselho(u.conselho_regional || '');
    setMatricula(u.matricula || '');
    setTelefone(u.telefone || '');
    setCpf(u.cpf || '');
    setPaginasPermitidas(
      Array.isArray(u.paginas_permitidas) && u.paginas_permitidas.length > 0
        ? [...u.paginas_permitidas]
        : [...PRESET_PAGINAS.FISCAL]
    );
    setShowForm(true);
  };

  const toggleModulo = (id: string) => {
    setPaginasPermitidas((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSalvarUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !email.trim()) {
      setFeedback('Informe nome completo e e-mail do usuário.');
      return;
    }
    setSavingUser(true);
    try {
      let setorFinal = setorAlmoxarifado;
      if (setorFinal === '__NOVO__') {
        const norm = normalizeSetorAlmoxarifado(setorAlmoxCustom);
        setorFinal = norm;
        await adicionarSetorAlmoxarifado(norm);
        setSetoresAlmoxOpcoes(getAlmoxarifadoSetoresDisponiveis());
      } else if (
        setorFinal &&
        setorFinal !== 'TODOS OS SETORES' &&
        !ALMOXARIFADO_SETORES_PADRAO.includes(setorFinal)
      ) {
        await adicionarSetorAlmoxarifado(setorFinal);
      }

      const payload: UserProfile = {
        ...(editingUser || {}),
        id: editingUser?.id || `usr-${Date.now()}`,
        nome_completo: nome.trim(),
        email: email.trim().toLowerCase(),
        senha: senha || editingUser?.senha || '123456',
        data_nascimento: dataNasc || '1990-01-01',
        cargo,
        setor,
        setor_almoxarifado: setorFinal || 'CCPU',
        nivel_acesso: nivelAcesso,
        conselho_regional: conselho.trim(),
        matricula: matricula.trim(),
        telefone: telefone.trim(),
        cpf: cpf.trim(),
        tipo_usuario: editingUser?.tipo_usuario || 'SERVIDOR',
        paginas_permitidas: paginasPermitidas,
      };
      if (onSaveUser) {
        await onSaveUser(payload);
      }
      setShowForm(false);
      setEditingUser(null);
      setFeedback(
        editingUser
          ? `Usuário ${payload.nome_completo} atualizado (Divisão: ${payload.setor}, Setor: ${payload.setor_almoxarifado}) com ${paginasPermitidas.length} módulo(s) liberado(s).`
          : `Usuário ${payload.nome_completo} cadastrado (Divisão: ${payload.setor}, Setor: ${payload.setor_almoxarifado}) e sincronizado.`
      );
    } finally {
      setSavingUser(false);
    }
  };

  const handleDownloadProjectZip = async (parte?: number) => {
    setDownloadingZip(true);
    try {
      const endpoint = parte
        ? `/api/project/export-zip?parte=${parte}`
        : '/api/project/export-zip';
      const response = await fetch(endpoint);
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/zip')) {
        setFeedback(
          'Download direto disponível apenas pelo ambiente de preview do AI Studio.'
        );
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = parte
        ? `portal-visa-bc-parte${parte}-${stamp}.zip`
        : `portal-visa-bc-${stamp}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback(
        parte
          ? `Pacote ZIP (Parte ${parte}) baixado com sucesso (<= 80 arquivos, pronto para o GitHub).`
          : 'Pacote ZIP completo do projeto baixado com sucesso.'
      );
    } catch {
      setFeedback('Erro ao baixar o arquivo ZIP do projeto.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.nome_completo || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.cargo || '').toLowerCase().includes(q) ||
        (u.matricula || '').toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  return (
    <div className="space-y-5 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
        <div>
          <h1 className="text-[17px] font-semibold text-slate-800 tracking-tight">
            Configurações, Cadastro de Usuários &amp; Acessos
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Gestão de servidores, permissões por módulo, cadastros externos e preferências do sistema
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {subTab === 'usuarios' && !showForm && (
            <button
              type="button"
              onClick={openCreateForm}
              className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Novo Usuário / Servidor</span>
            </button>
          )}
          {canManageCollective && (
            <>
              <button
                type="button"
                onClick={() => handleDownloadProjectZip(1)}
                disabled={downloadingZip}
                className="px-3 py-1.5 rounded-md border border-[#3b6d96]/40 bg-[#f4f8fc] hover:bg-[#e8f1fa] text-[#285277] text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Baixar Parte 1 (máx. 80 arquivos para envio no GitHub Web)"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingZip ? 'Gerando...' : 'ZIP Parte 1 (GitHub)'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadProjectZip(2)}
                disabled={downloadingZip}
                className="px-3 py-1.5 rounded-md border border-[#3b6d96]/40 bg-[#f4f8fc] hover:bg-[#e8f1fa] text-[#285277] text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Baixar Parte 2 (restante dos arquivos para envio no GitHub Web)"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingZip ? 'Gerando...' : 'ZIP Parte 2 (GitHub)'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onNavigateClassic('master')}
            className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>Painel Master clássico</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-3.5 py-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md w-fit overflow-x-auto">
        {[
          { id: 'usuarios', label: `Usuários & Permissões (${users.length})` },
          {
            id: 'agenda_coletiva',
            label: canManageCollective ? 'Agenda Coletiva' : 'Agenda Coletiva (Admin/Diretor)',
          },
          { id: 'externos', label: `Munícipes & Contadores (${contabilidades.length + contribuintes.length + cidadaos.length})` },
          { id: 'sistema', label: 'Preferências do Sistema' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as any)}
            className={`px-3 py-1 text-[11.5px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              subTab === t.id ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ABA AGENDA COLETIVA (EXCLUSIVA ADMIN / DIRETOR) */}
      {subTab === 'agenda_coletiva' && (
        <SinncAgendaColetivaConfigPanel
          currentUser={currentUser}
          users={users}
          escala={escala}
          onSaveEscalaItem={onSaveEscalaItem}
          onDeleteEscalaItem={onDeleteEscalaItem}
          compactDensity={compactDensity}
        />
      )}

      {/* ABA 1: USUÁRIOS E PERMISSÕES */}
      {subTab === 'usuarios' && (
        <div className="space-y-4">
          {showForm && (
            <form onSubmit={handleSalvarUsuario} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-800">
                  {editingUser ? `Editar Usuário: ${editingUser.nome_completo}` : 'Cadastrar Novo Usuário / Servidor'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingUser(null);
                  }}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Nome Completo *</label>
                  <input type="text" required value={nome} onChange={(e) => setNome(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">E-mail Institucional *</label>
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Senha</label>
                  <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Cargo / Função</label>
                  <select value={cargo} onChange={(e) => setCargo(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
                    {ROLES_OPCOES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Divisão</label>
                  <select value={setor} onChange={(e) => setSetor(e.target.value as UserSetor)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
                    {SETORES_OPCOES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Setor (Almoxarifado / Lotação)</label>
                  <select
                    value={setorAlmoxarifado}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSetorAlmoxarifado(val);
                      if (val && !paginasPermitidas.includes('ccpu_estoque')) {
                        setPaginasPermitidas((prev) => [...prev, 'ccpu_estoque']);
                      }
                    }}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="TODOS OS SETORES">TODOS OS SETORES (Controle Completo)</option>
                    {setoresAlmoxOpcoes.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                    <option value="__NOVO__">+ Cadastrar novo setor...</option>
                  </select>
                  {setorAlmoxarifado === '__NOVO__' && (
                    <input
                      type="text"
                      required
                      value={setorAlmoxCustom}
                      onChange={(e) => setSetorAlmoxCustom(e.target.value)}
                      placeholder="Nome do novo setor (ex: FARMÁCIA, ODONTO...)"
                      className="mt-1.5 w-full rounded border border-[#3b6d96] px-2.5 py-1.5 text-xs uppercase"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Nível de Acesso</label>
                  <select
                    value={nivelAcesso}
                    onChange={(e) => {
                      const nextNivel = e.target.value;
                      setNivelAcesso(nextNivel);
                      if (!editingUser) {
                        setSetorAlmoxarifado(inferDefaultSetorAlmox(nextNivel, cargo));
                      }
                    }}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    {NIVEIS_OPCOES.map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Matrícula</label>
                  <input type="text" value={matricula} onChange={(e) => setMatricula(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Conselho Regional (CRF, CRM, CRMV...)</label>
                  <input type="text" value={conselho} onChange={(e) => setConselho(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">CPF</label>
                  <input type="text" value={cpf} onChange={(e) => setCpf(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Data de Nascimento (Agenda Coletiva)</label>
                  <input type="date" value={dataNasc} onChange={(e) => setDataNasc(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums" />
                </div>
              </div>

              {/* Perfis rápidos + Permissões de módulos */}
              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700">
                    Módulos e Permissões de Acesso ({paginasPermitidas.length} selecionados)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: 'Fiscal', list: PRESET_PAGINAS.FISCAL },
                      { label: 'Diretor Geral', list: PRESET_PAGINAS.DIRETOR_GERAL },
                      { label: 'Administrativo', list: PRESET_PAGINAS.ADMINISTRATIVO },
                      { label: 'Laboratório', list: PRESET_PAGINAS.LABORATORIO },
                      { label: 'Feiras', list: PRESET_PAGINAS.FEIRAS },
                      { label: 'Todos', list: PRESET_PAGINAS.TODAS },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setPaginasPermitidas([...preset.list])}
                        className="px-2 py-0.5 rounded border border-slate-300 bg-[#f8fafc] hover:bg-slate-100 text-[10.5px] font-medium text-slate-700 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto p-2 bg-[#f8fafc] border border-slate-200 rounded-md">
                  {MODULOS_SISTEMA.map((mod) => {
                    const checked = paginasPermitidas.includes(mod.id);
                    return (
                      <label
                        key={mod.id}
                        className={`flex items-start gap-2 p-2 rounded border text-left cursor-pointer transition-colors ${
                          checked ? 'bg-white border-[#3b6d96]/50' : 'bg-transparent border-transparent hover:bg-white/60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModulo(mod.id)}
                          className="mt-0.5 rounded border-slate-300 text-[#3b6d96]"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 truncate">{mod.nome}</div>
                          <div className="text-[10.5px] text-slate-500 truncate">{mod.categoria}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingUser(null);
                  }}
                  className="px-3.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-4 py-1.5 rounded bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium cursor-pointer"
                >
                  {savingUser ? 'Salvando...' : editingUser ? 'Salvar Alterações' : 'Cadastrar Usuário'}
                </button>
              </div>
            </form>
          )}

          <div className="relative max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Buscar usuário por nome, e-mail, cargo ou matrícula..."
              className="!pl-8 !py-1.5 !px-3 !text-xs !font-normal !rounded-md !border-slate-300 !bg-white"
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f4f6f9] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Nome / E-mail</th>
                    <th className="py-2.5 px-3.5">Cargo / Nível</th>
                    <th className="py-2.5 px-3.5">Matrícula</th>
                    <th className="py-2.5 px-3.5">Divisão / Setor (Almox.)</th>
                    <th className="py-2.5 px-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-xs">
                  {filteredUsers.map((u) => {
                    const scope = getUserAlmoxarifadoScope(u);
                    const setorLabel = u.setor_almoxarifado
                      ? u.setor_almoxarifado
                      : scope.hasFullControl
                      ? 'TODOS OS SETORES'
                      : scope.allowedSetor || 'CCPU';
                    return (
                    <tr key={u.id} className="hover:bg-[#f8fafc] transition-colors">
                      <td className={rowPad}>
                        <div className="font-medium text-slate-800">{u.nome_completo}</div>
                        <div className="text-[11px] font-mono text-slate-500">{u.email}</div>
                      </td>
                      <td className={rowPad}>
                        <div className="text-slate-700">{u.cargo}</div>
                        <div className="text-[11px] text-slate-500">{u.nivel_acesso || 'Padrão'}</div>
                      </td>
                      <td className={`${rowPad} font-mono text-slate-600 tabular-nums`}>
                        <div>{u.matricula || '—'}</div>
                        {u.data_nascimento && (
                          <div className="text-[10.5px] text-slate-400">
                            Nasc.: {u.data_nascimento.split('-').reverse().slice(0, 2).join('/')}
                          </div>
                        )}
                      </td>
                      <td className={`${rowPad} text-slate-600`}>
                        <div>{u.setor || 'VIGILÂNCIA SANITÁRIA'}</div>
                        <div className="mt-0.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-medium">
                            Setor: {setorLabel}
                          </span>
                        </div>
                      </td>
                      <td className={`${rowPad} text-right whitespace-nowrap space-x-2`}>
                        <button
                          type="button"
                          onClick={() => openEditForm(u)}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer"
                        >
                          Editar
                        </button>
                        {onDeleteUser && u.id !== currentUser?.id && (
                          confirmDeleteId === u.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteUser(u.id);
                                setConfirmDeleteId(null);
                                setFeedback(`Usuário ${u.nome_completo} removido.`);
                              }}
                              className="px-2.5 py-1 rounded bg-[#a13c46] text-white text-[11px] font-medium cursor-pointer"
                            >
                              Confirmar exclusão
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(u.id)}
                              className="px-2.5 py-1 rounded border border-slate-200 text-[#a13c46] hover:bg-rose-50 text-[11px] font-medium cursor-pointer"
                            >
                              Excluir
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: MUNÍCIPES, CONTRIBUINTES & CONTADORES CADASTRADOS */}
      {subTab === 'externos' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 text-xs font-semibold text-slate-700">
              Escritórios Contábeis ({contabilidades.length})
            </div>
            <div className="divide-y divide-slate-200/80 max-h-96 overflow-y-auto text-xs">
              {contabilidades.length === 0 ? (
                <p className="p-5 text-center text-slate-400">Nenhum escritório registrado.</p>
              ) : (
                contabilidades.map((c) => (
                  <div key={c.id} className="p-3 space-y-0.5">
                    <div className="font-medium text-slate-800">{c.razao_social}</div>
                    <div className="text-[11px] font-mono text-slate-500">CNPJ {c.cnpj} · CRC {c.crc || '—'}</div>
                    <div className="text-[11px] text-slate-500">{c.responsavel} · {(c.cnpjs_vinculados || []).length} empresa(s)</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 text-xs font-semibold text-slate-700">
              Contribuintes / Empresas ({contribuintes.length})
            </div>
            <div className="divide-y divide-slate-200/80 max-h-96 overflow-y-auto text-xs">
              {contribuintes.length === 0 ? (
                <p className="p-5 text-center text-slate-400">Nenhum contribuinte registrado.</p>
              ) : (
                contribuintes.map((ct) => (
                  <div
                    key={ct.id}
                    onClick={() => ct.cnpj_cpf && onOpenDossiePorDoc(ct.cnpj_cpf, ct.razao_social)}
                    className="p-3 hover:bg-[#f8fafc] cursor-pointer space-y-0.5"
                  >
                    <div className="font-medium text-slate-800">{ct.razao_social}</div>
                    <div className="text-[11px] font-mono text-slate-500">{ct.cnpj_cpf} · {ct.categoria}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f4f6f9] border-b border-slate-200 text-xs font-semibold text-slate-700">
              Munícipes / Cidadãos ({cidadaos.length})
            </div>
            <div className="divide-y divide-slate-200/80 max-h-96 overflow-y-auto text-xs">
              {cidadaos.length === 0 ? (
                <p className="p-5 text-center text-slate-400">Nenhum munícipe registrado.</p>
              ) : (
                cidadaos.map((cid) => (
                  <div
                    key={cid.id}
                    onClick={() => cid.cpf && onOpenDossiePorDoc(cid.cpf, cid.nome_completo)}
                    className="p-3 hover:bg-[#f8fafc] cursor-pointer space-y-0.5"
                  >
                    <div className="font-medium text-slate-800">{cid.nome_completo}</div>
                    <div className="text-[11px] font-mono text-slate-500">{cid.cpf} · {cid.email}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ABA 3: PREFERÊNCIAS DO SISTEMA */}
      {subTab === 'sistema' && (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs max-w-4xl">
          <div className="p-4 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-slate-800">Densidade das tabelas</div>
              <div className="text-[11px] text-slate-500">Ajuste o espaçamento vertical das listas operacionais</div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#f4f6f9] border border-slate-200 rounded-md">
              <button
                type="button"
                onClick={() => setCompactDensity(false)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                  !compactDensity ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600'
                }`}
              >
                Confortável
              </button>
              <button
                type="button"
                onClick={() => setCompactDensity(true)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                  compactDensity ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600'
                }`}
              >
                Compacto
              </button>
            </div>
          </div>

          {canManageCollective && (
            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="font-medium text-slate-800">Exportar código-fonte para GitHub (.zip dividido)</div>
                <div className="text-[11px] text-slate-500">
                  O GitHub Web aceita até 100 arquivos por envio. Envie primeiro a Parte 1 e depois a Parte 2 (ou use o ZIP Completo via Git CLI).
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadProjectZip(1)}
                  disabled={downloadingZip}
                  className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Parte 1</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadProjectZip(2)}
                  disabled={downloadingZip}
                  className="px-3 py-1.5 rounded-md bg-[#3b6d96] hover:bg-[#315b7e] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Parte 2</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadProjectZip()}
                  disabled={downloadingZip}
                  className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Completo</span>
                </button>
              </div>
            </div>
          )}

          <div className="p-4 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-slate-800">Usuário autenticado</div>
              <div className="text-[11px] text-slate-500">
                {currentUser?.nome_completo || 'Visitante'} · {currentUser?.cargo || 'Perfil padrão'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateClassic('home')}
              className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
            >
              Retornar ao Portal Clássico
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
