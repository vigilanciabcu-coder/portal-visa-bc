import React, { useState, useEffect, useMemo } from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { FiscalizacaoView } from './components/FiscalizacaoView';
import { FeirasView } from './components/FeirasView';
import { AgendaView } from './components/AgendaView';
import { MasterView } from './components/MasterView';
import { ProcessosView } from './components/ProcessosView';
import { ProcessosLabView } from './components/ProcessosLabView';
import { LoginModal, TrocaSenhaModal } from './components/Modals';
import { CadastroContabilidadeModal } from './components/CadastroContabilidadeModal';
import { CadastroContribuinteModal } from './components/CadastroContribuinteModal';
import { AniversarioModal } from './components/AniversarioModal';
import { ValidacaoAutenticidadeModal } from './components/ValidacaoAutenticidadeModal';
import { GeoVisaMapView } from './components/GeoVisaMapView';
import { PWAInstallModal } from './components/PWAInstallModal';
import { BackupExportModal } from './components/BackupExportModal';
import { PastaDossieView } from './components/PastaDossieView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AlertasPreventivosBanner } from './components/AlertasPreventivosBanner';
import { RegistroDenunciaModal } from './components/RegistroDenunciaModal';
import { IdeiasInovacoesVisaModal } from './components/IdeiasInovacoesVisaModal';
import { SolicitacaoMunicipeModal } from './components/SolicitacaoMunicipeModal';
import { PainelAcompanhamentoMunicipe } from './components/PainelAcompanhamentoMunicipe';
import { RepositorioJuridicoView } from './components/RepositorioJuridicoView';
import { normalizarProtocolo } from './lib/protocoloService';

import {
  PortalButton,
  UserProfile,
  EscalaItem,
  FeiranteItem,
  RecadoMural,
  ChatMessage,
  FiscalizacaoItem,
  ProcessoItem,
  AmostraLaboratorioItem,
  PontoColetaLaboratorio,
  ServidorColetaLaboratorio,
  LaboratorialistaResponsavel,
  isUserMaster,
  isUserDiretor,
  userHasAccessToPage
} from './types';

import {
  INITIAL_USERS,
  INITIAL_ESCALA,
  INITIAL_FEIRAS,
  INITIAL_MURAL,
  INITIAL_CHAT,
  INITIAL_FISCALIZACOES,
  INITIAL_PROCESSOS,
  INITIAL_LABORATORIO,
  INITIAL_PONTOS_COLETA,
  INITIAL_COLETORES_LABORATORIO,
  INITIAL_LABORATORIALISTAS
} from './data/mockData';

import {
  fetchOperadoresFromSupabase,
  saveOperadorToSupabase,
  deleteOperadorFromSupabase,
  seedInitialOperadoresIfEmpty,
  fetchFiscalizacoesFromSupabase,
  saveFiscalizacaoToSupabase,
  fetchEscalasFromSupabase,
  saveEscalaToSupabase,
  deleteEscalaFromSupabase,
  fetchChatFromSupabase,
  sendChatMessageToSupabase,
  deleteChatMessageFromSupabase,
  subscribeToChatRealtime,
  fetchMuralFromSupabase,
  saveRecadoToSupabase,
  deleteRecadoFromSupabase,
  fetchProcessosFromSupabase,
  saveProcessoToSupabase,
  deleteProcessoFromSupabase,
  fetchLaboratorioFromSupabase,
  saveLaboratorioToSupabase,
  deleteLaboratorioFromSupabase,
  seedInitialLaboratorioIfEmpty,
  syncAllLaboratorioToSupabase,
  fetchPontosColetaFromSupabase,
  savePontoColetaToSupabase,
  seedInitialPontosColetaIfEmpty,
  deletePontoColetaFromSupabase
} from './lib/supabaseService';
import {
  CAPA_AGENDA_EVENT,
  getAgendaHojeSummary,
  loadCapaAgendaItens,
  subscribeCapaAgendaRealtime,
  syncCapaAgendaFromSupabase,
} from './lib/capaAgendaService';

import {
  fetchProcessosFromSheets,
  saveProcessoToSheets
} from './lib/googleSheetsService';

import { LaboratorioView } from './components/LaboratorioView';
import { CidadaoView } from './components/CidadaoView';
import { CnaeView } from './components/CnaeView';
import { TelefonesView } from './components/TelefonesView';
import { PastaVisaView } from './components/PastaVisaView';
import { AlvaraView } from './components/AlvaraView';
import { DemandasFiscaisView } from './components/DemandasFiscaisView';
import { CcpuView } from './components/ccpu/CcpuView';
import { SinncMinimalistPortalView } from './components/sinnc/SinncMinimalistPortalView';

const PORTAL_BUTTONS: PortalButton[] = [
  { id: 'portal_sinnc', nome: 'Capa Teste', url: '', img: 'sinnc-minimal', acao: 'view', view: 'portal_sinnc', badgetext: 'MINIMAL', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE', 'CIDADAO', 'CONTRIBUINTE'] },
  { id: 'pref', nome: 'Prefeitura', url: 'https://www.bc.sc.gov.br/', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/brasao__1_-removebg-preview%20(1).avif', acao: 'link', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE', 'CIDADAO', 'CONTRIBUINTE'] },
  { id: 'demandas_fiscal', nome: 'Minhas Demandas (Fiscal)', url: '', img: 'demandas-fiscal', acao: 'view', view: 'demandas_fiscal', badgetext: 'FISCAL', perfisPermitidos: ['SERVIDOR'] },
  { id: 'demandas_diretor', nome: 'Painel da Diretoria (Demandas)', url: '', img: 'demandas-diretor', acao: 'view', view: 'demandas_diretor', badgetext: 'DIRETORIA', perfisPermitidos: ['SERVIDOR'] },
  { id: 'ccpu_btn', nome: 'CCPU - Controle de Pragas', url: '', img: 'ccpu', acao: 'view', view: 'ccpu', badgetext: 'ZOONOSES', perfisPermitidos: ['SERVIDOR'] },
  { id: 'alvara_visa', nome: 'ALVARÁ', url: '', img: 'alvara', acao: 'view', view: 'alvara_visa', badgetext: 'OFICIAL', perfisPermitidos: ['SERVIDOR'] },
  { id: 'pasta_visa', nome: 'PASTA VISA', url: '', img: 'folder-archive', acao: 'view', view: 'pasta_visa', badgetext: 'ADM', perfisPermitidos: ['SERVIDOR'] },
  { id: '1doc', nome: '1Doc', url: 'https://bc.1doc.com.br/b.php?pg=o/login&n=3', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/1Doc.avif', acao: 'link', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE', 'CIDADAO', 'CONTRIBUINTE'] },
  { id: 'agen', nome: 'AGENDA', url: '', img: 'calendar', acao: 'view', view: 'agenda', perfisPermitidos: ['SERVIDOR'] },
  { id: 'ahgo', nome: 'Ahgora', url: 'https://app.ahgora.com.br/externo/index/prefeiturabc', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/sistemadepontobiometrico.avif', acao: 'link', perfisPermitidos: ['SERVIDOR'] },
  { id: 'mail', nome: 'BC Mail', url: 'https://mail.bc.sc.gov.br/', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/email.institucional.avif', acao: 'link', perfisPermitidos: ['SERVIDOR'] },
  { id: 'tproc_lab', nome: 'Carteira de Processos', url: '', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/processos.avif', acao: 'view', view: 'processos_lab', badgetext: 'CARTEIRA', somenteMaster: false, perfisPermitidos: ['CONTABILIDADE', 'CONTRIBUINTE'] },
  { id: 'cnae_btn', nome: 'CNAE', url: '', img: 'cnae-icon', acao: 'view', view: 'cnae', badgetext: 'VISA', perfisPermitidos: ['SERVIDOR'] },
  { id: 'cnpj', nome: 'CNPJ', url: 'https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/cnpj_edited.avif', acao: 'link', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE', 'CIDADAO', 'CONTRIBUINTE'] },
  { id: 'cidadao_view', nome: 'Consulta Pública (Munícipe)', url: '', img: 'alvara', acao: 'view', view: 'cidadao', badgetext: 'PÚBLICO', perfisPermitidos: ['CIDADAO', 'SERVIDOR', 'CONTRIBUINTE', 'CONTABILIDADE'] },
  { id: 'debi', nome: 'Débitos', url: 'https://cidadao.bc.sc.gov.br/cidadao/balneario_camboriu/portal/servicos/debitos?params=NA%3D%3D', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/consultadedebitos.avif', acao: 'link', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE', 'CIDADAO', 'CONTRIBUINTE'] },
  { id: 'domm', nome: 'DOM', url: 'https://diariomunicipal.sc.gov.br/?r=site/portal&codigoEntidade=31', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/diario-.avif', acao: 'link', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE'] },
  { id: 'alva', nome: 'Emissão de Alvará Sanitário', url: 'https://cidadao.bc.sc.gov.br/cidadao/balneario_camboriu/portal/servicos/alvaras?params=MTQ%3D', img: 'alvara', acao: 'link', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE', 'CIDADAO', 'CONTRIBUINTE'] },
  { id: 'epub', nome: 'e-Publica', url: 'https://epublica.bc.sc.gov.br/epublica/web/#/balneario_camboriu/login', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/e%20publica.avif', acao: 'link', perfisPermitidos: ['SERVIDOR'] },
  { id: 'feir', nome: 'FEIRAS', url: '', img: 'tent', acao: 'view', view: 'feiras', perfisPermitidos: ['SERVIDOR', 'CONTRIBUINTE'] },
  { id: 'fisc', nome: 'FISCALIZAÇÃO', url: '', img: 'shield', acao: 'view', view: 'fiscalizacao', perfisPermitidos: ['SERVIDOR'] },
  { id: 'geoo', nome: 'GEO+', url: 'https://geo.bc.sc.gov.br/login', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/geoprocessamento.avif', acao: 'link', perfisPermitidos: ['SERVIDOR'] },
  { id: 'tlab', nome: 'Laboratório', url: '', img: 'lab-icon', acao: 'view', view: 'laboratorio', perfisPermitidos: ['SERVIDOR'] },
  { id: 'leis', nome: 'Leis', url: 'https://leis.org/prefeitura/sc/balneario-camboriu', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/leismunicipais.avif', acao: 'link', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE', 'CIDADAO', 'CONTRIBUINTE'] },
  { id: 'repositorio_juridico', nome: 'Repositório Jurídico & Regularidade', url: '', img: 'scale', acao: 'view', view: 'repositorio_juridico', badgetext: 'JURÍDICO', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE', 'CIDADAO', 'CONTRIBUINTE'] },
  { id: 'mapa', nome: 'GEO VISA & Mapa', url: '', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/mapa.avif', acao: 'view', view: 'geo_visa', badgetext: 'ROTAS', perfisPermitidos: ['SERVIDOR'] },
  { id: 'regi', nome: 'Regin', url: 'http://200.19.203.151:8080/SiarcoWeb/loginAction.do', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/regin.avif', acao: 'link', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE'] },
  { id: 'rhwb', nome: 'RH Web', url: 'https://folhaweb.bc.sc.gov.br/e-servidor/web/#/login', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/rhweb.avif', acao: 'link', perfisPermitidos: ['SERVIDOR'] },
  { id: 'telefone_btn', nome: 'Telefones & Ramais', url: '', img: 'phone-icon', acao: 'view', view: 'telefone', badgetext: 'RAMAIS', perfisPermitidos: ['SERVIDOR', 'CONTABILIDADE', 'CIDADAO', 'CONTRIBUINTE'] },
  { id: 'setores', nome: 'SETORES', url: '', img: 'https://wcbzmpnvcjamlgljsksk.supabase.co/storage/v1/object/public/public-assets/processos.avif', acao: 'view', view: 'processos', badgetext: 'SHEETS', somenteMaster: true, perfisPermitidos: ['SERVIDOR'] }
];

export default function App() {
  // Navigation & View
  const [currentView, setCurrentView] = useState<'home' | 'demandas' | 'demandas_fiscal' | 'demandas_diretor' | 'feiras' | 'agenda' | 'master' | 'fiscalizacao' | 'processos' | 'processos_lab' | 'laboratorio' | 'cidadao' | 'cnae' | 'telefone' | 'pasta_visa' | 'alvara_visa' | 'geo_visa' | 'teste_pasta' | 'portal_contador' | 'repositorio_juridico' | 'ccpu' | 'portal_sinnc'>('home');
  const [processoParaVistoria, setProcessoParaVistoria] = useState<ProcessoItem | null>(null);

  const handleIniciarVistoriaParaProcesso = (processo: ProcessoItem) => {
    setProcessoParaVistoria(processo);
    setCurrentView('fiscalizacao');
  };

  // Helper resiliente para ler localStorage sem risco de quebrar o React ou causar tela branca
  function safeLoadJSON<T>(key: string, fallback: T): T {
    try {
      const saved = localStorage.getItem(key);
      if (!saved) return fallback;
      const parsed = JSON.parse(saved);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (err) {
      console.warn(`[SafeLocalStorage] Falha ao recuperar '${key}', utilizando dados padrão seguros:`, err);
      return fallback;
    }
  }

  // App State with Persistence
  const [users, setUsers] = useState<UserProfile[]>(() => safeLoadJSON('visa_users', INITIAL_USERS));
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => safeLoadJSON('visa_current_user', null));

  // Modals
  const [loginOpen, setLoginOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('visa_current_user');
      return !saved;
    } catch {
      return true;
    }
  });
  const [loginInitialTab, setLoginInitialTab] = useState<'servidor' | 'contabilidade' | 'contribuinte' | 'cidadao'>('servidor');
  const [loginInitialCidadaoMode, setLoginInitialCidadaoMode] = useState<'login' | 'cadastro'>('login');
  const [trocaSenhaOpen, setTrocaSenhaOpen] = useState(false);
  const [cadastroContabilidadeOpen, setCadastroContabilidadeOpen] = useState(false);
  const [cadastroContribuinteOpen, setCadastroContribuinteOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [modalDenunciaGeralOpen, setModalDenunciaGeralOpen] = useState(false);
  
  // 💡 Modais Especiais do Munícipe & Ideias Inovadoras
  const [modalIdeiasOpen, setModalIdeiasOpen] = useState(false);
  const [modalSolicitacaoMunicipeOpen, setModalSolicitacaoMunicipeOpen] = useState(false);
  const [modalAcompanhamentoMunicipeOpen, setModalAcompanhamentoMunicipeOpen] = useState(false);
  const [servicoIdParaModal, setServicoIdParaModal] = useState<string | undefined>(undefined);

  const handleOpenLoginModal = (tab: 'servidor' | 'contabilidade' | 'contribuinte' | 'cidadao' = 'servidor', cidadaoMode: 'login' | 'cadastro' = 'login') => {
    setLoginInitialTab(tab);
    setLoginInitialCidadaoMode(cidadaoMode);
    setLoginOpen(true);
  };

  const [escala, setEscala] = useState<EscalaItem[]>(() => safeLoadJSON('visa_escala', INITIAL_ESCALA));
  const [feiras, setFeiras] = useState<FeiranteItem[]>(() => safeLoadJSON('visa_feiras', INITIAL_FEIRAS));
  const [fiscalizacoes, setFiscalizacoes] = useState<FiscalizacaoItem[]>(() => safeLoadJSON('visa_fiscalizacoes', INITIAL_FISCALIZACOES));

  const [processos, setProcessos] = useState<ProcessoItem[]>(() => {
    try {
      const saved = localStorage.getItem('visa_processos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const map = new Map<string, ProcessoItem>();
          INITIAL_PROCESSOS.forEach(p => map.set(p.id, { ...p, num_processo: normalizarProtocolo(p.num_processo) }));
          parsed.forEach((p: ProcessoItem) => map.set(p.id, { ...p, num_processo: normalizarProtocolo(p.num_processo) }));
          return Array.from(map.values());
        }
      }
    } catch (e) {
      console.warn('Erro ao restaurar processos:', e);
    }
    return INITIAL_PROCESSOS.map(p => ({ ...p, num_processo: normalizarProtocolo(p.num_processo) }));
  });

  const [amostrasLaboratorio, setAmostrasLaboratorio] = useState<AmostraLaboratorioItem[]>(() => {
    try {
      const saved = localStorage.getItem('visa_laboratorio');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const map = new Map<string, AmostraLaboratorioItem>();
          INITIAL_LABORATORIO.forEach(a => map.set(a.id, a));
          parsed.forEach((a: AmostraLaboratorioItem) => map.set(a.id, a));
          return Array.from(map.values());
        }
      }
    } catch (e) {
      console.warn('Erro ao restaurar amostras de laboratório:', e);
    }
    return INITIAL_LABORATORIO;
  });

  const [pontosColeta, setPontosColeta] = useState<PontoColetaLaboratorio[]>(() => safeLoadJSON('visa_pontos_coleta', INITIAL_PONTOS_COLETA));
  const [coletoresLaboratorio, setColetoresLaboratorio] = useState<ServidorColetaLaboratorio[]>(() => safeLoadJSON('visa_coletores_lab', INITIAL_COLETORES_LABORATORIO));
  const [laboratorialistas, setLaboratorialistas] = useState<LaboratorialistaResponsavel[]>(() => safeLoadJSON('visa_laboratorialistas', INITIAL_LABORATORIALISTAS));

  const [mural, setMural] = useState<RecadoMural[]>(() => {
    try {
      const saved = localStorage.getItem('visa_mural');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return INITIAL_MURAL;
  });

  const [chat, setChat] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem('visa_chat');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return INITIAL_CHAT;
  });

  // Sync com Supabase no carregamento
  useEffect(() => {
    let active = true;
    async function loadSupabaseData() {
      try {
        await Promise.allSettled([
          (async () => {
            const remoteUsers = await fetchOperadoresFromSupabase();
            if (!active) return;
            if (remoteUsers && remoteUsers.length > 0) {
              setUsers(remoteUsers);
            } else {
              await seedInitialOperadoresIfEmpty(INITIAL_USERS);
            }
          })(),
          (async () => {
            const remoteFisc = await fetchFiscalizacoesFromSupabase();
            if (active && remoteFisc && remoteFisc.length > 0) {
              setFiscalizacoes(remoteFisc);
            }
          })(),
          (async () => {
            const remoteEscalas = await fetchEscalasFromSupabase();
            if (active && remoteEscalas && remoteEscalas.length > 0) {
              setEscala(remoteEscalas);
              localStorage.setItem('visa_escala', JSON.stringify(remoteEscalas));
            }
          })(),
          (async () => {
            await syncCapaAgendaFromSupabase();
            if (active) {
              setAgendaSyncVersion((v) => v + 1);
            }
          })(),
          (async () => {
            const remoteProcSupabase = await fetchProcessosFromSupabase();
            if (!active) return;
            if (remoteProcSupabase && remoteProcSupabase.length > 0) {
              const localProcs: ProcessoItem[] = (() => {
                try {
                  return JSON.parse(localStorage.getItem('visa_processos') || '[]');
                } catch {
                  return [];
                }
              })();
              const localMap = new Map(localProcs.map(lp => [lp.num_processo || lp.id, lp]));

              const mappedProcs = remoteProcSupabase.map((p: any) => {
                const localItem = localMap.get(p.num_processo || p.id);
                return {
                  id: p.id,
                  num_processo: p.num_processo,
                  data_protocolo: p.data_protocolo,
                  cnpj_cpf: p.cnpj_cpf,
                  razao_social: p.razao_social,
                  nome_fantasia: p.nome_fantasia,
                  assunto: p.assunto,
                  bairro: p.bairro,
                  endereco: p.endereco,
                  fiscal_responsavel: p.fiscal_responsavel,
                  status: p.status,
                  validade: p.validade,
                  observacoes: p.observacoes,
                  cnaes: p.cnaes || [],
                  setor: p.setor,
                  motivacao: p.motivacao,
                  data_entrada: p.data_entrada,
                  data_1doc: p.data_1doc,
                  venc_1doc: p.venc_1doc,
                  prot_1doc: p.prot_1doc,
                  pasta: p.pasta,
                  cep: p.cep,
                  numero_complemento: p.numero_complemento,
                  situacao_cadastral: p.situacao_cadastral,
                  motivo_situacao: p.motivo_situacao,
                  data_situacao: p.data_situacao,
                  venc_licenca: p.venc_licenca,
                  grau_risco: p.grau_risco,
                  data_entregue_fiscal: p.data_entregue_fiscal,
                  agendado_para: p.agendado_para,
                  conclusao: p.conclusao,
                  pas: p.pas,
                  pareceres: (Array.isArray(p.pareceres) && p.pareceres.length > 0)
                    ? p.pareceres
                    : (localItem?.pareceres || []),
                  tramitacoes: (Array.isArray(p.tramitacoes) && p.tramitacoes.length > 0)
                    ? p.tramitacoes
                    : (localItem?.tramitacoes || []),
                  servidores: (Array.isArray(p.servidores) && p.servidores.length > 0)
                    ? p.servidores
                    : (localItem?.servidores || [])
                };
              });
              setProcessos(mappedProcs);
              localStorage.setItem('visa_processos', JSON.stringify(mappedProcs));
            } else {
              const remoteProc = await fetchProcessosFromSheets();
              if (active && remoteProc && remoteProc.length > 0) {
                setProcessos(remoteProc);
                localStorage.setItem('visa_processos', JSON.stringify(remoteProc));
              }
            }
          })(),
          (async () => {
            const remoteChat = await fetchChatFromSupabase();
            if (active && remoteChat && remoteChat.length > 0) {
              setChat(remoteChat);
              localStorage.setItem('visa_chat', JSON.stringify(remoteChat));
            }
          })(),
          (async () => {
            const remoteMural = await fetchMuralFromSupabase();
            if (active && remoteMural && remoteMural.length > 0) {
              setMural(remoteMural);
              localStorage.setItem('visa_mural', JSON.stringify(remoteMural));
            }
          })(),
          (async () => {
            const remoteLab = await fetchLaboratorioFromSupabase();
            if (!active) return;
            if (remoteLab && remoteLab.length > 0) {
              setAmostrasLaboratorio(remoteLab);
              localStorage.setItem('visa_laboratorio', JSON.stringify(remoteLab));
            } else {
              await seedInitialLaboratorioIfEmpty(INITIAL_LABORATORIO);
            }
          })(),
          (async () => {
            const remotePontos = await fetchPontosColetaFromSupabase();
            if (!active) return;
            if (remotePontos && remotePontos.length > 0) {
              setPontosColeta(remotePontos);
              localStorage.setItem('visa_pontos_coleta', JSON.stringify(remotePontos));
            } else {
              await seedInitialPontosColetaIfEmpty(INITIAL_PONTOS_COLETA);
            }
          })(),
        ]);
      } catch (err) {
        console.warn('Erro durante sincronização inicial com Supabase:', err);
      }
    }
    void loadSupabaseData();
    return () => {
      active = false;
    };
  }, []);

  // Realtime & Polling Sync para o Chat Interno (portal_chat)
  useEffect(() => {
    const unsubscribe = subscribeToChatRealtime((newMsg) => {
      setChat((prev) => {
        if (prev.some((m) => m.id === newMsg.id)) return prev;
        const updated = [...prev, newMsg];
        localStorage.setItem('visa_chat', JSON.stringify(updated));
        return updated;
      });
    });

    const chatInterval = setInterval(async () => {
      const remote = await fetchChatFromSupabase();
      if (remote && remote.length > 0) {
        setChat(remote);
        localStorage.setItem('visa_chat', JSON.stringify(remote));
      }
    }, 6000);

    return () => {
      unsubscribe();
      clearInterval(chatInterval);
    };
  }, []);

  // LocalStorage Effects
  useEffect(() => {
    localStorage.setItem('visa_users', JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('visa_current_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('visa_current_user');
      setLoginOpen(true);
    }
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('visa_escala', JSON.stringify(escala));
  }, [escala]);

  useEffect(() => {
    localStorage.setItem('visa_feiras', JSON.stringify(feiras));
  }, [feiras]);

  useEffect(() => {
    localStorage.setItem('visa_fiscalizacoes', JSON.stringify(fiscalizacoes));
  }, [fiscalizacoes]);

  useEffect(() => {
    localStorage.setItem('visa_mural', JSON.stringify(mural));
  }, [mural]);

  useEffect(() => {
    localStorage.setItem('visa_chat', JSON.stringify(chat));
  }, [chat]);

  const [agendaSyncVersion, setAgendaSyncVersion] = useState(0);

  useEffect(() => {
    const bump = () => setAgendaSyncVersion((v) => v + 1);
    const unsub = subscribeCapaAgendaRealtime(bump);
    window.addEventListener(CAPA_AGENDA_EVENT, bump);
    window.addEventListener('storage', bump);
    return () => {
      unsub();
      window.removeEventListener(CAPA_AGENDA_EVENT, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  const agendaAlert = useMemo(() => {
    const summary = getAgendaHojeSummary({
      currentUser,
      users,
      processos,
      escala,
      agendaItens: loadCapaAgendaItens(),
    });
    if (summary.temCompromissoHoje) {
      return { status: 'today' as const, count: summary.totalHoje };
    }
    if (summary.temCompromissoAmanha) {
      return { status: 'tomorrow' as const, count: summary.totalAmanha };
    }
    return { status: 'none' as const, count: 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, users, processos, escala, agendaSyncVersion]);

  // Estrutura de dados unificada para backup e exportação CSV
  const systemBackupData = useMemo(() => {
    let pastasVisa = [];
    try {
      const raw = localStorage.getItem('pasta_visa_itens');
      if (raw) pastasVisa = JSON.parse(raw);
    } catch {}
    let alvaras = [];
    try {
      const raw = localStorage.getItem('visa_alvaras');
      if (raw) alvaras = JSON.parse(raw);
    } catch {}

    return {
      fiscalizacoes,
      processos,
      amostrasLaboratorio,
      pontosColeta,
      pastasVisa,
      alvaras,
      feiras,
      escala,
      users
    };
  }, [fiscalizacoes, processos, amostrasLaboratorio, pontosColeta, feiras, escala, users]);

  // Validação pública de autenticidade via QR Code (?validar_token=... ou ?token=...)
  const [validacaoToken, setValidacaoToken] = useState<{
    token: string;
    numProcesso?: string;
    razaoSocial?: string;
    tipoDoc?: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('validar_token') || params.get('token');
      if (token) {
        setValidacaoToken({
          token,
          numProcesso: params.get('proc') || undefined,
          razaoSocial: params.get('razao') || undefined,
          tipoDoc: params.get('doc') || undefined
        });
      }
    }
  }, []);

  // Modal de Instalação do Aplicativo (PWA)
  const [modalPwaOpen, setModalPwaOpen] = useState(false);

  // Atualização automática (F5) após 20 minutos de inatividade para recarregar dados e retornar à tela inicial
  useEffect(() => {
    const TWENTY_MINUTES_MS = 20 * 60 * 1000;
    let timer: NodeJS.Timeout;

    const scheduleReload = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        // Recarrega na tela inicial (F5)
        window.location.href = window.location.pathname;
      }, TWENTY_MINUTES_MS);
    };

    scheduleReload();

    // Reinicia o contador se houver atividade do usuário para evitar perda de dados em digitação
    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    const handleActivity = () => scheduleReload();

    activityEvents.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));

    return () => {
      clearTimeout(timer);
      activityEvents.forEach((evt) => window.removeEventListener(evt, handleActivity));
    };
  }, []);

  // Handlers
  const handleToggleDarkMode = () => {
    document.documentElement.classList.toggle('dark');
  };

  const handleOpenExternal = (url: string) => {
    window.open(url, '_blank');
  };

  const handleSendMessage = async (text: string) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const senderName = currentUser ? currentUser.nome_completo.split(' ')[0] : 'Operador';
    const role = currentUser ? currentUser.cargo : 'AGENTE';
    const perfilId = currentUser ? currentUser.id : undefined;

    const tempId = `chat-${Date.now()}`;
    const localMsg: ChatMessage = {
      id: tempId,
      sender: senderName,
      role,
      time: timeStr,
      text,
      perfil_id: perfilId
    };

    setChat((prev) => [...prev, localMsg]);

    // Salva na tabela portal_chat do Supabase
    const savedMsg = await sendChatMessageToSupabase(senderName, text, perfilId);
    if (savedMsg) {
      setChat((prev) => prev.map((m) => (m.id === tempId ? savedMsg : m)));
    }
  };

  const handleDeleteChatMessage = async (id: string) => {
    setChat((prev) => prev.filter((m) => m.id !== id));
    await deleteChatMessageFromSupabase(id);
  };

  const handleSaveFeirante = (item: FeiranteItem) => {
    setFeiras((prev) => {
      const idx = prev.findIndex((x) => x.id === item.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = item;
        return copy;
      }
      return [item, ...prev];
    });
  };

  const handleDeleteFeirante = (id: string) => {
    setFeiras((prev) => {
      const updated = prev.filter((x) => x.id !== id);
      localStorage.setItem('visa_feiras', JSON.stringify(updated));
      return updated;
    });
  };

  const handleSyncFeirantesFromSheets = (items: FeiranteItem[]) => {
    setFeiras(items);
    localStorage.setItem('visa_feiras', JSON.stringify(items));
  };

  const handleSaveEscalaItem = async (item: EscalaItem): Promise<EscalaItem | void> => {
    setEscala((prev) => {
      const idx = prev.findIndex((x) => x.id === item.id);
      let updated: EscalaItem[];
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = item;
      } else {
        updated = [item, ...prev];
      }
      localStorage.setItem('visa_escala', JSON.stringify(updated));
      return updated;
    });

    // Salva na tabela escala do Supabase
    const saved = await saveEscalaToSupabase(item);
    if (saved && saved.id !== item.id) {
      setEscala((prev) => {
        const updated = prev.map((x) => (x.id === item.id ? saved : x));
        localStorage.setItem('visa_escala', JSON.stringify(updated));
        return updated;
      });
    }
    return saved || item;
  };

  const handleDeleteEscalaItem = async (itemId: string) => {
    setEscala((prev) => {
      const updated = prev.filter((x) => x.id !== itemId);
      localStorage.setItem('visa_escala', JSON.stringify(updated));
      return updated;
    });

    // Remove da tabela escala do Supabase
    await deleteEscalaFromSupabase(itemId);
  };

  const handleSaveRecado = async (recado: RecadoMural) => {
    setMural((prev) => {
      const idx = prev.findIndex((x) => x.id === recado.id);
      let updated: RecadoMural[];
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = recado;
      } else {
        updated = [recado, ...prev];
      }
      localStorage.setItem('visa_mural', JSON.stringify(updated));
      return updated;
    });

    // Salva na tabela recados_mural do Supabase
    await saveRecadoToSupabase(recado);
    const remote = await fetchMuralFromSupabase();
    if (remote && remote.length > 0) {
      setMural(remote);
      localStorage.setItem('visa_mural', JSON.stringify(remote));
    }
  };

  const handleDeleteRecado = async (recadoId: string) => {
    setMural((prev) => {
      const updated = prev.filter((x) => x.id !== recadoId);
      localStorage.setItem('visa_mural', JSON.stringify(updated));
      return updated;
    });

    // Remove da tabela recados_mural do Supabase
    await deleteRecadoFromSupabase(recadoId);
    const remote = await fetchMuralFromSupabase();
    if (remote) {
      setMural(remote);
      localStorage.setItem('visa_mural', JSON.stringify(remote));
    }
  };

  const handleSaveFiscalizacao = async (item: FiscalizacaoItem) => {
    setFiscalizacoes((prev) => [item, ...prev]);
    await saveFiscalizacaoToSupabase(item);
  };

  const handleDeleteFiscalizacao = (id: string) => {
    setFiscalizacoes((prev) => {
      const updated = prev.filter((x) => x.id !== id);
      localStorage.setItem('visa_fiscalizacoes', JSON.stringify(updated));
      return updated;
    });
  };

  const handleSaveUser = async (user: UserProfile): Promise<boolean> => {
    // 1. Atualização imediata do estado local preservando permissões
    setUsers((prev) => {
      const idx = prev.findIndex((u) => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase());
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...user };
        localStorage.setItem('visa_users', JSON.stringify(copy));
        return copy;
      }
      const updated = [...prev, user];
      localStorage.setItem('visa_users', JSON.stringify(updated));
      return updated;
    });

    // Salva permissões e setor de almoxarifado no mapa local dedicado
    if (Array.isArray(user.paginas_permitidas)) {
      try {
        const permsMap = JSON.parse(localStorage.getItem('visa_operadores_permissoes') || '{}');
        if (user.id) permsMap[user.id] = user.paginas_permitidas;
        if (user.email) permsMap[user.email.toLowerCase()] = user.paginas_permitidas;
        localStorage.setItem('visa_operadores_permissoes', JSON.stringify(permsMap));
      } catch (e) {
        console.warn('Erro ao atualizar visa_operadores_permissoes:', e);
      }
    }
    if (user.setor_almoxarifado) {
      try {
        const setoresMap = JSON.parse(localStorage.getItem('visa_operadores_setor_almoxarifado') || '{}');
        if (user.id) setoresMap[user.id] = user.setor_almoxarifado;
        if (user.email) setoresMap[user.email.toLowerCase()] = user.setor_almoxarifado;
        localStorage.setItem('visa_operadores_setor_almoxarifado', JSON.stringify(setoresMap));
      } catch (e) {
        console.warn('Erro ao atualizar visa_operadores_setor_almoxarifado:', e);
      }
    }

    if (currentUser && (currentUser.id === user.id || currentUser.email.toLowerCase() === user.email.toLowerCase())) {
      setCurrentUser(user);
      localStorage.setItem('visa_current_user', JSON.stringify(user));
    }

    // 2. Salva ou atualiza no Supabase
    const savedRemote = await saveOperadorToSupabase(user);
    if (savedRemote) {
      const remote = await fetchOperadoresFromSupabase();
      if (remote && remote.length > 0) {
        // Assegura que o operador atualizado mantenha suas permissões e setor customizados
        const merged = remote.map((r) => {
          if (r.id === user.id || r.email.toLowerCase() === user.email.toLowerCase()) {
            return {
              ...r,
              paginas_permitidas: user.paginas_permitidas ?? r.paginas_permitidas,
              setor_almoxarifado: user.setor_almoxarifado ?? r.setor_almoxarifado
            };
          }
          return r;
        });

        setUsers(merged);
        localStorage.setItem('visa_users', JSON.stringify(merged));
        if (currentUser) {
          const updatedCurrent = merged.find((r) => r.id === currentUser.id || r.email.toLowerCase() === currentUser.email.toLowerCase());
          if (updatedCurrent) {
            setCurrentUser(updatedCurrent);
            localStorage.setItem('visa_current_user', JSON.stringify(updatedCurrent));
          }
        }
      }
    }
    return savedRemote;
  };

  const handleDeleteUser = (userId: string) => {
    const userObj = users.find((u) => u.id === userId);
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    // Exclui do Supabase em segundo plano
    deleteOperadorFromSupabase(userId, userObj?.email);
  };

  const handleSaveProcesso = async (item: ProcessoItem) => {
    const itemNormalizado: ProcessoItem = {
      ...item,
      num_processo: normalizarProtocolo(item.num_processo),
      prot_1doc: item.prot_1doc ? normalizarProtocolo(item.prot_1doc) : normalizarProtocolo(item.num_processo)
    };

    setProcessos((prev) => {
      const idx = prev.findIndex((p) => p.id === itemNormalizado.id);
      let updated: ProcessoItem[];
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = itemNormalizado;
      } else {
        updated = [itemNormalizado, ...prev];
      }
      localStorage.setItem('visa_processos', JSON.stringify(updated));
      return updated;
    });

    // Salva na tabela processos do Supabase
    await saveProcessoToSupabase(itemNormalizado);

    // Envia automaticamente para a Planilha do Google Sheets (Apps Script)
    await saveProcessoToSheets(itemNormalizado);
  };

  const handleDeleteProcesso = async (id: string) => {
    const itemObj = processos.find((p) => p.id === id);
    setProcessos((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      localStorage.setItem('visa_processos', JSON.stringify(updated));
      return updated;
    });

    // Exclui da tabela processos do Supabase
    await deleteProcessoFromSupabase(id, itemObj?.num_processo);
  };

  const handleSaveLaboratorio = async (item: AmostraLaboratorioItem) => {
    setAmostrasLaboratorio((prev) => {
      const idx = prev.findIndex((a) => a.id === item.id || a.codigo_amostra === item.codigo_amostra);
      let updated: AmostraLaboratorioItem[];
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = item;
      } else {
        updated = [item, ...prev];
      }
      localStorage.setItem('visa_laboratorio', JSON.stringify(updated));
      return updated;
    });

    // Salva no Supabase
    await saveLaboratorioToSupabase(item);
  };

  const handleDeleteLaboratorio = async (id: string) => {
    const itemObj = amostrasLaboratorio.find((a) => a.id === id);
    setAmostrasLaboratorio((prev) => {
      const updated = prev.filter((a) => a.id !== id);
      localStorage.setItem('visa_laboratorio', JSON.stringify(updated));
      return updated;
    });

    // Exclui no Supabase
    await deleteLaboratorioFromSupabase(id, itemObj?.codigo_amostra);
  };

  const handleSavePontoColeta = async (ponto: PontoColetaLaboratorio) => {
    setPontosColeta((prev) => {
      const idx = prev.findIndex((p) => p.id === ponto.id);
      let updated: PontoColetaLaboratorio[];
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = ponto;
      } else {
        updated = [ponto, ...prev];
      }
      localStorage.setItem('visa_pontos_coleta', JSON.stringify(updated));
      return updated;
    });

    // Salva no Supabase
    await savePontoColetaToSupabase(ponto);
  };

  const handleDeletePontoColeta = async (id: string) => {
    setPontosColeta((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      localStorage.setItem('visa_pontos_coleta', JSON.stringify(updated));
      return updated;
    });

    // Exclui no Supabase
    await deletePontoColetaFromSupabase(id);
  };

  const handleSaveColetor = (item: ServidorColetaLaboratorio) => {
    setColetoresLaboratorio((prev) => {
      const idx = prev.findIndex((c) => c.id === item.id);
      let updated: ServidorColetaLaboratorio[];
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = item;
      } else {
        updated = [...prev, item];
      }
      localStorage.setItem('visa_coletores_lab', JSON.stringify(updated));
      return updated;
    });
  };

  const handleDeleteColetor = (id: string) => {
    setColetoresLaboratorio((prev) => {
      const updated = prev.filter((c) => c.id !== id);
      localStorage.setItem('visa_coletores_lab', JSON.stringify(updated));
      return updated;
    });
  };

  const handleSaveLaboratorialista = (item: LaboratorialistaResponsavel) => {
    setLaboratorialistas((prev) => {
      let copy = [...prev];
      if (item.padrao) {
        // Se este foi marcado como padrão, desmarca os outros
        copy = copy.map((l) => ({ ...l, padrao: l.id === item.id }));
      }
      const idx = copy.findIndex((l) => l.id === item.id);
      let updated: LaboratorialistaResponsavel[];
      if (idx >= 0) {
        copy[idx] = item;
        updated = copy;
      } else {
        updated = [...copy, item];
      }
      localStorage.setItem('visa_laboratorialistas', JSON.stringify(updated));
      return updated;
    });
  };

  const handleDeleteLaboratorialista = (id: string) => {
    setLaboratorialistas((prev) => {
      const updated = prev.filter((l) => l.id !== id);
      localStorage.setItem('visa_laboratorialistas', JSON.stringify(updated));
      return updated;
    });
  };

  const handleResetSystemData = () => {
    setUsers(INITIAL_USERS);
    setEscala(INITIAL_ESCALA);
    setFeiras(INITIAL_FEIRAS);
    setFiscalizacoes(INITIAL_FISCALIZACOES);
    setProcessos(INITIAL_PROCESSOS);
    setAmostrasLaboratorio(INITIAL_LABORATORIO);
    setPontosColeta(INITIAL_PONTOS_COLETA);
    setColetoresLaboratorio(INITIAL_COLETORES_LABORATORIO);
    setLaboratorialistas(INITIAL_LABORATORIALISTAS);
    setMural(INITIAL_MURAL);
    setChat(INITIAL_CHAT);
    localStorage.clear();
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 flex flex-col h-screen h-[100dvh] w-full overflow-hidden text-slate-900 dark:text-slate-100 font-sans text-center">
      {currentView === 'portal_sinnc' ? (
        <SinncMinimalistPortalView
          currentUser={currentUser}
          processos={processos}
          fiscalizacoes={fiscalizacoes}
          amostrasLaboratorio={amostrasLaboratorio}
          pontosColeta={pontosColeta}
          feiras={feiras}
          escala={escala}
          users={users}
          onSaveProcesso={handleSaveProcesso}
          onSaveFiscalizacao={handleSaveFiscalizacao}
          onSaveEscalaItem={handleSaveEscalaItem}
          onDeleteEscalaItem={handleDeleteEscalaItem}
          onSaveFeirante={handleSaveFeirante}
          onSaveUser={handleSaveUser}
          onDeleteUser={handleDeleteUser}
          onExitMinimalPortal={() => setCurrentView('home')}
          onNavigateClassic={(v) => setCurrentView(v as any)}
        />
      ) : (
      <>
      {/* Shell Container */}
      <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden">
        {/* Header Bar */}
        <Header
          currentUser={currentUser}
          users={users}
          onSelectUser={(user) => setCurrentUser(user)}
          onOpenTrocaSenha={() => setTrocaSenhaOpen(true)}
          onLogout={() => {
            setCurrentUser(null);
            setLoginOpen(true);
          }}
          onToggleDarkMode={handleToggleDarkMode}
          onGoHome={() => setCurrentView('home')}
          onOpenPwaModal={() => setModalPwaOpen(true)}
          onOpenBackupModal={() => setBackupModalOpen(true)}
          onOpenDenunciaModal={() => setModalDenunciaGeralOpen(true)}
          onOpenServicosMunicipe={() => setModalIdeiasOpen(true)}
        />

        {/* Main Workspace Layout */}
        <div className="flex flex-1 overflow-hidden relative">
          {/* Collapsible Hover Sidebar */}
          <Sidebar
            buttons={PORTAL_BUTTONS}
            currentView={currentView}
            currentUser={currentUser}
            onNavigate={(v) => setCurrentView(v)}
            onOpenExternal={handleOpenExternal}
            onOpenPwaModal={() => setModalPwaOpen(true)}
            onOpenBackupModal={() => setBackupModalOpen(true)}
            agendaStatus={agendaAlert.status}
            agendaCount={agendaAlert.count}
          />

          {/* Main Display Area */}
          <main className="flex-1 flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-950 relative">
            {/* 🚨 Painel de Alertas Preventivos Automáticos (Exibido exclusivamente para Master e Diretores) */}
            {currentView !== 'geo_visa' && (isUserMaster(currentUser) || isUserDiretor(currentUser)) && (
              <div className="px-2 sm:px-3 pt-2">
                <AlertasPreventivosBanner
                  fiscalizacoes={fiscalizacoes}
                  amostrasLaboratorio={amostrasLaboratorio}
                  currentUser={currentUser}
                  onSelectFiscalizacao={() => {
                    setCurrentView('fiscalizacao');
                  }}
                  onSelectAmostra={() => {
                    setCurrentView('laboratorio');
                  }}
                  onNavigate={(v) => setCurrentView(v as any)}
                />
              </div>
            )}

            <div className={`flex-1 ${
              currentView === 'geo_visa'
                ? 'p-0 pb-0 flex flex-col h-full overflow-hidden'
                : (currentView === 'demandas_fiscal' || currentView === 'demandas_diretor' || currentView === 'demandas' || currentView === 'processos' || currentView === 'processos_lab' || currentView === 'ccpu')
                  ? 'overflow-y-auto p-0'
                  : 'overflow-y-auto px-1.5 sm:px-2.5 md:px-3.5 py-2 sm:py-3'
            }`}>
              {currentView === 'home' && (
                <HomeView
                  buttons={PORTAL_BUTTONS}
                  escala={escala}
                  users={users}
                  mural={mural}
                  chat={chat}
                  currentUser={currentUser}
                  onNavigate={(v) => setCurrentView(v)}
                  onOpenExternal={handleOpenExternal}
                  onSendMessage={handleSendMessage}
                  onDeleteMessage={handleDeleteChatMessage}
                  onOpenIdeiasModal={() => setModalIdeiasOpen(true)}
                  onOpenSolicitacaoMunicipe={() => {
                    setServicoIdParaModal(undefined);
                    setModalSolicitacaoMunicipeOpen(true);
                  }}
                  onOpenAcompanhamentoMunicipe={() => setModalAcompanhamentoMunicipeOpen(true)}
                  agendaStatus={agendaAlert.status}
                  agendaCount={agendaAlert.count}
                />
              )}

              {currentView === 'fiscalizacao' && (
                <FiscalizacaoView
                  fiscalizacoes={fiscalizacoes}
                  currentUser={currentUser}
                  onSaveFiscalizacao={handleSaveFiscalizacao}
                  onDeleteFiscalizacao={handleDeleteFiscalizacao}
                  processoVinculado={processoParaVistoria}
                  onLimparProcessoVinculado={() => setProcessoParaVistoria(null)}
                  onVoltarParaDemandas={() => {
                    setProcessoParaVistoria(null);
                    setCurrentView('demandas_fiscal');
                  }}
                  onSaveProcesso={handleSaveProcesso}
                  onOpenExternal={handleOpenExternal}
                />
              )}

              {currentView === 'feiras' && (
                <FeirasView
                  feiras={feiras}
                  currentUser={currentUser}
                  onSaveFeirante={handleSaveFeirante}
                  onDeleteFeirante={handleDeleteFeirante}
                  onSyncFeirantesFromSheets={handleSyncFeirantesFromSheets}
                />
              )}

              {currentView === 'agenda' && (
                <AgendaView
                  escala={escala}
                  onSaveEscalaItem={handleSaveEscalaItem}
                  onDeleteEscalaItem={handleDeleteEscalaItem}
                  users={users}
                  currentUser={currentUser}
                />
              )}

              {currentView === 'processos' && (
                (currentUser?.nivel_acesso?.toUpperCase().includes('MASTER') || currentUser?.nivel_acesso === 'MASTER (TUDO)' || currentUser?.cargo === 'MASTER ADM') ? (
                  <ProcessosView
                    processos={processos}
                    currentUser={currentUser}
                    users={users}
                    onSaveProcesso={handleSaveProcesso}
                    onDeleteProcesso={handleDeleteProcesso}
                  />
                ) : (
                  <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-xl mx-auto text-center border border-red-200 dark:border-red-900 shadow-xl space-y-4 my-12">
                    <div className="w-16 h-16 bg-red-100 dark:bg-red-950/80 text-red-600 rounded-2xl flex items-center justify-center mx-auto text-2xl font-black">
                      🚫
                    </div>
                    <h2 className="text-xl font-black uppercase text-slate-900 dark:text-white">Acesso Restrito ao Módulo de Processos</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Este módulo é exclusivo para administradores com nível de acesso <strong className="text-purple-600 dark:text-purple-400">MASTER (TUDO)</strong>.
                    </p>
                    <button
                      onClick={() => setCurrentView('home')}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase cursor-pointer transition shadow"
                    >
                      Voltar ao Início
                    </button>
                  </div>
                )
              )}

              {currentView === 'processos_lab' && (
                (currentUser?.tipo_usuario === 'CONTABILIDADE' ||
                 currentUser?.tipo_usuario === 'CONTRIBUINTE' ||
                 currentUser?.nivel_acesso?.toUpperCase().includes('MASTER') ||
                 currentUser?.nivel_acesso === 'MASTER (TUDO)' ||
                 currentUser?.cargo === 'MASTER ADM') ? (
                  <ErrorBoundary fallbackTitle="Carteira de Processos do Laboratório">
                    <ProcessosLabView
                      processos={processos}
                      currentUser={currentUser}
                      users={users}
                      onSaveProcesso={handleSaveProcesso}
                      onDeleteProcesso={handleDeleteProcesso}
                      onOpenExternal={handleOpenExternal}
                    />
                  </ErrorBoundary>
                ) : (
                  <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-xl mx-auto text-center border border-red-200 dark:border-red-900 shadow-xl space-y-4 my-12">
                    <div className="w-16 h-16 bg-red-100 dark:bg-red-950/80 text-red-600 rounded-2xl flex items-center justify-center mx-auto text-2xl font-black">
                      🚫
                    </div>
                    <h2 className="text-xl font-black uppercase text-slate-900 dark:text-white">Acesso Restrito à Carteira de Processos</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Este módulo é exclusivo para Escritórios de Contabilidade e Contribuintes cadastrados que solicitam processos sanitários. Servidores da VISA devem utilizar o módulo de Demandas ou Fiscalização.
                    </p>
                    <button
                      onClick={() => setCurrentView('home')}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase cursor-pointer transition shadow"
                    >
                      Voltar ao Início
                    </button>
                  </div>
                )
              )}

              {currentView === 'laboratorio' && (
                (currentUser?.nivel_acesso?.toUpperCase().includes('MASTER') ||
                 currentUser?.nivel_acesso === 'MASTER (TUDO)' ||
                 currentUser?.nivel_acesso === 'VISA (LABORATÓRIO)' ||
                 currentUser?.cargo === 'MASTER ADM' ||
                 currentUser?.setor?.toUpperCase().includes('LAB') ||
                 currentUser?.cargo?.toUpperCase().includes('LAB')) ? (
                  <ErrorBoundary fallbackTitle="Laboratório Municipal de Análise de Água">
                    <LaboratorioView
                      amostras={amostrasLaboratorio}
                      pontos={pontosColeta}
                      coletores={coletoresLaboratorio}
                      laboratorialistas={laboratorialistas}
                      currentUser={currentUser}
                      users={users}
                      processos={processos}
                      onSaveProcesso={handleSaveProcesso}
                      onSaveAmostra={handleSaveLaboratorio}
                      onDeleteAmostra={handleDeleteLaboratorio}
                      onSavePonto={handleSavePontoColeta}
                      onDeletePonto={handleDeletePontoColeta}
                      onSaveColetor={handleSaveColetor}
                      onDeleteColetor={handleDeleteColetor}
                      onSaveLaboratorialista={handleSaveLaboratorialista}
                      onDeleteLaboratorialista={handleDeleteLaboratorialista}
                    />
                  </ErrorBoundary>
                ) : (
                  <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-xl mx-auto text-center border border-cyan-200 dark:border-cyan-900 shadow-xl space-y-4 my-12">
                    <div className="w-16 h-16 bg-cyan-100 dark:bg-cyan-950/80 text-cyan-600 rounded-2xl flex items-center justify-center mx-auto text-2xl font-black">
                      🔬
                    </div>
                    <h2 className="text-xl font-black uppercase text-slate-900 dark:text-white">Módulo de Laboratório</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Acesso restrito ao setor de Laboratório. Seu perfil atual é <strong className="text-cyan-600 dark:text-cyan-400">{currentUser?.nivel_acesso || 'VISA'}</strong>. Requer permissão <strong className="text-cyan-600 dark:text-cyan-400">VISA (LABORATÓRIO)</strong> ou <strong className="text-purple-600 dark:text-purple-400">MASTER (TUDO)</strong>.
                    </p>
                    <button
                      onClick={() => setCurrentView('home')}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase cursor-pointer transition shadow"
                    >
                      Voltar ao Início
                    </button>
                  </div>
                )
              )}

              {currentView === 'cidadao' && (
                <CidadaoView
                  processos={processos}
                  currentUser={currentUser}
                  onOpenExternal={handleOpenExternal}
                  onNavigate={(v) => setCurrentView(v as any)}
                  onOpenCadastroContribuinte={() => setCadastroContribuinteOpen(true)}
                  onOpenCadastroContabilidade={() => setCadastroContabilidadeOpen(true)}
                  onOpenLogin={handleOpenLoginModal}
                  onSaveProcesso={handleSaveProcesso}
                />
              )}

              {currentView === 'cnae' && (
                <CnaeView
                  currentUser={currentUser}
                  onNavigate={(v) => setCurrentView(v as any)}
                />
              )}

              {currentView === 'telefone' && (
                <TelefonesView
                  currentUser={currentUser}
                  onBack={() => setCurrentView('home')}
                />
              )}

              {currentView === 'pasta_visa' && (
                <PastaVisaView
                  currentUser={currentUser!}
                  processos={processos}
                  onBack={() => setCurrentView('home')}
                  onOpenTestePasta={() => setCurrentView('teste_pasta')}
                />
              )}

              {currentView === 'teste_pasta' && (
                <PastaDossieView
                  currentUser={currentUser}
                  processos={processos}
                  fiscalizacoes={fiscalizacoes}
                  amostrasLaboratorio={amostrasLaboratorio}
                  onBack={() => setCurrentView('home')}
                  onNavigate={(v) => setCurrentView(v as any)}
                />
              )}

              {currentView === 'alvara_visa' && (
                <AlvaraView
                  currentUser={currentUser}
                  processos={processos}
                  onBack={() => setCurrentView('home')}
                />
              )}

              {currentView === 'repositorio_juridico' && (
                <RepositorioJuridicoView
                  processos={processos}
                  currentUser={currentUser}
                  onBack={() => setCurrentView('home')}
                  onOpenExternal={handleOpenExternal}
                  onNavigate={(v) => setCurrentView(v as any)}
                />
              )}

              {(currentView === 'demandas_fiscal' || currentView === 'demandas_diretor' || currentView === 'demandas') && (
                <DemandasFiscaisView
                  processos={processos}
                  currentUser={currentUser}
                  users={users}
                  onSaveProcesso={handleSaveProcesso}
                  onNavigate={(v) => setCurrentView(v as any)}
                  initialModo={currentView === 'demandas_diretor' ? 'painel_diretoria' : 'minhas_demandas'}
                  onIniciarVistoria={handleIniciarVistoriaParaProcesso}
                />
              )}

              {currentView === 'geo_visa' && (
                <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden">
                  <GeoVisaMapView
                    processos={processos}
                    users={users}
                    currentUser={currentUser}
                    onSaveProcesso={handleSaveProcesso}
                    onNavigateHome={() => setCurrentView('home')}
                    onIniciarVistoria={handleIniciarVistoriaParaProcesso}
                  />
                </div>
              )}

              {currentView === 'master' && (
                isUserMaster(currentUser) ? (
                  <MasterView
                    currentUser={currentUser}
                    users={users}
                    onSaveUser={handleSaveUser}
                    onDeleteUser={handleDeleteUser}
                    escala={escala}
                    onSaveEscalaItem={handleSaveEscalaItem}
                    onDeleteEscalaItem={handleDeleteEscalaItem}
                    mural={mural}
                    onSaveRecado={handleSaveRecado}
                    onDeleteRecado={handleDeleteRecado}
                    fiscalizacoes={fiscalizacoes}
                    feiras={feiras}
                    processos={processos}
                    amostrasLaboratorio={amostrasLaboratorio}
                    pontosColeta={pontosColeta}
                    onOpenBackupModal={() => setBackupModalOpen(true)}
                    onResetSystemData={handleResetSystemData}
                  />
                ) : (
                  <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-xl mx-auto text-center border border-red-200 dark:border-red-900 shadow-xl space-y-4 my-12">
                    <div className="w-16 h-16 bg-red-100 dark:bg-red-950/80 text-red-600 rounded-2xl flex items-center justify-center mx-auto text-2xl font-black">
                      🚫
                    </div>
                    <h2 className="text-xl font-black uppercase text-slate-900 dark:text-white">Acesso Restrito ao Painel Master</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Seu perfil está configurado com o nível de acesso <strong className="text-purple-600 dark:text-purple-400">{currentUser?.nivel_acesso || 'VISA'}</strong>. O Painel Master requer a permissão <strong className="text-purple-600 dark:text-purple-400">MASTER (TUDO)</strong>.
                    </p>
                    <button
                      onClick={() => setCurrentView('home')}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase cursor-pointer transition shadow"
                    >
                      Voltar ao Início
                    </button>
                  </div>
                )
              )}

              {currentView === 'ccpu' && (
                <CcpuView
                  currentUser={currentUser}
                  onNavigateHome={() => setCurrentView('home')}
                />
              )}
            </div>

            {/* Footer Bar (oculto no modo mapa GEO VISA para visualização 100% livre e sem corte de tela) */}
            {currentView !== 'geo_visa' && <Footer />}
          </main>
        </div>
      </div>
      </>
      )}

      {/* Modals */}
      <LoginModal
        isOpen={loginOpen}
        users={users}
        initialTab={loginInitialTab}
        initialCidadaoMode={loginInitialCidadaoMode}
        onLoginSuccess={(u) => {
          setCurrentUser(u);
          setLoginOpen(false);
          if (u.tipo_usuario === 'CIDADAO') {
            setCurrentView('cidadao');
          } else if (u.tipo_usuario === 'CONTRIBUINTE') {
            setCurrentView('home');
          } else if (u.tipo_usuario === 'CONTABILIDADE') {
            setCurrentView('home');
          } else {
            setCurrentView('home');
          }
        }}
        onOpenCadastroContabilidade={() => {
          setCadastroContabilidadeOpen(true);
        }}
        onOpenCadastroContribuinte={() => {
          setCadastroContribuinteOpen(true);
        }}
      />

      <CadastroContabilidadeModal
        isOpen={cadastroContabilidadeOpen}
        onClose={() => setCadastroContabilidadeOpen(false)}
        onSuccess={() => {
          setCadastroContabilidadeOpen(false);
          // Redireciona para o módulo de processos lab
          setCurrentView('processos_lab');
        }}
      />

      <CadastroContribuinteModal
        isOpen={cadastroContribuinteOpen}
        onClose={() => setCadastroContribuinteOpen(false)}
        onSuccess={(novoContribuinte) => {
          setCadastroContribuinteOpen(false);
          // Autentica o contribuinte recém-cadastrado
          const contribUser: UserProfile = {
            id: novoContribuinte.id,
            email: novoContribuinte.email || 'contribuinte@bc.sc.gov.br',
            nome_completo: novoContribuinte.nome_fantasia || novoContribuinte.razao_social || 'Contribuinte / Empresário',
            cpf: novoContribuinte.cnpj_cpf,
            cnpj: novoContribuinte.cnpj_cpf,
            contribuinte_id: novoContribuinte.id,
            bairro: novoContribuinte.bairro,
            telefone: novoContribuinte.telefone,
            data_nascimento: '',
            cargo: `CONTRIBUINTE (${novoContribuinte.categoria || 'EMPRESÁRIO'})`,
            tipo_usuario: 'CONTRIBUINTE',
            categoria_contribuinte: novoContribuinte.categoria || 'EMPRESARIO',
            nivel_acesso: 'CONTRIBUINTE'
          };
          setCurrentUser(contribUser);
          // Redireciona para o menu principal "Serviços e Módulos Operacionais"
          setCurrentView('home');
        }}
      />

      <TrocaSenhaModal
        isOpen={trocaSenhaOpen}
        currentUser={currentUser}
        onSaveUser={handleSaveUser}
        onClose={() => setTrocaSenhaOpen(false)}
      />

      {/* Janela Especial de Aniversário (1º acesso do dia) */}
      <AniversarioModal currentUser={currentUser} />

      {/* Janela Pública de Validação de Autenticidade do QR Code */}
      {validacaoToken && (
        <ValidacaoAutenticidadeModal
          token={validacaoToken.token}
          numProcesso={validacaoToken.numProcesso}
          razaoSocial={validacaoToken.razaoSocial}
          tipoDoc={validacaoToken.tipoDoc}
          onClose={() => {
            setValidacaoToken(null);
            // Limpa query params da URL de forma suave
            if (typeof window !== 'undefined' && window.history) {
              window.history.replaceState({}, document.title, window.location.pathname);
            }
          }}
        />
      )}

      {/* Modal de Instalação e Download do Aplicativo PWA */}
      <PWAInstallModal
        isOpen={modalPwaOpen}
        onClose={() => setModalPwaOpen(false)}
      />

      {/* Central de Backup Manual e Exportação CSV de Todas as Tabelas */}
      <BackupExportModal
        isOpen={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        data={systemBackupData}
      />

      {/* 🚨 Portal do Cidadão para Registro de Denúncias Sanitárias */}
      <RegistroDenunciaModal
        isOpen={modalDenunciaGeralOpen}
        onClose={() => setModalDenunciaGeralOpen(false)}
        onSaveProcesso={handleSaveProcesso}
      />

      {/* 💡 BOTÃO FLUTUANTE: PORTAL DO MUNÍCIPE & IDEIAS VISA (Oculto no Portal Minimalista SINNC) */}
      {currentView !== 'portal_sinnc' && (
      <div className="fixed bottom-12 left-4 sm:left-20 md:left-24 z-40">
        <button
          type="button"
          onClick={() => setModalIdeiasOpen(true)}
          className="flex items-center gap-2.5 px-3.5 py-2.5 bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs sm:text-xs uppercase tracking-wider rounded-2xl shadow-xl hover:shadow-amber-500/40 transition-all transform hover:-translate-y-0.5 active:scale-95 cursor-pointer ring-2 ring-amber-300/80 group"
          title="Clique para abrir o Portal de Serviços, Ideias Inovadoras e Acompanhamento do Munícipe"
        >
          <div className="w-6 h-6 rounded-lg bg-slate-950 text-amber-400 flex items-center justify-center font-black text-xs shadow-inner group-hover:rotate-12 transition-transform">
            💡
          </div>
          <span className="font-extrabold drop-shadow-xs">Serviços & Ideias (Munícipe)</span>
          <span className="bg-slate-950 text-amber-300 text-[9px] px-1.5 py-0.5 rounded-full font-black">
            NOVO
          </span>
        </button>
      </div>
      )}

      {/* 💡 MODAL DE IDEIAS INOVADORAS DA VIGILÂNCIA SANITÁRIA */}
      <IdeiasInovacoesVisaModal
        isOpen={modalIdeiasOpen}
        onClose={() => setModalIdeiasOpen(false)}
        onSelecionarServico={(servicoId) => {
          setModalIdeiasOpen(false);
          setServicoIdParaModal(servicoId);
          setModalSolicitacaoMunicipeOpen(true);
        }}
        onAbrirAcompanhamento={() => {
          setModalIdeiasOpen(false);
          setModalAcompanhamentoMunicipeOpen(true);
        }}
        onVerComoServidor={() => {
          setModalIdeiasOpen(false);
          setCurrentView('demandas_fiscal');
        }}
      />

      {/* 📝 MODAL DE SOLICITAÇÃO DIRETA DE SERVIÇOS DO MUNÍCIPE */}
      <SolicitacaoMunicipeModal
        isOpen={modalSolicitacaoMunicipeOpen}
        onClose={() => {
          setModalSolicitacaoMunicipeOpen(false);
          setServicoIdParaModal(undefined);
        }}
        onSaveProcesso={handleSaveProcesso}
        currentUser={currentUser}
        servicoPreSelecionadoId={servicoIdParaModal}
        processosExistentes={processos}
        onAbrirAcompanhamento={() => {
          setModalSolicitacaoMunicipeOpen(false);
          setModalAcompanhamentoMunicipeOpen(true);
        }}
      />

      {/* 🔍 PAINEL MODAL DE ACOMPANHAMENTO DO MUNÍCIPE */}
      {modalAcompanhamentoMunicipeOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-7xl 2xl:max-w-[96vw] xl:max-w-[95vw] h-[95vh] max-h-[96vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative space-y-4 text-left flex flex-col my-auto">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-500 flex items-center justify-center text-xl font-black">
                  🔍
                </div>
                <div>
                  <h3 className="text-lg font-black uppercase text-slate-900 dark:text-white">
                    Acompanhamento Integrado do Munícipe
                  </h3>
                  <p className="text-xs text-slate-500">
                    Consulte pelo protocolo ou CPF/CNPJ, acompanhe a linha do tempo e converse diretamente com os fiscais
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalAcompanhamentoMunicipeOpen(false)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                ✕ Fechar
              </button>
            </div>

            <PainelAcompanhamentoMunicipe
              processos={processos}
              currentUser={currentUser}
              onNovaSolicitacao={() => {
                setModalAcompanhamentoMunicipeOpen(false);
                setModalSolicitacaoMunicipeOpen(true);
              }}
              onSaveProcesso={handleSaveProcesso}
            />
          </div>
        </div>
      )}
    </div>
  );
}
