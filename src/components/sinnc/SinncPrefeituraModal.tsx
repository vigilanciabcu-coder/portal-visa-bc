import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Clock,
  Compass,
  ExternalLink,
  FileSearch,
  FileText,
  Globe,
  Landmark,
  Mail,
  MapPin,
  Newspaper,
  PhoneCall,
  Receipt,
  Scale,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { UserProfile } from '../../types';
import { TelefonesView } from '../TelefonesView';

export type PrefeituraCategoria =
  | 'TODOS'
  | 'SERVIDOR'
  | 'ATENDIMENTO'
  | 'MAPAS_LEIS';

interface PrefeituraItem {
  id: string;
  titulo: string;
  subtitulo: string;
  categoria: Exclude<PrefeituraCategoria, 'TODOS'>;
  tipo: 'link' | 'geo_visa' | 'telefones';
  url?: string;
  dominio?: string;
  icon: React.ReactNode;
}

const PREFEITURA_ITEMS: PrefeituraItem[] = [
  {
    id: 'site_prefeitura',
    titulo: 'Site da Prefeitura',
    subtitulo: 'Portal institucional oficial de Balneário Camboriú',
    categoria: 'ATENDIMENTO',
    tipo: 'link',
    url: 'https://www.bc.sc.gov.br/',
    dominio: 'bc.sc.gov.br',
    icon: <Landmark className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'geo_visa',
    titulo: 'GEO VISA & Mapa',
    subtitulo: 'Geoprocessamento sanitário, rotas e mapa de vistorias',
    categoria: 'MAPAS_LEIS',
    tipo: 'geo_visa',
    dominio: 'Módulo interno',
    icon: <Compass className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'geo_mais',
    titulo: 'Geo Mais (GEO+)',
    subtitulo: 'Base cartográfica e cadastro territorial municipal',
    categoria: 'MAPAS_LEIS',
    tipo: 'link',
    url: 'https://geo.bc.sc.gov.br/login',
    dominio: 'geo.bc.sc.gov.br',
    icon: <MapPin className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'portal_cidadao',
    titulo: 'Portal do Cidadão',
    subtitulo: 'Serviços tributários e emissão de guias de alvará',
    categoria: 'ATENDIMENTO',
    tipo: 'link',
    url: 'https://cidadao.bc.sc.gov.br/cidadao/balneario_camboriu/portal/servicos/alvaras?params=MTQ%3D',
    dominio: 'cidadao.bc.sc.gov.br',
    icon: <Users className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'consulta_debitos',
    titulo: 'Consulta de Débitos',
    subtitulo: 'Certidões negativas e situação fiscal municipal',
    categoria: 'ATENDIMENTO',
    tipo: 'link',
    url: 'https://cidadao.bc.sc.gov.br/cidadao/balneario_camboriu/portal/servicos/debitos?params=NA%3D%3D',
    dominio: 'cidadao.bc.sc.gov.br',
    icon: <Receipt className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'regin',
    titulo: 'Regin / JUCESC',
    subtitulo: 'Integrador estadual de abertura e licenciamento empresarial',
    categoria: 'ATENDIMENTO',
    tipo: 'link',
    url: 'http://200.19.203.151:8080/SiarcoWeb/loginAction.do',
    dominio: 'SiarcoWeb / JUCESC',
    icon: <Building2 className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: '1doc',
    titulo: '1Doc',
    subtitulo: 'Protocolos online, processos digitais e despachos',
    categoria: 'ATENDIMENTO',
    tipo: 'link',
    url: 'https://bc.1doc.com.br/b.php?pg=o/login&n=3',
    dominio: 'bc.1doc.com.br',
    icon: <FileText className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'receita_federal',
    titulo: 'Receita Federal',
    subtitulo: 'Comprovante de inscrição e situação cadastral de CNPJ',
    categoria: 'ATENDIMENTO',
    tipo: 'link',
    url: 'https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/',
    dominio: 'receita.fazenda.gov.br',
    icon: <FileSearch className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'leis_municipais',
    titulo: 'Leis Municipais',
    subtitulo: 'Código sanitário, leis complementares e decretos de BC',
    categoria: 'MAPAS_LEIS',
    tipo: 'link',
    url: 'https://leis.org/prefeitura/sc/balneario-camboriu',
    dominio: 'leis.org',
    icon: <Scale className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'telefones_ramais',
    titulo: 'Telefones e Ramais',
    subtitulo: 'Agenda interna de ramais da VISA e secretarias municipais',
    categoria: 'SERVIDOR',
    tipo: 'telefones',
    dominio: 'Consulta interna',
    icon: <PhoneCall className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'dom',
    titulo: 'DOM',
    subtitulo: 'Diário Oficial dos Municípios de Santa Catarina',
    categoria: 'MAPAS_LEIS',
    tipo: 'link',
    url: 'https://diariomunicipal.sc.gov.br/?r=site/portal&codigoEntidade=31',
    dominio: 'diariomunicipal.sc.gov.br',
    icon: <Newspaper className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'ahgora',
    titulo: 'Ahgora',
    subtitulo: 'Registro eletrônico de ponto biométrico e frequência',
    categoria: 'SERVIDOR',
    tipo: 'link',
    url: 'https://app.ahgora.com.br/externo/index/prefeiturabc',
    dominio: 'app.ahgora.com.br',
    icon: <Clock className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'bc_mail',
    titulo: 'BC Mail',
    subtitulo: 'Webmail institucional oficial (@bc.sc.gov.br)',
    categoria: 'SERVIDOR',
    tipo: 'link',
    url: 'https://mail.bc.sc.gov.br/',
    dominio: 'mail.bc.sc.gov.br',
    icon: <Mail className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'e_publica',
    titulo: 'e-Publica',
    subtitulo: 'Sistema corporativo de gestão pública e processos internos',
    categoria: 'SERVIDOR',
    tipo: 'link',
    url: 'https://epublica.bc.sc.gov.br/epublica/web/#/balneario_camboriu/login',
    dominio: 'epublica.bc.sc.gov.br',
    icon: <Globe className="w-4 h-4 text-[#285277]" />,
  },
  {
    id: 'rh_web',
    titulo: 'RH Web',
    subtitulo: 'Portal do servidor, contracheque e informes de rendimento',
    categoria: 'SERVIDOR',
    tipo: 'link',
    url: 'https://folhaweb.bc.sc.gov.br/e-servidor/web/#/login',
    dominio: 'folhaweb.bc.sc.gov.br',
    icon: <UserCheck className="w-4 h-4 text-[#285277]" />,
  },
];

const CATEGORIAS: { id: PrefeituraCategoria; label: string }[] = [
  { id: 'TODOS', label: 'Todos (15)' },
  { id: 'SERVIDOR', label: 'Rotina do Servidor' },
  { id: 'ATENDIMENTO', label: 'Protocolos & Tributos' },
  { id: 'MAPAS_LEIS', label: 'Mapas & Legislação' },
];

interface SinncPrefeituraModalProps {
  isOpen: boolean;
  currentUser: UserProfile | null;
  onClose: () => void;
  onNavigateClassic: (view: string) => void;
}

export const SinncPrefeituraModal: React.FC<SinncPrefeituraModalProps> = ({
  isOpen,
  currentUser,
  onClose,
  onNavigateClassic,
}) => {
  const [search, setSearch] = useState('');
  const [categoria, setCategoria] = useState<PrefeituraCategoria>('TODOS');
  const [subView, setSubView] = useState<'grid' | 'telefones'>('grid');

  const filteredItems = useMemo(() => {
    const q = search
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    return PREFEITURA_ITEMS.filter((item) => {
      if (categoria !== 'TODOS' && item.categoria !== categoria) return false;
      if (!q) return true;
      const hay = `${item.titulo} ${item.subtitulo} ${item.dominio || ''}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return hay.includes(q);
    });
  }, [search, categoria]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (subView === 'telefones') {
          setSubView('grid');
        } else {
          setSubView('grid');
          setSearch('');
          setCategoria('TODOS');
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, subView, onClose]);

  if (!isOpen) return null;

  const handleClose = () => {
    setSubView('grid');
    setSearch('');
    setCategoria('TODOS');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prefeitura-modal-title"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] bg-[#f8fafc] border border-slate-200 rounded-lg shadow-2xl flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho institucional */}
        <div className="bg-[#3b6d96] text-white px-5 py-3.5 flex items-center justify-between gap-4 border-b border-[#315b7e] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {subView === 'telefones' ? (
              <button
                type="button"
                onClick={() => setSubView('grid')}
                className="p-1.5 rounded bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer shrink-0"
                title="Voltar para Sistemas da Prefeitura"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-8 h-8 rounded bg-white/95 p-1 flex items-center justify-center shrink-0">
                <img
                  src="/brasao_bc.png"
                  alt="Brasão de Balneário Camboriú"
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <h2 id="prefeitura-modal-title" className="text-sm font-semibold tracking-wide truncate">
                {subView === 'telefones'
                  ? 'Telefones e Ramais · Prefeitura e VISA'
                  : 'Prefeitura · Central de Sistemas dos Servidores'}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                {subView === 'telefones'
                  ? 'Consulta rápida de setores e ramais internos sem sair do painel'
                  : 'Acesso unificado às ferramentas municipais, portais fiscais, mapas e sistemas internos'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer shrink-0"
            aria-label="Fechar janela da Prefeitura"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {subView === 'telefones' ? (
          <div className="flex-1 overflow-y-auto bg-[#eef1f5] p-3 sm:p-4">
            <TelefonesView
              currentUser={currentUser}
              onBack={() => setSubView('grid')}
            />
          </div>
        ) : (
          <>
            {/* Barra de busca e filtros */}
            <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto no-scrollbar">
                {CATEGORIAS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoria(cat.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      categoria === cat.id
                        ? 'bg-white text-[#285277] shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar sistema ou função..."
                  className="w-full !pl-8 !pr-3 !py-1.5 !text-xs !rounded-md !border !border-slate-300 !bg-[#f8fafc] !text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3b6d96]/30 focus:border-[#3b6d96]"
                />
              </div>
            </div>

            {/* Grade de funções dos servidores */}
            <div className="flex-1 overflow-y-auto p-5 bg-[#eef1f5]">
              {filteredItems.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-md p-8 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    Nenhuma função encontrada para &quot;{search}&quot;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setCategoria('TODOS');
                    }}
                    className="mt-3 px-3.5 py-1.5 text-xs font-medium text-[#285277] bg-[#e6eef6] hover:bg-[#dce7f3] rounded cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredItems.map((item) => {
                    const cardClass =
                      'group bg-white border border-slate-200 hover:border-[#3b6d96] hover:bg-[#fcfdff] rounded-md p-3.5 flex items-start gap-3 transition-colors text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b6d96]';

                    const content = (
                      <>
                        <div className="w-9 h-9 rounded-md bg-[#eef3f8] border border-slate-200/80 flex items-center justify-center shrink-0 group-hover:bg-[#e3ecf5] transition-colors">
                          {item.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 group-hover:text-[#285277] truncate">
                              {item.titulo}
                            </span>
                            {item.tipo === 'link' ? (
                              <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#3b6d96] shrink-0" />
                            ) : (
                              <span className="text-[10px] font-medium text-[#285277] shrink-0">
                                Abrir
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2 leading-snug">
                            {item.subtitulo}
                          </p>
                          {item.dominio && (
                            <div className="text-[10.5px] font-mono text-slate-400 mt-1.5 truncate">
                              {item.dominio}
                            </div>
                          )}
                        </div>
                      </>
                    );

                    if (item.tipo === 'link' && item.url) {
                      return (
                        <a
                          key={item.id}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cardClass}
                        >
                          {content}
                        </a>
                      );
                    }

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (item.tipo === 'telefones') {
                            setSubView('telefones');
                          } else if (item.tipo === 'geo_visa') {
                            handleClose();
                            onNavigateClassic('geo_visa');
                          }
                        }}
                        className={cardClass}
                      >
                        {content}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Rodapé do modal */}
            <div className="bg-white border-t border-slate-200 px-5 py-2.5 flex items-center justify-between gap-3 text-[11px] text-slate-500 shrink-0">
              <span>
                {filteredItems.length} de {PREFEITURA_ITEMS.length} serviços disponíveis para servidores
              </span>
              <button
                type="button"
                onClick={handleClose}
                className="px-3 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
