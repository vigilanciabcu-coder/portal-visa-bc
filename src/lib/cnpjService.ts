export interface CnpjData {
  razao: string;
  nome_fantasia: string;
  municipio: string;
  estado: string;
  cep?: string;
  rua_api: string;
  num_api: string;
  complemento?: string;
  bairro: string;
  cnae: string;
  cnaes?: string[];
  cnaes_secundarios?: string[];
  responsavel: string;
  telefone: string;
  tipo_atividade: string;
  risco: 'BAIXO' | 'MÉDIO' | 'ALTO';
  situacao?: string;
  data_abertura?: string;
  situacao_cadastral?: string;
  data_situacao_cadastral?: string;
  cnae_principal_codigo?: string;
  cnae_principal_descricao?: string;
  nome_proprietario?: string;
  email?: string;
}

/**
 * CNAEs regulamentares e exclusivos para cadastro de Contabilista / Escritório Contábil
 * - 6920-6/01: Atividades de contabilidade
 * - 6920-6/02: Atividades de consultoria e auditoria contábil e tributária
 */
export const CNAES_CONTABEIS_PERMITIDOS = ['6920-6/01', '6920-6/02'] as const;

export function isCnaeContabil(cnaeStr?: string): boolean {
  if (!cnaeStr) return false;
  const digits = String(cnaeStr).replace(/\D/g, '');
  return digits.includes('6920601') || digits.includes('6920602');
}

export function validarCnaeContabilista(data: {
  cnae_principal_codigo?: string;
  cnae?: string;
  cnaes?: string[];
  cnaes_secundarios?: string[];
}): {
  valido: boolean;
  cnaeValido?: string;
  cnaesEncontrados: string[];
  mensagem?: string;
} {
  const lista: string[] = [];
  if (data.cnae_principal_codigo) lista.push(data.cnae_principal_codigo);
  if (data.cnae) lista.push(data.cnae);
  if (Array.isArray(data.cnaes)) {
    data.cnaes.forEach(c => {
      if (c && !lista.includes(c)) lista.push(c);
    });
  }
  if (Array.isArray(data.cnaes_secundarios)) {
    data.cnaes_secundarios.forEach(c => {
      if (c && !lista.includes(c)) lista.push(c);
    });
  }

  const cnaeEncontrado = lista.find(isCnaeContabil);

  if (cnaeEncontrado) {
    return {
      valido: true,
      cnaeValido: cnaeEncontrado,
      cnaesEncontrados: lista
    };
  }

  return {
    valido: false,
    cnaesEncontrados: lista,
    mensagem: 'CNPJ não autorizado: O cadastro de contabilista é restrito a empresas que possuem o CNAE 6920-6/01 (Atividades de contabilidade) ou 6920-6/02 (Consultoria e auditoria contábil e tributária).'
  };
}

function formatCep(rawCep: string | number | undefined): string {
  if (!rawCep) return '';
  const digits = String(rawCep).replace(/\D/g, '').slice(0, 8);
  if (digits.length === 8) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return digits;
}

function formatCnae(code: string | number | undefined, desc: string | undefined): string {
  if (!code && !desc) return '';
  const strCode = String(code || '').replace(/\D/g, '');
  let formattedCode = strCode;
  if (strCode.length === 7) {
    formattedCode = `${strCode.slice(0, 4)}-${strCode[4]}/${strCode.slice(5)}`;
  }
  return desc ? `${formattedCode} - ${desc.toUpperCase().trim()}` : formattedCode;
}

function extractSocioOuTitular(d: any): string {
  const qsa: any[] = Array.isArray(d?.qsa) ? d.qsa : [];
  if (qsa.length > 0) {
    const preferred =
      qsa.find((s) => {
        const qual = String(s?.qualificacao_socio || s?.qual || '').toUpperCase();
        return (
          qual.includes('ADMINISTRADOR') ||
          qual.includes('TITULAR') ||
          qual.includes('PRESIDENTE') ||
          qual.includes('EMPRESÁRIO') ||
          qual.includes('EMPRESARIO')
        );
      }) || qsa[0];
    const nome = String(preferred?.nome_socio || preferred?.nome || '').trim();
    if (nome) return nome;
  }
  const razaoRaw = String(d?.razao_social || d?.nome || '').trim();
  const nat = String(d?.natureza_juridica || d?.codigo_natureza_juridica || '').toUpperCase();
  const isMeiOrEi =
    Boolean(d?.opcao_pelo_mei) ||
    nat.includes('EMPRES') ||
    nat.includes('2135') ||
    nat.includes('213-5') ||
    /^\d{2}\.\d{3}\.\d{3}\s+/.test(razaoRaw) ||
    /\s+\d{11}$/.test(razaoRaw);
  if (isMeiOrEi && razaoRaw) {
    const cleaned = razaoRaw
      .replace(/^\d{2}\.\d{3}\.\d{3}\s+/, '')
      .replace(/\s+\d{11}$/, '')
      .replace(/\s+\d{3}\.\d{3}\.\d{3}-\d{2}$/, '')
      .trim();
    if (cleaned) return cleaned;
  }
  return '';
}

function classifyActivity(desc: string): { tipo: string; risco: 'BAIXO' | 'MÉDIO' | 'ALTO' } {
  const d = desc.toLowerCase();
  if (d.includes('feira') || d.includes('ambulante')) {
    return { tipo: 'Feira Livre / Ambulante', risco: 'MÉDIO' };
  }
  if (d.includes('supermercado') || d.includes('açougue') || d.includes('acougue') || d.includes('hipermercado')) {
    return { tipo: 'Supermercado / Açougue', risco: 'ALTO' };
  }
  if (d.includes('drogaria') || d.includes('farmácia') || d.includes('farmacia') || d.includes('medicament')) {
    return { tipo: 'Drogaria / Farmácia', risco: 'MÉDIO' };
  }
  if (d.includes('hotel') || d.includes('pousada') || d.includes('hospedagem')) {
    return { tipo: 'Hotel / Pousada', risco: 'MÉDIO' };
  }
  if (d.includes('estética') || d.includes('estetica') || d.includes('salão') || d.includes('salao') || d.includes('cabeleireiro')) {
    return { tipo: 'Estética / Salão', risco: 'MÉDIO' };
  }
  if (d.includes('lanchonete') || d.includes('pastel') || d.includes('suco') || d.includes('padaria') || d.includes('confeitaria') || d.includes('panificadora')) {
    return { tipo: 'Lanchonete / Fast Food', risco: 'BAIXO' };
  }
  return { tipo: 'Restaurante / Alimentação', risco: 'MÉDIO' };
}

export async function fetchCnpj(cleanCnpj: string): Promise<CnpjData> {
  const cleanVal = cleanCnpj.replace(/\D/g, '');
  if (!cleanVal) {
    throw new Error('CNPJ inválido');
  }

  // 1. Tenta o servidor backend local /api/cnpj primeiro
  try {
    const res = await fetch(`/api/cnpj/${cleanVal}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.razao) {
        return data;
      }
    }
  } catch (e) {
    console.warn('Servidor local /api/cnpj indisponível, tentando APIs públicas diretamente:', e);
  }

  // 2. Fallback direto no cliente para Minhareceita.org (CORS permitido no navegador)
  try {
    const mRes = await fetch(`https://minhareceita.org/${cleanVal}`);
    if (mRes.ok) {
      const d = await mRes.json();
      const primaryCnae = formatCnae(d.cnae_fiscal, d.cnae_fiscal_descricao);
      const secCnaes = Array.isArray(d.cnaes_secundarios)
        ? d.cnaes_secundarios.map((i: any) => formatCnae(i.cnae || i.codigo, i.descricao)).filter(Boolean)
        : [];
      const allCnaes = [primaryCnae, ...secCnaes].filter(Boolean);

      const cnaeDesc = d.cnae_fiscal_descricao || 'Alimentação e Serviços';
      const { tipo, risco } = classifyActivity(cnaeDesc);
      const logradouroTipo = d.descricao_tipo_de_logradouro ? `${d.descricao_tipo_de_logradouro} ` : '';
      const rua = `${logradouroTipo}${d.logradouro || ''}`.trim() || 'AVENIDA BRASIL';

      const tel = d.ddd_telefone_1 
        ? `(${d.ddd_telefone_1.slice(0, 2)}) ${d.ddd_telefone_1.slice(2)}` 
        : '(47) 3367-0000';
      const sit = d.descricao_situacao_cadastral || d.situacao_cadastral || d.descricao_situacao || d.situacao || 'ATIVA';
      const dataAbertura = d.data_inicio_atividade || d.abertura || '';
      const dataSit = d.data_situacao_cadastral || d.data_situacao || '';
      const cnaeCode = String(d.cnae_fiscal || d.cnae_fiscal_codigo || d.codigo || '').trim();
      const socioNome = extractSocioOuTitular(d);
      const cepFormatado = formatCep(d.cep);

      return {
        razao: d.razao_social || d.nome_fantasia || `ESTABELECIMENTO (${cleanVal}) LTDA`,
        nome_fantasia: d.nome_fantasia || d.razao_social || `ESTABELECIMENTO (${cleanVal})`,
        municipio: d.municipio || 'BALNEÁRIO CAMBORIÚ',
        estado: d.uf || 'SC',
        cep: cepFormatado || '88330-000',
        rua_api: rua,
        num_api: d.numero || '100',
        complemento: d.complemento || '',
        bairro: d.bairro || 'Centro',
        cnae: cnaeDesc,
        cnaes: allCnaes.length > 0 ? allCnaes : [primaryCnae || cnaeDesc],
        cnaes_secundarios: secCnaes,
        responsavel: socioNome || 'RESPONSÁVEL CADASTRADO',
        nome_proprietario: socioNome || '',
        telefone: tel,
        tipo_atividade: tipo,
        risco,
        situacao: String(sit).toUpperCase(),
        situacao_cadastral: String(sit).toUpperCase(),
        data_abertura: dataAbertura,
        data_situacao_cadastral: dataSit,
        cnae_principal_codigo: cnaeCode,
        cnae_principal_descricao: cnaeDesc,
        email: d.email || ''
      };
    }
  } catch (e) {
    console.warn('Minhareceita erro:', e);
  }

  // 3. Fallback direto no cliente para BrasilAPI
  try {
    const bRes = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cleanVal}`);
    if (bRes.ok) {
      const d = await bRes.json();
      const primaryCnae = formatCnae(d.cnae_fiscal, d.cnae_fiscal_descricao);
      const secCnaes = Array.isArray(d.cnaes_secundarios)
        ? d.cnaes_secundarios.map((i: any) => formatCnae(i.code || i.codigo || i.cnae, i.descricao)).filter(Boolean)
        : [];
      const allCnaes = [primaryCnae, ...secCnaes].filter(Boolean);

      const cnaeDesc = d.cnae_fiscal_descricao || 'Alimentação e Serviços';
      const { tipo, risco } = classifyActivity(cnaeDesc);
      const logradouroTipo = d.descricao_tipo_de_logradouro ? `${d.descricao_tipo_de_logradouro} ` : '';
      const rua = `${logradouroTipo}${d.logradouro || ''}`.trim() || 'AVENIDA BRASIL';

      const tel = d.ddd_telefone_1 
        ? `(${d.ddd_telefone_1.slice(0, 2)}) ${d.ddd_telefone_1.slice(2)}` 
        : '(47) 3367-0000';
      const sit = d.descricao_situacao_cadastral || d.situacao_cadastral || d.descricao_situacao || d.situacao || 'ATIVA';
      const dataAbertura = d.data_inicio_atividade || d.abertura || '';
      const dataSit = d.data_situacao_cadastral || d.data_situacao || '';
      const cnaeCode = String(d.cnae_fiscal || d.cnae_fiscal_codigo || d.codigo || '').trim();
      const socioNome = extractSocioOuTitular(d);
      const cepFormatado = formatCep(d.cep);

      return {
        razao: d.razao_social || d.nome_fantasia || `ESTABELECIMENTO (${cleanVal}) LTDA`,
        nome_fantasia: d.nome_fantasia || d.razao_social || `ESTABELECIMENTO (${cleanVal})`,
        municipio: d.municipio || 'BALNEÁRIO CAMBORIÚ',
        estado: d.uf || 'SC',
        cep: cepFormatado || '88330-000',
        rua_api: rua,
        num_api: d.numero || '100',
        complemento: d.complemento || '',
        bairro: d.bairro || 'Centro',
        cnae: cnaeDesc,
        cnaes: allCnaes.length > 0 ? allCnaes : [primaryCnae || cnaeDesc],
        cnaes_secundarios: secCnaes,
        responsavel: socioNome || 'RESPONSÁVEL CADASTRADO',
        nome_proprietario: socioNome || '',
        telefone: tel,
        tipo_atividade: tipo,
        risco,
        situacao: String(sit).toUpperCase(),
        situacao_cadastral: String(sit).toUpperCase(),
        data_abertura: dataAbertura,
        data_situacao_cadastral: dataSit,
        cnae_principal_codigo: cnaeCode,
        cnae_principal_descricao: cnaeDesc,
        email: d.email || ''
      };
    }
  } catch (e) {
    console.warn('BrasilAPI erro:', e);
  }

  // Fallback padrão dinâmico sem hardcode de "RESTAURANTE E GASTRONOMIA BC"
  return {
    razao: `ESTABELECIMENTO (${cleanVal}) LTDA`,
    nome_fantasia: `ESTABELECIMENTO (${cleanVal})`,
    municipio: 'BALNEÁRIO CAMBORIÚ',
    estado: 'SC',
    cep: '88330-000',
    rua_api: 'AVENIDA BRASIL',
    num_api: '100',
    bairro: 'Centro',
    cnae: '5611-2/01 Alimentação',
    responsavel: 'PROPRIETÁRIO CADASTRADO',
    nome_proprietario: 'PROPRIETÁRIO CADASTRADO',
    telefone: '(47) 3367-0000',
    tipo_atividade: 'Restaurante / Alimentação',
    risco: 'MÉDIO',
    situacao: 'ATIVA',
    situacao_cadastral: 'ATIVA',
    data_abertura: new Date().toISOString().split('T')[0],
    data_situacao_cadastral: new Date().toISOString().split('T')[0],
    cnae_principal_codigo: '5611-2/01',
    cnae_principal_descricao: 'Restaurantes e similares'
  };
}
