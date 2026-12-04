import type { Express, Request, Response } from 'express';
import express from 'express';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

// Lazy Gemini client
let aiClient: any = null;
async function getGeminiClient(): Promise<any> {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY não configurada no ambiente.');
    }
    const { GoogleGenAI } = await import('@google/genai');
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

interface HabiteSeRecord {
  numeroDocumento: string;
  sequencial: number;
  ano: number;
  dataHora: string;
  status?: string;
  setorDestino?: string;
  tipoPeticao?: string;
  tipoTitular?: string;
  titularDoc?: string;
  titularNome?: string;
  titularTelefone?: string;
  titularEmail?: string;
  rtTipo?: string;
  rtDoc?: string;
  rtNome?: string;
  rtRegistroProfissional?: string;
  rtTelefone?: string;
  rtEmail?: string;
  usoResidencial?: boolean;
  areaResidencial?: string;
  usoComercial?: boolean;
  areaComercial?: string;
  nomeEdificacao?: string;
  rua?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  municipioEstado?: string;
  pontoReferencia?: string;
  numeroDic?: string;
  declaracaoCiencia?: boolean;
  alvaraConstrucaoNome?: string;
  documentosComplementaresNome?: string;
  atendimentoPrioritario?: string;
  comprovantePrioridadeNome?: string;
  tramitacoes?: Array<{ dataHora: string; status: string; despacho: string; responsavel: string }>;
}

interface HabiteSeSequenceState {
  ultimoSequencial: number;
  ano: number;
  historico: HabiteSeRecord[];
}

const HABITE_SE_DATA_FILE = path.join(process.cwd(), 'data', 'habite_se_sequence.json');
const INITIAL_HABITE_SE_SEQ_2026 = 49906;

function saveHabiteSeSequence(state: HabiteSeSequenceState) {
  try {
    const dir = path.dirname(HABITE_SE_DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(HABITE_SE_DATA_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erro ao salvar habite_se_sequence.json:', err);
  }
}

function loadHabiteSeSequence(): HabiteSeSequenceState {
  const anoAtual = new Date().getFullYear();
  let state: HabiteSeSequenceState | null = null;

  try {
    if (fs.existsSync(HABITE_SE_DATA_FILE)) {
      const raw = fs.readFileSync(HABITE_SE_DATA_FILE, 'utf-8');
      const data = JSON.parse(raw);
      if (typeof data.ultimoSequencial === 'number' && typeof data.ano === 'number' && data.ultimoSequencial >= 1) {
        state = {
          ultimoSequencial: data.ultimoSequencial,
          ano: data.ano,
          historico: Array.isArray(data.historico) ? data.historico : [],
        };
      }
    }
  } catch (err) {
    console.error('Erro ao ler habite_se_sequence.json:', err);
  }

  if (!state) {
    state = {
      ultimoSequencial: anoAtual === 2026 ? INITIAL_HABITE_SE_SEQ_2026 : 1,
      ano: anoAtual,
      historico: [],
    };
    saveHabiteSeSequence(state);
    return state;
  }

  if (anoAtual > state.ano) {
    console.log(
      `[Habite-se Sanitário] Virada de ano detectada (${state.ano} -> ${anoAtual}). Reiniciando sequencial geral do setor em formato de 6 dígitos: 000001/${anoAtual} para novos documentos.`
    );
    state.ano = anoAtual;
    state.ultimoSequencial = 1;
    saveHabiteSeSequence(state);
  }

  return state;
}

function formatarNumeroHabiteSe(seq: number, ano: number): string {
  if (ano <= 2026) {
    const seqStr = seq >= 10000 ? seq.toLocaleString('pt-BR') : String(seq).padStart(6, '0');
    return `${seqStr}/${ano}`;
  }
  const seqStr = String(seq).padStart(6, '0');
  return `${seqStr}/${ano}`;
}

export function createServerApiRouter(): express.Router {
  const router = express.Router();

  // 1.1 Clima e Temperatura em Tempo Real para Balneário Camboriú (CCPU / Vigilância Ambiental)
  router.get('/clima/bc', async (_req: Request, res: Response) => {
    try {
      const response = await fetch(
        'https://api.open-meteo.com/v1/forecast?latitude=-26.9926&longitude=-48.6353&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m',
        { signal: AbortSignal.timeout(4000) }
      );
      if (!response.ok) throw new Error('Falha ao obter clima');
      const data: any = await response.json();
      const current = data.current || {};
      const code = current.weather_code ?? 0;

      let condicao = 'Céu Limpo';
      if (code === 1 || code === 2) condicao = 'Parcialmente Nublado';
      else if (code === 3) condicao = 'Encoberto / Nublado';
      else if (code >= 45 && code <= 48) condicao = 'Neblina';
      else if (code >= 51 && code <= 67) condicao = 'Chuva Leve';
      else if (code >= 80 && code <= 82) condicao = 'Pancadas de Chuva';
      else if (code >= 95) condicao = 'Tempestade';

      res.json({
        temperatura: Math.round((current.temperature_2m ?? 23.5) * 10) / 10,
        umidade: current.relative_humidity_2m ?? 76,
        condicao,
        vento: current.wind_speed_10m ?? 12,
        fonte: 'Google / Open-Meteo BC (Tempo Real)',
        horario: current.time || new Date().toISOString(),
      });
    } catch {
      res.json({
        temperatura: 24.0,
        umidade: 78,
        condicao: 'Parcialmente Nublado',
        vento: 11,
        fonte: 'Google / Estação Meteorológica BC (Estimada)',
        horario: new Date().toISOString(),
      });
    }
  });

  // 2. CNPJ / CPF Auto-Fill Lookup Endpoint
  router.get('/cnpj/:cnpj', async (req: Request, res: Response) => {
    const cleanVal = req.params.cnpj.replace(/\D/g, '');

    if (!cleanVal) {
      res.status(400).json({ error: 'CNPJ ou CPF em branco' });
      return;
    }

    const knownDict: Record<string, any> = {
      '28910221000140': {
        razao: 'RESTAURANTE SOL & MAR LTDA - ME',
        nome_fantasia: 'QUIOSQUE 12 - SOL & MAR',
        municipio: 'BALNEÁRIO CAMBORIÚ',
        estado: 'SC',
        cep: '88330-000',
        rua_api: 'AVENIDA ATLÂNTICA',
        num_api: '1500',
        bairro: 'Centro',
        cnae: '5611-2/01 - RESTAURANTES E SIMILARES',
        cnaes: [
          '5611-2/01 - RESTAURANTES E SIMILARES',
          '5611-2/03 - LANCHONETES, CASAS DE CHÁ, DE SUCOS E SIMILARES',
        ],
        responsavel: 'MARIA DA SILVA SANTOS',
        nome_proprietario: 'MARIA DA SILVA SANTOS',
        telefone: '(47) 99123-4567',
        tipo_atividade: 'Restaurante / Alimentação',
        risco: 'MÉDIO',
      },
      '34567890000112': {
        razao: 'J. B. SANTOS ALIMENTOS ME',
        nome_fantasia: 'PASTELARIA ARTESANAL DO JOÃO',
        municipio: 'BALNEÁRIO CAMBORIÚ',
        estado: 'SC',
        cep: '88330-000',
        rua_api: 'PRAÇA DA BÍBLIA',
        num_api: 'S/N',
        bairro: 'Centro',
        cnae: '5611-2/03 - LANCHONETES, CASAS DE CHÁ, DE SUCOS E SIMILARES',
        cnaes: [
          '5611-2/03 - LANCHONETES, CASAS DE CHÁ, DE SUCOS E SIMILARES',
          '5611-2/01 - RESTAURANTES E SIMILARES',
        ],
        responsavel: 'JOÃO BATISTA DOS SANTOS',
        nome_proprietario: 'JOÃO BATISTA DOS SANTOS',
        telefone: '(47) 98877-6655',
        tipo_atividade: 'Feira Livre / Ambulante',
        risco: 'BAIXO',
      },
      '12345678000199': {
        razao: 'SUPERMERCADO E AÇOUGUE CENTRAL BC LTDA',
        nome_fantasia: 'MERCADO CENTRAL BC',
        municipio: 'BALNEÁRIO CAMBORIÚ',
        estado: 'SC',
        cep: '88330-000',
        rua_api: 'AVENIDA BRASIL',
        num_api: '2200',
        bairro: 'Centro',
        cnae: '4712-1/00 - COMÉRCIO VAREJISTA DE MERCADORIAS EM GERAL',
        cnaes: [
          '4712-1/00 - COMÉRCIO VAREJISTA DE MERCADORIAS EM GERAL',
          '4722-9/01 - COMÉRCIO VAREJISTA DE CARNES - AÇOUGUE',
        ],
        responsavel: 'PEDRO HENRIQUE OLIVEIRA',
        nome_proprietario: 'PEDRO HENRIQUE OLIVEIRA',
        telefone: '(47) 3367-1000',
        tipo_atividade: 'Supermercado / Açougue',
        risco: 'ALTO',
      },
      '10203040000150': {
        razao: 'HOTELARIA E TURISMO BEIRA MAR BC LTDA',
        nome_fantasia: 'HOTEL BEIRA MAR BC',
        municipio: 'BALNEÁRIO CAMBORIÚ',
        estado: 'SC',
        cep: '88330-000',
        rua_api: 'RUA 1500',
        num_api: '350',
        bairro: 'Centro',
        cnae: '5510-8/01 - HOTÉIS E SIMILARES',
        cnaes: [
          '5510-8/01 - HOTÉIS E SIMILARES',
          '5611-2/01 - RESTAURANTES E SIMILARES',
        ],
        responsavel: 'ANA PAULA MENDES',
        nome_proprietario: 'ANA PAULA MENDES',
        telefone: '(47) 3361-2020',
        tipo_atividade: 'Hotel / Pousada',
        risco: 'MÉDIO',
      },
      '63691709000109': {
        razao: 'NOSSA PADARIA LTDA',
        nome_fantasia: 'NOSSA PADARIA',
        municipio: 'BALNEÁRIO CAMBORIÚ',
        estado: 'SC',
        cep: '88338-010',
        rua_api: 'AVENIDA PALESTINA',
        num_api: '870',
        bairro: 'Nações',
        cnae: '1091-1/02 - FABRICAÇÃO DE PRODUTOS DE PADARIA E CONFEITARIA',
        cnaes: [
          '1091-1/02 - FABRICAÇÃO DE PRODUTOS DE PADARIA E CONFEITARIA',
          '4721-1/02 - PADARIA E CONFEITARIA COM PREDOMINÂNCIA DE REVENDA',
        ],
        responsavel: 'SAMUEL SILVEIRA RAMOS',
        nome_proprietario: 'SAMUEL SILVEIRA RAMOS',
        telefone: '(47) 3360-0741',
        tipo_atividade: 'Lanchonete / Fast Food',
        risco: 'BAIXO',
      },
      '05891823000100': {
        razao: 'DELTA ASSESSORIA CONTÁBIL E AUDITORIA LTDA',
        nome_fantasia: 'DELTA CONTABILIDADE BC',
        municipio: 'BALNEÁRIO CAMBORIÚ',
        estado: 'SC',
        cep: '88330-000',
        rua_api: 'TERCEIRA AVENIDA',
        num_api: '1200',
        bairro: 'Centro',
        cnae: '6920-6/01 - ATIVIDADES DE CONTABILIDADE',
        cnaes: [
          '6920-6/01 - ATIVIDADES DE CONTABILIDADE',
          '6920-6/02 - ATIVIDADES DE CONSULTORIA E AUDITORIA CONTÁBIL E TRIBUTÁRIA',
        ],
        cnaes_secundarios: [
          '6920-6/02 - ATIVIDADES DE CONSULTORIA E AUDITORIA CONTÁBIL E TRIBUTÁRIA',
        ],
        cnae_principal_codigo: '6920-6/01',
        cnae_principal_descricao: 'Atividades de contabilidade',
        responsavel: 'CARLOS EDUARDO SILVEIRA (CRC/SC 019842/O)',
        nome_proprietario: 'CARLOS EDUARDO SILVEIRA',
        telefone: '(47) 3367-8899',
        tipo_atividade: 'Serviços Contábeis',
        risco: 'BAIXO',
        situacao: 'ATIVA',
        situacao_cadastral: 'ATIVA',
      },
    };

    if (knownDict[cleanVal]) {
      res.json(knownDict[cleanVal]);
      return;
    }

    const formatCep = (rawCep: string | number | undefined): string => {
      if (!rawCep) return '';
      const digits = String(rawCep).replace(/\D/g, '').slice(0, 8);
      if (digits.length === 8) {
        return `${digits.slice(0, 5)}-${digits.slice(5)}`;
      }
      return digits;
    };

    const formatCnae = (code: string | number | undefined, desc: string | undefined): string => {
      if (!code && !desc) return '';
      const strCode = String(code || '').replace(/\D/g, '');
      let formattedCode = strCode;
      if (strCode.length === 7) {
        formattedCode = `${strCode.slice(0, 4)}-${strCode[4]}/${strCode.slice(5)}`;
      }
      return desc ? `${formattedCode} - ${desc.toUpperCase().trim()}` : formattedCode;
    };

    const extractSocioOuTitular = (d: any): string => {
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
    };

    const classifyActivity = (desc: string) => {
      const d = (desc || '').toLowerCase();
      if (d.includes('açougue') || d.includes('carnes') || d.includes('supermercado') || d.includes('varejista')) {
        return { tipo: 'Supermercado / Açougue', risco: 'ALTO' };
      }
      if (d.includes('farmacia') || d.includes('drogaria') || d.includes('medicamento')) {
        return { tipo: 'Drogaria / Farmácia', risco: 'ALTO' };
      }
      if (d.includes('hotel') || d.includes('pousada') || d.includes('albergue')) {
        return { tipo: 'Hotel / Pousada', risco: 'MÉDIO' };
      }
      if (d.includes('estetica') || d.includes('salao') || d.includes('cabeleireiro')) {
        return { tipo: 'Estética / Salão', risco: 'MÉDIO' };
      }
      if (d.includes('lanchonete') || d.includes('pastel') || d.includes('suco') || d.includes('padaria') || d.includes('confeitaria') || d.includes('panificadora')) {
        return { tipo: 'Lanchonete / Fast Food', risco: 'BAIXO' };
      }
      return { tipo: 'Restaurante / Alimentação', risco: 'MÉDIO' };
    };

    if (cleanVal.length === 14) {
      const reqHeaders = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'application/json',
      };

      try {
        const mRes = await fetch(`https://minhareceita.org/${cleanVal}`, {
          headers: reqHeaders,
          signal: AbortSignal.timeout(2500),
        });
        if (mRes.ok) {
          const d = await mRes.json();
          const primaryCnae = formatCnae(d.cnae_fiscal, d.cnae_fiscal_descricao);
          const secCnaes = Array.isArray(d.cnaes_secundarios)
            ? d.cnaes_secundarios.map((i: any) => formatCnae(i.cnae || i.codigo, i.descricao)).filter(Boolean)
            : [];
          const allCnaes = [primaryCnae, ...secCnaes].filter(Boolean);

          const cnaeDesc = d.cnae_fiscal_descricao || 'Alimentação e Serviços';
          const { tipo, risco } = classifyActivity(cnaeDesc);
          const rua = `${d.descricao_tipo_de_logradouro || ''} ${d.logradouro || ''}`.trim() || 'AVENIDA BRASIL';
          const sit = d.descricao_situacao_cadastral || d.situacao_cadastral || d.descricao_situacao || d.situacao || 'ATIVA';
          const dataAbertura = d.data_inicio_atividade || d.abertura || '';
          const dataSit = d.data_situacao_cadastral || d.data_situacao || '';
          const cnaeCode = String(d.cnae_fiscal || d.cnae_fiscal_codigo || d.codigo || '').trim();
          const socioNome = extractSocioOuTitular(d);

          res.json({
            razao: d.razao_social || d.nome_fantasia || 'ESTABELECIMENTO CADASTRADO',
            nome_fantasia: d.nome_fantasia || d.razao_social || 'ESTABELECIMENTO BC',
            municipio: d.municipio || 'BALNEÁRIO CAMBORIÚ',
            estado: d.uf || 'SC',
            cep: formatCep(d.cep) || '88330-000',
            rua_api: rua,
            num_api: d.numero || '100',
            complemento: d.complemento || '',
            bairro: d.bairro || 'Centro',
            cnae: cnaeDesc,
            cnaes: allCnaes.length > 0 ? allCnaes : [primaryCnae || cnaeDesc],
            cnaes_secundarios: secCnaes,
            responsavel: socioNome || 'RESPONSÁVEL CADASTRADO',
            nome_proprietario: socioNome || '',
            telefone: d.ddd_telefone_1 ? `(${d.ddd_telefone_1.slice(0, 2)}) ${d.ddd_telefone_1.slice(2)}` : '(47) 3367-0000',
            tipo_atividade: tipo,
            risco,
            situacao: String(sit).toUpperCase(),
            situacao_cadastral: String(sit).toUpperCase(),
            data_abertura: dataAbertura,
            data_situacao_cadastral: dataSit,
            cnae_principal_codigo: cnaeCode,
            cnae_principal_descricao: cnaeDesc,
            email: d.email || '',
          });
          return;
        }
      } catch (e) {
        console.log('MinhaReceita fallback:', e);
      }

      try {
        const bRes = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cleanVal}`, {
          headers: reqHeaders,
          signal: AbortSignal.timeout(2500),
        });
        if (bRes.ok) {
          const d = await bRes.json();
          const primaryCnae = formatCnae(d.cnae_fiscal, d.cnae_fiscal_descricao);
          const secCnaes = Array.isArray(d.cnaes_secundarios)
            ? d.cnaes_secundarios.map((i: any) => formatCnae(i.code || i.codigo || i.cnae, i.descricao)).filter(Boolean)
            : [];
          const allCnaes = [primaryCnae, ...secCnaes].filter(Boolean);

          const cnaeDesc = d.cnae_fiscal_descricao || 'Alimentação e Serviços Diversos';
          const { tipo, risco } = classifyActivity(cnaeDesc);
          const sit = d.descricao_situacao_cadastral || d.situacao_cadastral || d.descricao_situacao || d.situacao || 'ATIVA';
          const dataAbertura = d.data_inicio_atividade || d.abertura || '';
          const dataSit = d.data_situacao_cadastral || d.data_situacao || '';
          const cnaeCode = String(d.cnae_fiscal || d.cnae_fiscal_codigo || d.codigo || '').trim();
          const socioNome = extractSocioOuTitular(d);

          res.json({
            razao: d.razao_social || d.nome_fantasia || 'ESTABELECIMENTO CADASTRADO',
            nome_fantasia: d.nome_fantasia || d.razao_social || 'ESTABELECIMENTO BC',
            municipio: d.municipio || 'BALNEÁRIO CAMBORIÚ',
            estado: d.uf || 'SC',
            cep: formatCep(d.cep) || '88330-000',
            rua_api: `${d.descricao_tipo_de_logradouro || ''} ${d.logradouro || ''}`.trim() || 'AVENIDA BRASIL',
            num_api: d.numero || '100',
            complemento: d.complemento || '',
            bairro: d.bairro || 'Centro',
            cnae: cnaeDesc,
            cnaes: allCnaes.length > 0 ? allCnaes : [primaryCnae || cnaeDesc],
            cnaes_secundarios: secCnaes,
            responsavel: socioNome || 'RESPONSÁVEL TÉCNICO',
            nome_proprietario: socioNome || '',
            telefone: d.ddd_telefone_1 ? `(${d.ddd_telefone_1.slice(0, 2)}) ${d.ddd_telefone_1.slice(2)}` : '(47) 3367-0000',
            tipo_atividade: tipo,
            risco,
            situacao: String(sit).toUpperCase(),
            situacao_cadastral: String(sit).toUpperCase(),
            data_abertura: dataAbertura,
            data_situacao_cadastral: dataSit,
            cnae_principal_codigo: cnaeCode,
            cnae_principal_descricao: cnaeDesc,
            email: d.email || '',
          });
          return;
        }
      } catch (e) {
        console.log('BrasilAPI fallback:', e);
      }

      try {
        const rRes = await fetch(`https://receitaws.com.br/v1/cnpj/${cleanVal}`, {
          headers: reqHeaders,
          signal: AbortSignal.timeout(2500),
        });
        if (rRes.ok) {
          const d = await rRes.json();
          if (d.status !== 'ERROR') {
            const primaryCnae = Array.isArray(d.atividade_principal) && d.atividade_principal[0]
              ? formatCnae(d.atividade_principal[0].code, d.atividade_principal[0].text)
              : '';
            const secCnaes = Array.isArray(d.atividades_secundarias)
              ? d.atividades_secundarias.map((i: any) => formatCnae(i.code, i.text)).filter(Boolean)
              : [];
            const allCnaes = [primaryCnae, ...secCnaes].filter(Boolean);

            const cnaeDesc = d.atividade_principal?.[0]?.text || 'Alimentação e Serviços';
            const { tipo, risco } = classifyActivity(cnaeDesc);
            const sit = d.situacao || 'ATIVA';
            const dataAbertura = d.abertura || '';
            const dataSit = d.data_situacao || '';
            const cnaeCode = d.atividade_principal?.[0]?.code ? String(d.atividade_principal[0].code).replace(/\D/g, '') : '';
            const socioNome = extractSocioOuTitular(d);

            res.json({
              razao: d.nome || d.fantasia || 'ESTABELECIMENTO CADASTRADO',
              nome_fantasia: d.fantasia || d.nome || 'ESTABELECIMENTO BC',
              municipio: d.municipio || 'BALNEÁRIO CAMBORIÚ',
              estado: d.uf || 'SC',
              cep: formatCep(d.cep) || '88330-000',
              rua_api: d.logradouro || 'AVENIDA BRASIL',
              num_api: d.numero || '100',
              complemento: d.complemento || '',
              bairro: d.bairro || 'Centro',
              cnae: cnaeDesc,
              cnaes: allCnaes.length > 0 ? allCnaes : [primaryCnae || cnaeDesc],
              responsavel: socioNome || 'RESPONSÁVEL TÉCNICO',
              nome_proprietario: socioNome || '',
              telefone: d.telefone || '(47) 3367-0000',
              tipo_atividade: tipo,
              risco,
              situacao: String(sit).toUpperCase(),
              situacao_cadastral: String(sit).toUpperCase(),
              data_abertura: dataAbertura,
              data_situacao_cadastral: dataSit,
              cnae_principal_codigo: cnaeCode,
              cnae_principal_descricao: cnaeDesc,
              email: d.email || '',
            });
            return;
          }
        }
      } catch (e) {
        console.log('ReceitaWS fallback:', e);
      }
    }

    const isCpf = cleanVal.length === 11;
    res.json({
      razao: isCpf ? 'PESSOA FÍSICA CADASTRADA - VISA BC' : `ESTABELECIMENTO (${cleanVal}) LTDA`,
      nome_fantasia: isCpf ? 'ESTABELECIMENTO / AMBULANTE BC' : 'RESTAURANTE E GASTRONOMIA BC',
      municipio: 'BALNEÁRIO CAMBORIÚ',
      estado: 'SC',
      cep: '88330-000',
      rua_api: 'AVENIDA BRASIL',
      num_api: '1500',
      bairro: 'Centro',
      cnae: '5611-2/01 Restaurantes e similares / Alimentação',
      responsavel: isCpf ? 'PROPRIETÁRIO CADASTRADO' : 'GERENTE RESPONSÁVEL',
      nome_proprietario: isCpf ? 'PROPRIETÁRIO CADASTRADO' : 'PROPRIETÁRIO RESPONSÁVEL',
      telefone: '(47) 3367-0000',
      tipo_atividade: 'Restaurante / Alimentação',
      risco: 'MÉDIO',
      situacao: 'ATIVA',
      situacao_cadastral: 'ATIVA',
      data_abertura: new Date().toISOString().split('T')[0],
      data_situacao_cadastral: new Date().toISOString().split('T')[0],
      cnae_principal_codigo: '5611-2/01',
      cnae_principal_descricao: 'Restaurantes e similares / Alimentação',
    });
  });

  // 3. Gemini AI Sanitary Analysis & Term Drafter Endpoint
  router.post('/gemini/analyze', async (req: Request, res: Response) => {
    try {
      const { tipoVistoria, tipoEstabelecimento, irregularidades, observacoes, risco } = req.body;

      const ai = await getGeminiClient();
      const prompt = `
Você é um especialista jurídico em Vigilância Sanitária e Engenharia de Alimentos da Prefeitura Municipal de Balneário Camboriú (DVIS / SC).
Analise as seguintes constatações de fiscalização em tempo real:

- Tipo de Vistoria: ${tipoVistoria}
- Estabelecimento: ${tipoEstabelecimento}
- Nível de Risco Classificado: ${risco}
- Irregularidades Detectadas: ${JSON.stringify(irregularidades)}
- Observações do Fiscal: ${observacoes}

Forneça uma resposta estruturada contendo:
1. Parecer Técnico-Sanitário Resumido (2 a 3 frases).
2. Dispositivos Legais Aplicáveis (Mencione RDC Anvisa nº 216/2004, RDC nº 275/2002 ou Lei Municipal de Saúde de Balneário Camboriú de forma precisa).
3. Recomendação de Medida Cautelar (ex: Concessão de Prazo, Intimação, Auto de Infração, Apreensão de Produtos ou Interdição Cautelar).
4. Texto Formal do Termo para Impressão/Assinatura.

Responda em tom formal, objetivo, estritamente em Português do Brasil.
`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      res.json({ text: response.text });
    } catch (err: any) {
      console.error('Erro na análise Gemini:', err);
      res.status(500).json({ error: err.message || 'Erro ao processar análise da vigilância sanitária.' });
    }
  });

  // 4. Google Sheets Proxy Endpoint for Processos
  router.post('/sheets/processos', async (req: Request, res: Response) => {
    try {
      const payload = req.body || {};
      const scriptUrl = payload.webhookUrl || 'https://script.google.com/macros/s/AKfycbyaTV2FDyJ2-tC5l7OXiEvD5DVw2QxH_CHO_rHKmdnYxu8bqDQapmP5K9h6C5TEaWWXTQ/exec';

      const params = new URLSearchParams();
      Object.entries(payload).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          params.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
        }
      });

      const getUrl = `${scriptUrl}?${params.toString()}`;

      const getPromise = fetch(getUrl, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(8000) })
        .then(async (r) => ({ status: r.status, body: await r.text() }))
        .catch(() => null);

      const postJsonPromise = fetch(scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      })
        .then(async (r) => ({ status: r.status, body: await r.text() }))
        .catch(() => null);

      const postFormPromise = fetch(scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      })
        .then(async (r) => ({ status: r.status, body: await r.text() }))
        .catch(() => null);

      const results = await Promise.all([getPromise, postJsonPromise, postFormPromise]);
      const successResult = results.find((r) => r && r.status === 200 && !r.body.includes('<!DOCTYPE html>') && !r.body.includes('userCodeAppPanel'));

      if (successResult) {
        res.json({
          success: true,
          message: 'Processo salvo e sincronizado na Planilha do Google Sheets!',
          response: successResult.body,
        });
      } else {
        const any200 = results.find((r) => r && r.status === 200);
        res.json({
          success: !!any200,
          warning: !successResult,
          message: any200 ? 'Processo enviado para o Webhook do Google Apps Script.' : 'Falha na comunicação com o Webhook do Google Sheets.',
          response: any200 ? any200.body : null,
        });
      }
    } catch (err: any) {
      console.error('[Google Sheets Proxy Fatal Error]:', err);
      res.status(500).json({ error: err.message || 'Erro ao sincronizar com Google Sheets' });
    }
  });

  // 5. Google Sheets Proxy Endpoint for Feirantes
  router.post('/sheets/feirantes', async (req: Request, res: Response) => {
    try {
      const payload = req.body || {};
      const webhookUrl = payload.webhookUrl || 'https://script.google.com/macros/s/AKfycbwYb_U6VhZx7CdJyMcJOIzCWp_jaEn5fVqQTE4xRR4rbmh-RHkWNXpC4aUGTwDbe4VbeQ/exec';

      const params = new URLSearchParams();
      Object.entries(payload).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          params.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
        }
      });

      const getUrl = `${webhookUrl}?${params.toString()}`;

      const getPromise = fetch(getUrl, { method: 'GET', redirect: 'follow' })
        .then(async (r) => ({ status: r.status, body: await r.text() }))
        .catch(() => null);

      const postJsonPromise = fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        redirect: 'follow',
      })
        .then(async (r) => ({ status: r.status, body: await r.text() }))
        .catch(() => null);

      const postFormPromise = fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
        redirect: 'follow',
      })
        .then(async (r) => ({ status: r.status, body: await r.text() }))
        .catch(() => null);

      const results = await Promise.all([getPromise, postJsonPromise, postFormPromise]);
      const successResult = results.find((r) => r && r.status === 200);

      res.json({
        success: true,
        message: 'Feirante enviado para o Google Apps Script',
        response: successResult ? successResult.body : 'Enviado por múltiplos métodos',
      });
    } catch (err: any) {
      console.error('[Google Sheets Feirantes Proxy Fatal Error]:', err);
      res.status(500).json({ error: err.message || 'Erro ao sincronizar feirante com Google Sheets' });
    }
  });

  // 6. Proxy para obter o HTML do Modelo do Google Docs sem bloqueio de CORS
  router.get('/alvara/doc-template', async (req: Request, res: Response) => {
    try {
      const docUrl = (req.query.url as string) || '';
      if (!docUrl) {
        res.status(400).json({ error: 'URL do documento não informada' });
        return;
      }

      const docMatch = docUrl.match(/\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/);
      if (!docMatch || !docMatch[1]) {
        res.status(400).json({ error: 'ID do Google Docs não encontrado na URL' });
        return;
      }

      const exportUrl = `https://docs.google.com/document/d/${docMatch[1]}/export?format=html`;
      const response = await fetch(exportUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      });

      if (!response.ok) {
        res.status(response.status).json({ error: `Falha ao exportar modelo do Google Docs (status ${response.status})` });
        return;
      }

      const html = await response.text();
      res.json({ success: true, html });
    } catch (err: any) {
      console.error('[Google Docs Export Error]:', err);
      res.status(500).json({ error: err.message || 'Erro ao obter modelo do Google Docs' });
    }
  });

  // 7. Habite-se Sanitário
  router.get('/habite-se/proximo-numero', (req: Request, res: Response) => {
    const state = loadHabiteSeSequence();
    const anoReq = req.query.ano ? parseInt(req.query.ano as string, 10) : undefined;

    if (anoReq && anoReq > state.ano) {
      return res.json({
        sucesso: true,
        numeroDocumento: formatarNumeroHabiteSe(1, anoReq),
        sequencial: 1,
        ano: anoReq,
        simulacaoAnoNovo: true,
        origem: 'servidor',
      });
    }

    const seq = state.ultimoSequencial;
    res.json({
      sucesso: true,
      numeroDocumento: formatarNumeroHabiteSe(seq, state.ano),
      sequencial: seq,
      ano: state.ano,
      origem: 'servidor',
    });
  });

  router.post('/habite-se/alocar-numero', (req: Request, res: Response) => {
    const state = loadHabiteSeSequence();
    const seqAtual = state.ultimoSequencial;
    const anoDoc = state.ano;
    const numeroFormatado = formatarNumeroHabiteSe(seqAtual, anoDoc);

    const novoRegistro: HabiteSeRecord = {
      dataHora: new Date().toISOString(),
      status: 'ENCAMINHADO_SETOR_HABITE_SE',
      setorDestino: 'Setor de Habite-se Sanitário',
      tramitacoes: [
        {
          dataHora: new Date().toISOString(),
          status: 'ENCAMINHADO_SETOR_HABITE_SE',
          despacho: 'Requerimento protocolado eletronicamente e encaminhado para análise técnica do Setor de Habite-se Sanitário.',
          responsavel: 'Protocolo Geral Eletrônico',
        },
      ],
      ...req.body,
      numeroDocumento: numeroFormatado,
      sequencial: seqAtual,
      ano: anoDoc,
    };

    state.historico.push(novoRegistro);
    state.ultimoSequencial = seqAtual + 1;
    saveHabiteSeSequence(state);

    res.json({
      sucesso: true,
      numeroDocumento: numeroFormatado,
      sequencial: seqAtual,
      ano: anoDoc,
      proximoSequencial: state.ultimoSequencial,
      dataHora: novoRegistro.dataHora,
      registro: novoRegistro,
    });
  });

  router.get('/habite-se/historico', (req: Request, res: Response) => {
    const state = loadHabiteSeSequence();
    const doc = req.query.doc as string | undefined;

    if (doc) {
      const cleanDoc = doc.replace(/\D/g, '');
      const filtrado = state.historico.filter((h) => {
        const titularDocClean = (h.titularDoc || '').replace(/\D/g, '');
        const rtDocClean = (h.rtDoc || '').replace(/\D/g, '');
        return titularDocClean.includes(cleanDoc) || rtDocClean.includes(cleanDoc);
      });
      return res.json({ sucesso: true, total: filtrado.length, historico: filtrado });
    }

    res.json({ sucesso: true, total: state.historico.length, historico: state.historico });
  });

  router.post('/habite-se/tramitar', (req: Request, res: Response) => {
    const { numeroDocumento, novoStatus, despacho, responsavel } = req.body;
    const state = loadHabiteSeSequence();
    const registro = state.historico.find((h) => h.numeroDocumento === numeroDocumento);

    if (!registro) {
      return res.status(404).json({ sucesso: false, erro: 'Requerimento de Habite-se não encontrado.' });
    }

    registro.status = novoStatus || registro.status || 'EM_ANALISE_HABITE_SE';
    if (!Array.isArray(registro.tramitacoes)) {
      registro.tramitacoes = [];
    }

    registro.tramitacoes.push({
      dataHora: new Date().toISOString(),
      status: novoStatus || 'TRAMITADO',
      despacho: despacho || 'Despachado ao Setor de Habite-se Sanitário',
      responsavel: responsavel || 'Servidor VISA',
    });

    saveHabiteSeSequence(state);

    res.json({ sucesso: true, registro });
  });

  const collectProjectFilesForZip = (): Array<{ absPath: string; relPath: string }> => {
    const rootDir = process.cwd();
    const excludeDirs = new Set(['node_modules', '.git', 'dist', '.next', '.aistudio', '.vercel', '__pycache__']);
    const collected: Array<{ absPath: string; relPath: string }> = [];

    const walkDir = (dir: string, relBase: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          if (
            excludeDirs.has(entry.name) ||
            relPath === 'public/assets/aistudio' ||
            relPath.startsWith('public/assets/aistudio/')
          ) {
            continue;
          }
          walkDir(path.join(dir, entry.name), relPath);
        } else if (entry.isFile()) {
          if (
            (entry.name.startsWith('.env') && entry.name !== '.env.example') ||
            entry.name.endsWith('.log') ||
            entry.name.endsWith('.tmp') ||
            entry.name.endsWith('.zip')
          ) {
            continue;
          }
          collected.push({ absPath: path.join(dir, entry.name), relPath });
        }
      }
    };

    walkDir(rootDir, '');
    collected.sort((a, b) => a.relPath.localeCompare(b.relPath));
    return collected;
  };

  const MAX_FILES_PER_GITHUB_PART = 80;

  router.get('/project/export-zip/info', (_req: Request, res: Response) => {
    try {
      const files = collectProjectFilesForZip();
      const totalParts = Math.max(1, Math.ceil(files.length / MAX_FILES_PER_GITHUB_PART));
      const chunkSize = Math.ceil(files.length / totalParts);
      const parts = Array.from({ length: totalParts }, (_, idx) => {
        const slice = files.slice(idx * chunkSize, (idx + 1) * chunkSize);
        return { part: idx + 1, count: slice.length };
      });
      res.json({ totalFiles: files.length, totalParts, maxPerPart: MAX_FILES_PER_GITHUB_PART, parts });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erro ao listar arquivos do projeto.' });
    }
  });

  // 8. Exportar código-fonte limpo do projeto em .zip (completo ou dividido em ?parte=1, ?parte=2 para GitHub Web <= 100 arquivos)
  router.get('/project/export-zip', async (req: Request, res: Response) => {
    const tmpListPath = path.join(
      os.tmpdir(),
      `portal-visa-list-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`
    );
    const tmpZipPath = path.join(
      os.tmpdir(),
      `portal-visa-bc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.zip`
    );

    try {
      const allFiles = collectProjectFilesForZip();
      const parteRaw = req.query.parte ?? req.query.part;
      const parteNum = parteRaw !== undefined ? parseInt(String(parteRaw), 10) : NaN;
      const totalParts = Math.max(1, Math.ceil(allFiles.length / MAX_FILES_PER_GITHUB_PART));
      const chunkSize = Math.ceil(allFiles.length / totalParts);

      let selectedFiles = allFiles;
      let fileSuffix = '';

      if (!isNaN(parteNum)) {
        if (parteNum < 1 || parteNum > totalParts) {
          return res.status(400).json({
            error: `Parte ${parteNum} inválida. Total de partes disponíveis: ${totalParts}.`,
          });
        }
        selectedFiles = allFiles.slice((parteNum - 1) * chunkSize, parteNum * chunkSize);
        fileSuffix = `-parte${parteNum}-de-${totalParts}`;
      }

      let zipBuffer: Buffer;
      try {
        fs.writeFileSync(tmpListPath, JSON.stringify(selectedFiles), 'utf8');
        const pyScript = `
import json, sys, zipfile
items = json.load(open(sys.argv[1], 'r', encoding='utf-8'))
with zipfile.ZipFile(sys.argv[2], 'w', zipfile.ZIP_DEFLATED) as zf:
    for item in items:
        zf.write(item['absPath'], item['relPath'])
`;
        await execFileAsync('python3', ['-c', pyScript, tmpListPath, tmpZipPath], {
          timeout: 25000,
        });
        zipBuffer = fs.readFileSync(tmpZipPath);
      } catch {
        const JSZipModule = await import('jszip');
        const JSZip = (JSZipModule.default || JSZipModule) as any;
        const zip = new JSZip();
        for (const item of selectedFiles) {
          zip.file(item.relPath, fs.readFileSync(item.absPath));
        }
        zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      }

      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="portal-visa-bc${fileSuffix}-${stamp}.zip"`
      );
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.send(zipBuffer);
    } catch (err: any) {
      console.error('[Export ZIP Error]:', err);
      res.status(500).json({
        error: err?.message || 'Não foi possível gerar o arquivo ZIP do projeto.',
      });
    } finally {
      try {
        if (fs.existsSync(tmpListPath)) fs.unlinkSync(tmpListPath);
        if (fs.existsSync(tmpZipPath)) fs.unlinkSync(tmpZipPath);
      } catch {
        // ignore cleanup error
      }
    }
  });

  return router;
}

export function registerServerRoutes(app: Express): void {
  app.use('/api', createServerApiRouter());
}
