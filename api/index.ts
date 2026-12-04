import express from 'express';
import { GoogleGenAI } from '@google/genai';

const app = express();
app.use(express.json({ limit: '10mb' }));

let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY não configurada no ambiente.');
    }
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.get('/api/cnpj/:cnpj', async (req, res) => {
  const cnpjClean = req.params.cnpj.replace(/\D/g, '');
  if (cnpjClean.length !== 14) {
    res.status(400).json({ error: 'CNPJ inválido' });
    return;
  }
  const formatCep = (rawCep: string | number | undefined): string => {
    if (!rawCep) return '';
    const digits = String(rawCep).replace(/\D/g, '').slice(0, 8);
    return digits.length === 8 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
  };
  const extractOwner = (qsaList: any[] | undefined, razaoRaw: string | undefined, meiOrEi: boolean): string => {
    const qsa = Array.isArray(qsaList) ? qsaList : [];
    if (qsa.length > 0) {
      const pref =
        qsa.find((s) => {
          const qual = String(s?.qualificacao_socio || s?.qual || s?.qualificacao?.descricao || '').toUpperCase();
          return qual.includes('ADMINISTRADOR') || qual.includes('TITULAR') || qual.includes('PRESIDENTE');
        }) || qsa[0];
      const nome = String(pref?.nome_socio || pref?.nome || '').trim();
      if (nome) return nome;
    }
    const r = String(razaoRaw || '').trim();
    if ((meiOrEi || /^\d{2}\.\d{3}\.\d{3}\s+/.test(r) || /\s+\d{11}$/.test(r)) && r) {
      return r
        .replace(/^\d{2}\.\d{3}\.\d{3}\s+/, '')
        .replace(/\s+\d{11}$/, '')
        .replace(/\s+\d{3}\.\d{3}\.\d{3}-\d{2}$/, '')
        .trim();
    }
    return '';
  };

  const reqHeaders = { 'User-Agent': 'PortalVISA-BC/1.0', Accept: 'application/json' };
  for (const url of [`https://minhareceita.org/${cnpjClean}`, `https://brasilapi.com.br/api/cnpj/v1/${cnpjClean}`]) {
    try {
      const apiRes = await fetch(url, { headers: reqHeaders, signal: AbortSignal.timeout(2500) });
      if (apiRes.ok) {
        const d = await apiRes.json();
        const owner = extractOwner(
          d.qsa,
          d.razao_social,
          Boolean(d.opcao_pelo_mei) || String(d.natureza_juridica || '').toUpperCase().includes('EMPRES')
        );
        res.json({
          razao: d.razao_social || d.nome_fantasia || 'ESTABELECIMENTO CADASTRADO',
          nome_fantasia: d.nome_fantasia || d.razao_social || 'ESTABELECIMENTO BC',
          municipio: d.municipio || 'BALNEÁRIO CAMBORIÚ',
          estado: d.uf || 'SC',
          cep: formatCep(d.cep) || '88330-000',
          rua_api: `${d.descricao_tipo_de_logradouro || ''} ${d.logradouro || ''}`.trim() || 'AVENIDA BRASIL',
          num_api: d.numero || 'S/N',
          complemento: d.complemento || '',
          bairro: d.bairro || 'Centro',
          cnae: d.cnae_fiscal_descricao || 'Alimentação e Serviços Diversos',
          responsavel: owner || 'RESPONSÁVEL CADASTRADO',
          nome_proprietario: owner || '',
          telefone: d.ddd_telefone_1 ? `(${d.ddd_telefone_1.slice(0, 2)}) ${d.ddd_telefone_1.slice(2)}` : '',
          email: d.email || '',
        });
        return;
      }
    } catch {
      // try next provider
    }
  }

  try {
    const apiRes = await fetch(`https://publica.cnpj.ws/cnpj/${cnpjClean}`, {
      headers: reqHeaders,
      signal: AbortSignal.timeout(2500),
    });
    if (apiRes.ok) {
      const data = await apiRes.json();
      const owner = extractOwner(
        data.socios,
        data.razao_social,
        String(data.natureza_juridica?.descricao || '').toUpperCase().includes('EMPRES')
      );
      res.json({
        razao: data.razao_social || data.estabelecimento?.nome_fantasia || 'ESTABELECIMENTO CADASTRADO',
        nome_fantasia: data.estabelecimento?.nome_fantasia || data.razao_social || 'ESTABELECIMENTO BC',
        municipio: data.estabelecimento?.cidade?.nome || 'BALNEÁRIO CAMBORIÚ',
        estado: data.estabelecimento?.estado?.sigla || 'SC',
        cep: formatCep(data.estabelecimento?.cep) || '88330-000',
        rua_api: `${data.estabelecimento?.tipo_logradouro || ''} ${data.estabelecimento?.logradouro || ''}`.trim(),
        num_api: data.estabelecimento?.numero || 'S/N',
        complemento: data.estabelecimento?.complemento || '',
        bairro: data.estabelecimento?.bairro || 'Centro',
        cnae: data.estabelecimento?.atividade_principal?.descricao || 'Alimentação e Serviços Diversos',
        responsavel: owner || 'RESPONSÁVEL CADASTRADO',
        nome_proprietario: owner || '',
        email: data.estabelecimento?.email || '',
      });
      return;
    }
  } catch (err) {
    console.log('CNPJ API external fallback triggered:', err);
  }
  res.json({
    razao: 'EMPRESA ALIMENTÍCIA BC LTDA',
    municipio: 'BALNEÁRIO CAMBORIÚ',
    estado: 'SC',
    rua_api: 'AVENIDA BRASIL',
    num_api: '1500',
    bairro: 'Centro',
    cnae: '5611-2/01 Restaurantes e similares / Comércio Alimentos',
    responsavel: 'PROPRIETÁRIO RESPONSÁVEL',
    nome_proprietario: '',
  });
});

app.post('/api/gemini/analyze', async (req, res) => {
  try {
    const { tipoVistoria, tipoEstabelecimento, irregularidades, observacoes, risco } = req.body;
    const ai = getGeminiClient();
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

let habiteSeSeq = 49908;
let habiteSeAno = 2026;
const habiteSeHistorico: any[] = [];

function sincronizarAnoHabiteSe() {
  const anoAtual = new Date().getFullYear();
  if (anoAtual > habiteSeAno) {
    habiteSeAno = anoAtual;
    habiteSeSeq = 1;
  }
}

app.get('/api/habite-se/proximo-numero', (_req, res) => {
  sincronizarAnoHabiteSe();
  res.json({
    sucesso: true,
    numeroDocumento: `${habiteSeSeq.toLocaleString('pt-BR')}/${habiteSeAno}`,
    sequencial: habiteSeSeq,
    ano: habiteSeAno
  });
});

app.post('/api/habite-se/alocar-numero', (req, res) => {
  sincronizarAnoHabiteSe();
  const current = habiteSeSeq;
  const ano = habiteSeAno;
  habiteSeSeq += 1;
  const numeroFormatado = `${current.toLocaleString('pt-BR')}/${ano}`;
  const registro = {
    numeroDocumento: numeroFormatado,
    sequencial: current,
    ano: ano,
    dataHora: new Date().toISOString(),
    status: 'ENCAMINHADO_SETOR_HABITE_SE',
    setorDestino: 'Setor de Habite-se Sanitário',
    ...req.body
  };
  habiteSeHistorico.push(registro);

  res.json({
    sucesso: true,
    numeroDocumento: numeroFormatado,
    sequencial: current,
    ano: ano,
    registro
  });
});

app.get('/api/habite-se/historico', (req, res) => {
  const doc = req.query.doc as string | undefined;
  if (doc) {
    const cleanDoc = doc.replace(/\D/g, '');
    const filtrado = habiteSeHistorico.filter(h => {
      const titularDocClean = (h.titularDoc || '').replace(/\D/g, '');
      const rtDocClean = (h.rtDoc || '').replace(/\D/g, '');
      return titularDocClean.includes(cleanDoc) || rtDocClean.includes(cleanDoc);
    });
    return res.json({ sucesso: true, total: filtrado.length, historico: filtrado });
  }
  res.json({ sucesso: true, total: habiteSeHistorico.length, historico: habiteSeHistorico });
});

app.post('/api/habite-se/tramitar', (req, res) => {
  const { numeroDocumento, novoStatus, despacho, responsavel } = req.body;
  const registro = habiteSeHistorico.find(h => h.numeroDocumento === numeroDocumento);
  if (!registro) {
    return res.status(404).json({ sucesso: false, erro: 'Requerimento não encontrado' });
  }
  registro.status = novoStatus || registro.status;
  if (!Array.isArray(registro.tramitacoes)) registro.tramitacoes = [];
  registro.tramitacoes.push({
    dataHora: new Date().toISOString(),
    status: novoStatus || 'TRAMITADO',
    despacho: despacho || 'Despachado ao Setor de Habite-se',
    responsavel: responsavel || 'Servidor VISA'
  });
  res.json({ sucesso: true, registro });
});

export default app;
