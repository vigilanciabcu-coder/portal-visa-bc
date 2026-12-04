import React from 'react';
import { PortalButton, UserProfile, userHasAccessToPage, isUserMaster, resolveEffectiveTipoUsuario } from '../types';
import { ShieldCheck, Calendar, Microscope, Crown, User, Building2, Search, FileText, FileSpreadsheet, PhoneCall, FolderArchive, FileSignature, Users, Compass, Download, LayoutGrid } from 'lucide-react';

interface SidebarProps {
  buttons: PortalButton[];
  currentView: string;
  currentUser: UserProfile | null;
  onNavigate: (view: 'home' | 'demandas' | 'demandas_fiscal' | 'demandas_diretor' | 'feiras' | 'agenda' | 'master' | 'fiscalizacao' | 'processos' | 'processos_lab' | 'laboratorio' | 'cidadao' | 'portal_contador' | 'cnae' | 'telefone' | 'pasta_visa' | 'alvara_visa' | 'geo_visa' | 'teste_pasta' | 'repositorio_juridico' | 'ccpu' | 'portal_sinnc') => void;
  onOpenExternal: (url: string) => void;
  onOpenPwaModal?: () => void;
  onOpenBackupModal?: () => void;
  agendaStatus?: 'today' | 'tomorrow' | 'none';
  agendaCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  buttons,
  currentView,
  currentUser,
  onNavigate,
  onOpenExternal,
  onOpenPwaModal,
  onOpenBackupModal,
  agendaStatus = 'none',
  agendaCount = 0,
}) => {
  const isMaster = isUserMaster(currentUser);

  const isLabUser =
    isMaster ||
    currentUser?.nivel_acesso === 'VISA (LABORATÓRIO)' ||
    currentUser?.setor?.toUpperCase().includes('LAB') ||
    currentUser?.cargo?.toUpperCase().includes('LAB');

  const todayDay = new Date().getDate();
  const userType = resolveEffectiveTipoUsuario(currentUser);
  const isFeirante =
    userType === 'CONTRIBUINTE' &&
    (currentUser?.categoria_contribuinte === 'FEIRANTE' ||
      (currentUser?.cargo || '').toUpperCase().includes('FEIRANTE'));

  const visibleButtons = buttons.filter((b) => {
    // Master tem acesso total a 100% de todos os botões do sistema
    if (isMaster) return true;

    // 0. Verificação granular de permissão (externos e servidores)
    if (!userHasAccessToPage(currentUser, b.id)) {
      return false;
    }

    // Verificação de perfis permitidos (tipo de usuário efetivo)
    if (b.perfisPermitidos && b.perfisPermitidos.length > 0) {
      if (!b.perfisPermitidos.includes(userType)) {
        return false;
      }
    } else {
      // Se não especificado e o usuário for externo, oculta ferramentas exclusivas de servidores
      if (userType === 'CIDADAO') {
        const publicIds = ['portal_sinnc', 'pref', '1doc', 'alva', 'cnpj', 'debi', 'leis', 'cidadao_view', 'solicitar_servicos_municipe', 'repositorio_juridico', 'telefone_btn'];
        if (!publicIds.includes(b.id)) return false;
      } else if (userType === 'CONTABILIDADE') {
        const contabIds = ['portal_sinnc', 'pref', '1doc', 'alva', 'cnpj', 'debi', 'domm', 'leis', 'regi', 'tproc_lab', 'cidadao_view', 'solicitar_servicos_municipe', 'repositorio_juridico', 'telefone_btn'];
        if (!contabIds.includes(b.id)) return false;
      } else if (userType === 'CONTRIBUINTE') {
        const contribIds = ['portal_sinnc', 'pref', '1doc', 'alva', 'cnpj', 'debi', 'leis', 'cidadao_view', 'solicitar_servicos_municipe', 'repositorio_juridico', 'tproc_lab', 'telefone_btn'];
        if (isFeirante) contribIds.push('feir');
        if (!contribIds.includes(b.id)) return false;
      }
    }

    // 1. Processos (Google Sheets legado): Apenas Master
    if (b.id === 'proc' || b.id === 'tproc' || b.id === 'setores' || b.view === 'processos') {
      return isMaster && userType === 'SERVIDOR';
    }

    // Carteira de Processos: Exclusivo para quem solicita processos (Contabilidade e Contribuinte) e Master
    if (b.id === 'tproc_lab' || b.view === 'processos_lab') {
      return isMaster || userType === 'CONTABILIDADE' || userType === 'CONTRIBUINTE';
    }

    // 2. Laboratório: Apenas VISA (LABORATÓRIO) e Master
    if (b.id === 'tlab' || b.view === 'laboratorio') {
      return isLabUser && userType === 'SERVIDOR';
    }

    // 3. Fiscalização e Feiras: Servidores VISA (ou Feiras se for Contribuinte Feirante)
    if (b.id === 'fisc' || b.id === 'feir' || b.view === 'fiscalizacao' || b.view === 'feiras') {
      return userType === 'SERVIDOR' || (b.id === 'feir' && isFeirante);
    }

    // 4. Pasta VISA: Apenas Administrativo e Master
    if (b.id === 'pasta_visa' || b.view === 'pasta_visa') {
      if (isMaster) return true;
      if (userType !== 'SERVIDOR') return false;
      if (currentUser?.paginas_permitidas?.includes('pasta_visa')) return true;
      const cargo = (currentUser?.cargo || '').toUpperCase();
      const nivel = (currentUser?.nivel_acesso || '').toUpperCase();
      return cargo.includes('ADMINISTRATIV') || nivel.includes('ADMINISTRATIV') || cargo.includes('DIRETOR');
    }

    if (b.somenteMaster || (b.nome.toLowerCase().includes('teste') && b.id !== 'tlab')) {
      return isMaster;
    }
    return true;
  });

  const renderIcon = (b: PortalButton) => {
    if (b.view === 'portal_sinnc' || b.id === 'portal_sinnc' || b.img === 'sinnc-minimal') {
      return <LayoutGrid className="w-6 h-6 text-sky-300" />;
    }
    if (b.view === 'demandas_fiscal' || b.id === 'demandas_fiscal' || b.img === 'demandas-fiscal') {
      return <FileSignature className="w-6 h-6 text-blue-400" />;
    }
    if (b.view === 'demandas_diretor' || b.id === 'demandas_diretor' || b.img === 'demandas-diretor') {
      return <Users className="w-6 h-6 text-purple-400" />;
    }
    if (b.view === 'pasta_visa' || b.id === 'pasta_visa' || b.img === 'folder-archive') {
      return <FolderArchive className="w-6 h-6 text-amber-400" />;
    }
    if (b.view === 'geo_visa' || b.id === 'mapa' || b.id === 'geo_visa') {
      return <Compass className="w-6 h-6 text-cyan-400" />;
    }
    if (b.view === 'ccpu' || b.id === 'ccpu_btn' || b.img === 'ccpu') {
      return <span className="text-xl" title="CCPU">🦂</span>;
    }
    if (b.view === 'alvara_visa' || b.id === 'alvara_visa') {
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6 fill-none">
          <path d="M4 4a2 2 0 0 1 2-2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4z" fill="#1e293b" stroke="#f59e0b" strokeWidth="1.5" />
          <polyline points="14 2 14 8 20 8" fill="none" stroke="#f59e0b" strokeWidth="1.5" />
          <circle cx="12" cy="14" r="3.5" fill="#10b981" stroke="#34d399" strokeWidth="1" />
          <path d="m10.5 14 1 1 2-2" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    }
    if (b.view === 'cidadao' || b.id === 'cidadao_view') {
      return <Search className="w-6 h-6 text-emerald-400" />;
    }
    if (b.view === 'processos_lab' || b.id === 'tproc_lab' || b.id === 'contab_carteira') {
      return <Building2 className="w-6 h-6 text-indigo-400" />;
    }
    if (b.img === 'shield') {
      return <ShieldCheck className="w-6 h-6 text-emerald-400" />;
    }
    if (b.img === 'calendar') {
      const headerBg =
        agendaStatus === 'today'
          ? '#DC2626'
          : agendaStatus === 'tomorrow'
          ? '#EA580C'
          : '#475569';
      return (
        <div
          className="sidebar-cal-icon"
          style={{ borderColor: agendaStatus === 'none' ? '#334155' : headerBg }}
        >
          <div className="sidebar-cal-header" style={{ backgroundColor: headerBg }}></div>
          <span
            className="sidebar-cal-day"
            style={{
              color:
                agendaStatus === 'today'
                  ? '#DC2626'
                  : agendaStatus === 'tomorrow'
                  ? '#EA580C'
                  : '#1e293b',
            }}
          >
            {todayDay}
          </span>
        </div>
      );
    }
    if (b.img === 'tent') {
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6 fill-amber-400">
          <path d="M12 2L2 7v2h20V7L12 2zm-7.5 9v11h3V11h-3zm6 0v11h3V11h-3zm6 0v11h3V11h-3z" />
        </svg>
      );
    }
    if (b.img === 'lab-icon') {
      return <Microscope className="w-6 h-6 text-cyan-400" />;
    }
    if (b.view === 'cnae' || b.img === 'cnae-icon' || b.id === 'cnae_btn') {
      return <FileSpreadsheet className="w-6 h-6 text-indigo-400" />;
    }
    if (b.view === 'telefone' || b.id === 'telefone_btn' || b.img === 'phone-icon') {
      return <PhoneCall className="w-6 h-6 text-blue-400" />;
    }
    if (b.img === 'alvara' || b.id === 'alva') {
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6 fill-none">
          <path d="M4 4a2 2 0 0 1 2-2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4z" fill="#1e293b" stroke="#f59e0b" strokeWidth="1.5" />
          <polyline points="14 2 14 8 20 8" fill="none" stroke="#f59e0b" strokeWidth="1.5" />
          <circle cx="12" cy="14" r="3.5" fill="#10b981" stroke="#34d399" strokeWidth="1" />
          <path d="m10.5 14 1 1 2-2" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    }
    if (b.id === 'pref' || b.img.includes('brasao')) {
      return <img src={b.img} alt={b.nome} className="w-8 h-8 max-w-none object-contain scale-125" />;
    }
    return <img src={b.img} alt={b.nome} className="w-6 h-6 object-contain" />;
  };

  return (
    <aside className="sidebar h-full flex flex-col py-4 shadow-xl bg-slate-900 border-r border-slate-800">
      <nav id="sidebar-nav" className="flex-1 w-full space-y-1 px-1.5 text-white">
        {visibleButtons.map((b) => {
          const isActive = b.view && currentView === b.view;
          return (
            <button
              key={b.id}
              onClick={() => {
                if (b.acao === 'link') {
                  onOpenExternal(b.url);
                } else if (b.view) {
                  onNavigate(b.view);
                }
              }}
              className={`w-full flex items-center py-1.5 px-2 rounded-lg transition cursor-pointer text-xs ${
                isActive
                  ? 'bg-blue-600 text-white font-bold'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
              title={
                b.img === 'calendar' && agendaStatus === 'today'
                  ? `Agenda · ${agendaCount} compromisso(s)/evento(s) hoje`
                  : b.img === 'calendar' && agendaStatus === 'tomorrow'
                  ? `Agenda · ${agendaCount} compromisso(s)/evento(s) para amanhã`
                  : b.nome
              }
            >
              <div className="w-8 flex justify-center flex-shrink-0">
                {renderIcon(b)}
              </div>
              <span className="sidebar-text">{b.nome}</span>
            </button>
          );
        })}

        {isMaster && userType === 'SERVIDOR' && (
          <div className="mt-3 pt-3 border-t border-slate-800">
            <button
              onClick={() => onNavigate('master')}
              className={`w-full flex items-center py-1.5 px-2 rounded-lg transition cursor-pointer text-xs ${
                currentView === 'master'
                  ? 'bg-purple-600 text-white font-bold'
                  : 'hover:bg-slate-800 text-purple-300'
              }`}
              title="Painel Master / Diretor"
            >
              <div className="w-8 flex justify-center flex-shrink-0">
                <Crown className="w-6 h-6 text-amber-400" />
              </div>
              <span className="sidebar-text font-black">PAINEL MASTER</span>
            </button>
          </div>
        )}

        {/* Botão Teste Pasta (Dossiê Sanitário 360° por CNPJ) */}
        {(isMaster || userType === 'SERVIDOR') && (
          <div className="mt-2 pt-2 border-t border-slate-800">
            <button
              onClick={() => onNavigate('teste_pasta')}
              className={`w-full flex items-center py-1.5 px-2 rounded-lg transition cursor-pointer text-xs ${
                currentView === 'teste_pasta'
                  ? 'bg-purple-600 text-white font-black shadow-md'
                  : 'hover:bg-purple-950/80 text-purple-300'
              } group`}
              title="Teste Pasta: Prontuário Sanitário 360° do CNPJ com Histórico Completo de Alvarás, Processos e Vistorias"
            >
              <div className="w-8 flex justify-center flex-shrink-0">
                <FolderArchive className="w-6 h-6 text-purple-400 group-hover:scale-110 transition" />
              </div>
              <span className="sidebar-text font-black text-purple-300">TESTE PASTA</span>
            </button>
          </div>
        )}

        {/* Botão de Instalação do PWA (Baixar Aplicativo) */}
        {onOpenPwaModal && (
          <div className="mt-2 pt-2 border-t border-slate-800">
            <button
              onClick={onOpenPwaModal}
              className="w-full flex items-center py-1.5 px-2 rounded-lg transition cursor-pointer text-xs hover:bg-blue-950/80 text-blue-300 group"
              title="Baixar / Instalar App VISA-BC no celular ou PC"
            >
              <div className="w-8 flex justify-center flex-shrink-0">
                <Download className="w-6 h-6 text-blue-400 group-hover:scale-110 transition" />
              </div>
              <span className="sidebar-text font-black text-blue-300">BAIXAR APP</span>
            </button>
          </div>
        )}

        {/* Botão de Backup e Exportação CSV (Servidores e Master) */}
        {onOpenBackupModal && (isMaster || userType === 'SERVIDOR') && (
          <div className="mt-1 pt-1">
            <button
              onClick={onOpenBackupModal}
              className="w-full flex items-center py-1.5 px-2 rounded-lg transition cursor-pointer text-xs hover:bg-emerald-950/80 text-emerald-300 group"
              title="Central de Backup Manual: Exportação em CSV de todas as tabelas"
            >
              <div className="w-8 flex justify-center flex-shrink-0">
                <FileSpreadsheet className="w-6 h-6 text-emerald-400 group-hover:scale-110 transition" />
              </div>
              <span className="sidebar-text font-black text-emerald-300">BACKUP CSV</span>
            </button>
          </div>
        )}
      </nav>
    </aside>
  );
};

