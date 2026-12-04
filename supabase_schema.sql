-- ====================================================================
-- SCRIPT DE BANCO DE DADOS SUPABASE (VIGILÂNCIA SANITÁRIA BC)
-- Copie e cole este código no SQL Editor do seu projeto no Supabase
-- ====================================================================

-- 1. Tabela de Operadores e Fiscais
CREATE TABLE IF NOT EXISTS public.operadores (
    id TEXT PRIMARY KEY,
    nome_completo TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    cargo TEXT NOT NULL,
    data_nascimento TEXT,
    matricula TEXT,
    telefone TEXT,
    conselho_regional TEXT,
    setor TEXT DEFAULT 'VIGILÂNCIA SANITÁRIA',
    setor_almoxarifado TEXT,
    nivel_acesso TEXT DEFAULT 'VISA (FISCAL)',
    senha TEXT DEFAULT '123456',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Migrações seguras (caso a tabela já exista):
ALTER TABLE public.operadores ADD COLUMN IF NOT EXISTS telefone TEXT;
ALTER TABLE public.operadores ADD COLUMN IF NOT EXISTS conselho_regional TEXT;
ALTER TABLE public.operadores ADD COLUMN IF NOT EXISTS setor TEXT DEFAULT 'VIGILÂNCIA SANITÁRIA';
ALTER TABLE public.operadores ADD COLUMN IF NOT EXISTS setor_almoxarifado TEXT;
ALTER TABLE public.operadores ADD COLUMN IF NOT EXISTS nivel_acesso TEXT DEFAULT 'VISA (FISCAL)';
ALTER TABLE public.operadores ADD COLUMN IF NOT EXISTS senha TEXT DEFAULT '123456';
ALTER TABLE public.operadores ADD COLUMN IF NOT EXISTS paginas_permitidas JSONB DEFAULT '[]'::jsonb;

-- 2. Tabela de Escala de Plantão
CREATE TABLE IF NOT EXISTS public.escala (
    id TEXT PRIMARY KEY,
    data DATE NOT NULL,
    tipo TEXT NOT NULL,
    servidores TEXT NOT NULL,
    descricao TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Tabela de Cadastro de Feirantes
CREATE TABLE IF NOT EXISTS public.feiras (
    id TEXT PRIMARY KEY,
    data_prot DATE,
    num_prot TEXT,
    feira TEXT,
    pasta TEXT,
    cpf TEXT,
    nome_pf TEXT,
    produtos TEXT,
    validade TEXT,
    rua TEXT,
    num TEXT,
    bairro TEXT,
    vinculo TEXT,
    func TEXT,
    abertura TEXT,
    cnpj TEXT,
    razao TEXT,
    rua_api TEXT,
    num_api TEXT,
    municipio TEXT,
    estado TEXT,
    cnae TEXT,
    alvara TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Tabela de Autos de Fiscalização Sanitária
CREATE TABLE IF NOT EXISTS public.fiscalizacoes (
    id TEXT PRIMARY KEY,
    protocolo TEXT UNIQUE NOT NULL,
    data_hora TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    fiscal_nome TEXT NOT NULL,
    estabelecimento TEXT NOT NULL,
    tipo_vistoria TEXT NOT NULL,
    risco TEXT NOT NULL,
    status TEXT NOT NULL,
    checklists JSONB,
    irregularidades JSONB,
    medidas_adotadas JSONB,
    observacoes_fiscais TEXT,
    parecer_ia TEXT,
    coordenadas JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Tabela de Chat e Comunicação Interna da Equipe
CREATE TABLE IF NOT EXISTS public.portal_chat (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    nome_usuario TEXT NOT NULL,
    mensagem TEXT NOT NULL,
    perfil_id TEXT
);

-- 6. Tabela de Amostras e Laudos de Laboratório (Água / Matrizes)
CREATE TABLE IF NOT EXISTS public.laboratorio (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    codigo_amostra TEXT UNIQUE NOT NULL,
    protocolo TEXT,
    mes_ano_referencia TEXT,
    responsavel_distribuicao TEXT DEFAULT 'EMASA',
    interessado TEXT,
    cnpj_cpf TEXT,
    numero_alvara TEXT,
    local_coleta TEXT,
    ponto_coleta_id TEXT,
    ponto_coleta_nome TEXT,
    bairro TEXT,
    estabelecimento TEXT,
    endereco TEXT,
    data_coleta DATE,
    hora_coleta TEXT,
    fiscal_coletor TEXT,
    tipo_matriz TEXT DEFAULT 'ÁGUA POTÁVEL',
    temperatura_coleta TEXT,
    observacoes TEXT,
    
    -- Características Organolépticas
    aspecto TEXT DEFAULT 'Límpido',
    odor TEXT DEFAULT 'Inobjetável',
    cor TEXT DEFAULT 'Incolor',
    
    -- Parâmetros Físico-Químicos
    ph TEXT,
    equipamento_ph TEXT,
    cloro TEXT,
    equipamento_cloro TEXT,
    fluoreto TEXT,
    equipamento_fluor TEXT,
    turbidez TEXT,
    equipamento_turbidez TEXT,
    fluoretacao TEXT,
    
    -- Análises Microbiológicas
    coliformes_totais TEXT DEFAULT 'AUSENTE',
    metodologia_coliformes_totais TEXT,
    escherichia_coli TEXT DEFAULT 'AUSENTE',
    metodologia_escherichia_coli TEXT,
    
    -- Conclusão, Laudo e Responsável Técnico
    status TEXT DEFAULT 'COLETA REALIZADA',
    laudo_numero TEXT,
    conclusao_laudo TEXT,
    data_resultado DATE,
    laboratorialista TEXT,
    cargo_laboratorialista TEXT,
    registro_conselho TEXT,
    responsavel_analise TEXT,
    
    -- Assinatura Digital com Validação por Senha
    assinatura_digital_validada BOOLEAN DEFAULT false,
    assinatura_digital_data TEXT,
    assinatura_digital_hash TEXT,
    
    parametros JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Migrações seguras para a tabela laboratorio:
ALTER TABLE public.laboratorio ADD COLUMN IF NOT EXISTS assinatura_digital_validada BOOLEAN DEFAULT false;
ALTER TABLE public.laboratorio ADD COLUMN IF NOT EXISTS assinatura_digital_data TEXT;
ALTER TABLE public.laboratorio ADD COLUMN IF NOT EXISTS assinatura_digital_hash TEXT;
ALTER TABLE public.laboratorio ADD COLUMN IF NOT EXISTS cargo_laboratorialista TEXT;
ALTER TABLE public.laboratorio ADD COLUMN IF NOT EXISTS registro_conselho TEXT;

-- 7. Tabela de Pontos de Coleta e Monitoramento
CREATE TABLE IF NOT EXISTS public.pontos_coleta (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    ponto TEXT,
    nome_identificacao TEXT,
    bairro TEXT NOT NULL,
    endereco TEXT NOT NULL,
    local TEXT,
    local_especifico TEXT,
    tipo_matriz_padrao TEXT DEFAULT 'ÁGUA POTÁVEL',
    tipo_estabelecimento TEXT,
    estabelecimento TEXT,
    responsavel_contato TEXT,
    telefone TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    ativo BOOLEAN DEFAULT true,
    frequencia_meses INTEGER DEFAULT 1,
    ultima_coleta_data DATE,
    proxima_coleta_prevista DATE,
    total_coletas_realizadas INTEGER DEFAULT 0,
    observacao TEXT,
    observacoes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.pontos_coleta ADD COLUMN IF NOT EXISTS ponto TEXT;
ALTER TABLE public.pontos_coleta ADD COLUMN IF NOT EXISTS local TEXT;
ALTER TABLE public.pontos_coleta ADD COLUMN IF NOT EXISTS observacao TEXT;
ALTER TABLE public.pontos_coleta ADD COLUMN IF NOT EXISTS tipo_matriz_padrao TEXT DEFAULT 'ÁGUA POTÁVEL';

-- 8. Tabela de Processos Sanitários / 1Doc
CREATE TABLE IF NOT EXISTS public.processos (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    num_processo TEXT UNIQUE NOT NULL,
    data_protocolo DATE,
    cnpj_cpf TEXT,
    razao_social TEXT NOT NULL,
    nome_fantasia TEXT,
    assunto TEXT,
    bairro TEXT,
    endereco TEXT,
    numero_complemento TEXT,
    cep TEXT,
    fiscal_responsavel TEXT,
    status TEXT DEFAULT 'EM ANÁLISE',
    validade DATE,
    observacoes TEXT,
    cnaes JSONB DEFAULT '[]',
    setor TEXT,
    motivacao TEXT,
    data_entrada DATE,
    data_1doc DATE,
    venc_1doc DATE,
    prot_1doc TEXT,
    pasta TEXT,
    situacao_cadastral TEXT DEFAULT 'ATIVA',
    motivo_situacao TEXT,
    data_situacao DATE,
    venc_licenca DATE,
    grau_risco TEXT DEFAULT 'MÉDIO RISCO',
    data_entregue_fiscal DATE,
    agendado_para DATE,
    conclusao TEXT,
    pas TEXT,
    pareceres JSONB DEFAULT '[]'::jsonb,
    tramitacoes JSONB DEFAULT '[]'::jsonb,
    servidores JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Migrações seguras para a tabela processos (Pareceres Oficiais com Assinatura Digital, Linha do Tempo/Tramitações e Servidores)
ALTER TABLE public.processos ADD COLUMN IF NOT EXISTS pareceres JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.processos ADD COLUMN IF NOT EXISTS tramitacoes JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.processos ADD COLUMN IF NOT EXISTS servidores JSONB DEFAULT '[]'::jsonb;

-- 9. Tabela de Mural de Recados
CREATE TABLE IF NOT EXISTS public.recados_mural (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    titulo TEXT NOT NULL,
    conteudo TEXT NOT NULL,
    prioridade TEXT NOT NULL DEFAULT 'NORMAL',
    autor TEXT NOT NULL DEFAULT 'DIRETORIA VISA',
    cargo TEXT DEFAULT 'DIRETOR',
    data DATE DEFAULT CURRENT_DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 10. Tabela de Escritórios de Contabilidade
CREATE TABLE IF NOT EXISTS public.contabilidades (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    razao_social TEXT NOT NULL,
    nome_fantasia TEXT,
    cnpj TEXT UNIQUE NOT NULL,
    crc TEXT NOT NULL,
    responsavel TEXT NOT NULL,
    email TEXT NOT NULL,
    telefone TEXT,
    senha TEXT DEFAULT '123456',
    cnpjs_vinculados JSONB DEFAULT '[]',
    data_cadastro TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 11. Tabela de Documentos de Contabilidade
CREATE TABLE IF NOT EXISTS public.documentos_contabilidade (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    contabilidade_id TEXT,
    cnpj_empresa TEXT NOT NULL,
    tipo_documento TEXT NOT NULL,
    nome_arquivo TEXT,
    observacao TEXT,
    status TEXT NOT NULL DEFAULT 'ANALISE',
    data_envio TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 12. Tabela de Contribuintes (Empresários, Feirantes e Autônomos)
CREATE TABLE IF NOT EXISTS public.contribuintes (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tipo_pessoa TEXT DEFAULT 'PJ',
    categoria TEXT DEFAULT 'EMPRESARIO',
    cnpj_cpf TEXT UNIQUE NOT NULL,
    razao_social TEXT NOT NULL,
    nome_fantasia TEXT,
    responsavel TEXT NOT NULL,
    nome_proprietario TEXT,
    email_proprietario TEXT,
    telefone_proprietario TEXT,
    email TEXT NOT NULL,
    telefone TEXT,
    ramo_atividade TEXT,
    bairro TEXT,
    endereco TEXT,
    senha TEXT DEFAULT '123456',
    data_abertura TEXT,
    situacao_cadastral TEXT,
    data_situacao_cadastral TEXT,
    cnae_principal TEXT,
    cnae_principal_codigo TEXT,
    cnae_principal_descricao TEXT,
    cnaes JSONB DEFAULT '[]'::jsonb,
    cnaes_secundarios JSONB DEFAULT '[]'::jsonb,
    horario_funcionamento TEXT,
    endereco_correspondencia BOOLEAN DEFAULT FALSE,
    is_coworking BOOLEAN DEFAULT FALSE,
    nome_coworking TEXT,
    responsaveis_tecnicos JSONB DEFAULT '[]'::jsonb,
    data_cadastro TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 13. Tabela de Cidadãos (Munícipes cadastrados)
CREATE TABLE IF NOT EXISTS public.cidadaos (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    nome_completo TEXT NOT NULL,
    cpf TEXT UNIQUE NOT NULL,
    email TEXT NOT NULL,
    telefone TEXT,
    bairro TEXT,
    endereco TEXT,
    senha TEXT DEFAULT '123456',
    data_cadastro TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 14. Inserir Amostras de Laboratório Iniciais (Exemplo Laudos Oficiais)
INSERT INTO public.laboratorio (
    id, codigo_amostra, protocolo, mes_ano_referencia, responsavel_distribuicao, 
    interessado, cnpj_cpf, numero_alvara, endereco, local_coleta, bairro, estabelecimento, 
    data_coleta, hora_coleta, fiscal_coletor, tipo_matriz, observacoes, 
    aspecto, odor, cor, ph, equipamento_ph, cloro, equipamento_cloro, fluoreto, equipamento_fluor, 
    turbidez, equipamento_turbidez, coliformes_totais, escherichia_coli, 
    status, laudo_numero, data_resultado, conclusao_laudo, 
    laboratorialista, cargo_laboratorialista, registro_conselho, responsavel_analise
) VALUES 
(
    'lab-1', '169', '60.455/2026', 'JULHO /2026', 'EMASA',
    'MERCADO BAGÉ LTDA', '63.457.239/0001-05', 'Solicitado', 'Rua 1500, 381 - CENTRO - Balneário Camboriú/SC', 'TORNEIRA CAFETERIA', 'Centro', 'MERCADO BAGÉ LTDA',
    '2026-07-15', '08:20', 'Rita Sahd', 'ÁGUA POTÁVEL', 'ANÁLISE SOLICITADA PARA VERIFICAR QUALIDADE DA ÁGUA PARA CONSUMO HUMANO',
    'Límpido', 'Inobjetável', 'Incolor', '7,0', 'pH indicator strips MQuant 0 – 14 Marca MERCK', '1,59', 'Chlorine Reagente for 10ml Sample(DLA-CL)', '0,72', 'Colorímetro Digital para Flúor (Modelo DLA-FL)',
    '0,52', 'Turbidímetro Digital modelo DLT-WV', 'AUSENTE', 'AUSENTE',
    'CONFORME', '169/2026', '2026-08-04', 'Para os parâmetros analisados, a amostra está em ACORDO com a Portaria GM/MS Nº 888, de 4 maio de 2021. Água PRÓPRIA para o consumo humano, considerando os parâmetros descritos.',
    'ADRIANO GUARDINI', 'FARMACÊUTICO E BIOQUIMICO', 'CRF/SC- 3321', 'Laboratório Central Municipal VISA'
),
(
    'lab-2', '170', '60.458/2026', 'JULHO /2026', 'EMASA',
    'REDE PÚBLICA MUNICIPAL', '83.102.285/0001-07', 'Isento', 'Av. Atlântica esq. Rua 1400 - Centro', 'POSTO SALVA-VIDAS 02', 'Centro', 'Posto de Salva-Vidas 02',
    '2026-07-16', '09:40', 'Carlos Eduardo Silva', 'ÁGUA POTÁVEL', 'Controle de qualidade de água da orla da Praia Central.',
    'Límpido', 'Inobjetável', 'Incolor', '7,2', 'pH indicator strips MQuant 0 – 14 Marca MERCK', '1,45', 'Chlorine Reagente for 10ml Sample(DLA-CL)', '0,75', 'Colorímetro Digital para Flúor (Modelo DLA-FL)',
    '0,48', 'Turbidímetro Digital modelo DLT-WV', 'AUSENTE', 'AUSENTE',
    'CONFORME', '170/2026', '2026-08-04', 'Para os parâmetros analisados, a amostra está em ACORDO com a Portaria GM/MS Nº 888, de 4 maio de 2021.',
    'ADRIANO GUARDINI', 'FARMACÊUTICO E BIOQUIMICO', 'CRF/SC- 3321', 'Laboratório Central Municipal VISA'
)
ON CONFLICT (id) DO UPDATE SET
    conclusao_laudo = EXCLUDED.conclusao_laudo,
    laboratorialista = EXCLUDED.laboratorialista;

-- 15. Inserir Usuários Iniciais de Exemplo
INSERT INTO public.operadores (id, nome_completo, email, cargo, matricula, conselho_regional, setor, nivel_acesso, senha)
VALUES 
    ('u-1', 'CARLOS EDUARDO SILVA', 'fiscal@bc.sc.gov.br', 'FISCAL DE VIGILÂNCIA SANITÁRIA', 'FIS-4092', 'CRBio 10293', 'VIGILÂNCIA SANITÁRIA', 'VISA (FISCAL)', '123456'),
    ('u-2', 'ANA PAULA OLIVEIRA', 'agente@bc.sc.gov.br', 'AGENTE DE ENDEMIAS', 'AGE-1102', NULL, 'CCPU', 'VISA (FISCAL)', '123456'),
    ('u-3', 'ADRIANO GUARDINI', 'adriano.guardini@bc.sc.gov.br', 'FARMACÊUTICO/BIOQUÍMICO', 'MAT-8842', 'CRF/SC- 3321', 'LABORATÓRIO CENTRAL', 'VISA (FISCAL)', '123456'),
    ('u-4', 'MARCELO SOUZA', 'diretor@bc.sc.gov.br', 'DIRETOR VIGILÂNCIA SANITÁRIA', 'DIR-0001', NULL, 'DIRETORIA', 'MASTER (TUDO)', '123456')
ON CONFLICT (id) DO UPDATE SET
    cargo = EXCLUDED.cargo,
    conselho_regional = EXCLUDED.conselho_regional;

-- 16. Inserir Contabilidade e Contribuinte Exemplo
INSERT INTO public.contabilidades (id, razao_social, nome_fantasia, cnpj, crc, responsavel, email, telefone, senha, cnpjs_vinculados)
VALUES 
    ('contab-1', 'BALNEÁRIO ASSESSORIA CONTÁBIL LTDA', 'Balneário Contabilidade', '83.102.285/0001-07', 'CRC/SC-012345/O', 'Carlos Alberto Contabilista', 'contato@balneariocontabil.com.br', '(47) 3367-1020', '123456', '["83.102.285/0001-07", "12.345.678/0001-90"]')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.contribuintes (id, tipo_pessoa, categoria, cnpj_cpf, razao_social, nome_fantasia, responsavel, email, telefone, ramo_atividade, bairro, endereco, senha)
VALUES 
    ('contrib-1', 'PJ', 'EMPRESARIO', '12.345.678/0001-90', 'RESTAURANTE E PIZZARIA ATLÂNTICO LTDA', 'Pizzaria Atlântico BC', 'Marcos Roberto da Silva', 'contato@pizzariaatlantico.com.br', '(47) 3361-9090', '56.11-2-01 - Restaurantes e similares', 'Centro', 'Av. Atlântica, 2400', '123456')
ON CONFLICT (id) DO NOTHING;

-- 17. Habilitar Permissões (Row Level Security - RLS)
ALTER TABLE public.operadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escala ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feiras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscalizacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_chat ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.laboratorio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pontos_coleta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recados_mural ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contabilidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documentos_contabilidade ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contribuintes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cidadaos ENABLE ROW LEVEL SECURITY;

-- Liberar leitura e escrita para chaves anon/autenticadas da aplicação
DROP POLICY IF EXISTS "Permitir Acesso Anonimo Operadores" ON public.operadores;
CREATE POLICY "Permitir Acesso Anonimo Operadores" ON public.operadores FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Escala" ON public.escala;
CREATE POLICY "Permitir Acesso Anonimo Escala" ON public.escala FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Feiras" ON public.feiras;
CREATE POLICY "Permitir Acesso Anonimo Feiras" ON public.feiras FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Fiscalizacoes" ON public.fiscalizacoes;
CREATE POLICY "Permitir Acesso Anonimo Fiscalizacoes" ON public.fiscalizacoes FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Chat" ON public.portal_chat;
CREATE POLICY "Permitir Acesso Anonimo Chat" ON public.portal_chat FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Laboratorio" ON public.laboratorio;
CREATE POLICY "Permitir Acesso Anonimo Laboratorio" ON public.laboratorio FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Pontos Coleta" ON public.pontos_coleta;
CREATE POLICY "Permitir Acesso Anonimo Pontos Coleta" ON public.pontos_coleta FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Processos" ON public.processos;
CREATE POLICY "Permitir Acesso Anonimo Processos" ON public.processos FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Mural" ON public.recados_mural;
CREATE POLICY "Permitir Acesso Anonimo Mural" ON public.recados_mural FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Contabilidades" ON public.contabilidades;
CREATE POLICY "Permitir Acesso Anonimo Contabilidades" ON public.contabilidades FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Documentos Contabilidade" ON public.documentos_contabilidade;
CREATE POLICY "Permitir Acesso Anonimo Documentos Contabilidade" ON public.documentos_contabilidade FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Contribuintes" ON public.contribuintes;
CREATE POLICY "Permitir Acesso Anonimo Contribuintes" ON public.contribuintes FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir Acesso Anonimo Cidadaos" ON public.cidadaos;
CREATE POLICY "Permitir Acesso Anonimo Cidadaos" ON public.cidadaos FOR ALL USING (true) WITH CHECK (true);

-- 11. Tabela de Pastas Sanitárias VISA (Arquivo e Controle Administrativo)
CREATE TABLE IF NOT EXISTS public.pastas_visa (
    id TEXT PRIMARY KEY,
    cnpj_cpf TEXT NOT NULL,
    pasta TEXT,
    razao_social TEXT,
    status_rf TEXT,
    alvara_atualizado TEXT,
    setor TEXT,
    observacoes TEXT,
    criado_por TEXT,
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    atualizado_em TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.pastas_visa ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir Acesso Anonimo Pastas Visa" ON public.pastas_visa;
CREATE POLICY "Permitir Acesso Anonimo Pastas Visa" ON public.pastas_visa FOR ALL USING (true) WITH CHECK (true);

-- 12. Tabela de Regras de CNAEs Sanitárias (UFM, Setor, RT e Documentos)
CREATE TABLE IF NOT EXISTS public.tabela_cnaes (
    cnae TEXT PRIMARY KEY,
    descricao TEXT,
    setor TEXT,
    ufm NUMERIC,
    observacao TEXT,
    rt TEXT,
    outro_documento TEXT,
    grau_risco TEXT DEFAULT 'BAIXO',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- MIGRATION: Se a tabela já existir com as colunas 'rt_saude' ou 'futuro', renomeia para 'rt'
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tabela_cnaes' AND column_name = 'rt_saude') THEN
    ALTER TABLE public.tabela_cnaes RENAME COLUMN rt_saude TO rt;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tabela_cnaes' AND column_name = 'futuro') THEN
    ALTER TABLE public.tabela_cnaes RENAME COLUMN futuro TO rt;
  END IF;
  
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tabela_cnaes' AND column_name = 'futuro1') THEN
    ALTER TABLE public.tabela_cnaes RENAME COLUMN futuro1 TO outro_documento;
  END IF;
END $$;

-- MIGRATION: Adiciona as novas colunas operacionais e de RT em contribuintes existentes
ALTER TABLE public.contribuintes ADD COLUMN IF NOT EXISTS horario_funcionamento TEXT;
ALTER TABLE public.contribuintes ADD COLUMN IF NOT EXISTS endereco_correspondencia BOOLEAN DEFAULT FALSE;
ALTER TABLE public.contribuintes ADD COLUMN IF NOT EXISTS is_coworking BOOLEAN DEFAULT FALSE;
ALTER TABLE public.contribuintes ADD COLUMN IF NOT EXISTS nome_coworking TEXT;
ALTER TABLE public.contribuintes ADD COLUMN IF NOT EXISTS responsaveis_tecnicos JSONB DEFAULT '[]'::jsonb;

ALTER TABLE public.tabela_cnaes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir Acesso Anonimo Tabela Cnaes" ON public.tabela_cnaes;
CREATE POLICY "Permitir Acesso Anonimo Tabela Cnaes" ON public.tabela_cnaes FOR ALL USING (true) WITH CHECK (true);

-- 13. Tabela de Solicitações de Laudos de Análise de Potabilidade da Água (VISA BC)
CREATE TABLE IF NOT EXISTS public.solicitacoes_potabilidade (
    id TEXT PRIMARY KEY,
    protocolo_1doc TEXT,
    data_solicitacao DATE,
    cnpj_cpf TEXT NOT NULL,
    razao_social TEXT NOT NULL,
    nome_fantasia TEXT,
    categoria_estabelecimento TEXT,
    quantidade_pontos INTEGER DEFAULT 1,
    locais_coleta JSONB,
    outro_local_especificado TEXT,
    declaracao_compromisso BOOLEAN DEFAULT true,
    taxa_ufm_total NUMERIC(10, 2) DEFAULT 0.40,
    status_solicitacao TEXT DEFAULT 'AGUARDANDO PAGAMENTO',
    endereco TEXT,
    bairro TEXT,
    telefone TEXT,
    email TEXT,
    responsavel_contato TEXT,
    dados_complementares JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.solicitacoes_potabilidade ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir Acesso Anonimo Solicitacoes Potabilidade" ON public.solicitacoes_potabilidade;
CREATE POLICY "Permitir Acesso Anonimo Solicitacoes Potabilidade" ON public.solicitacoes_potabilidade FOR ALL USING (true) WITH CHECK (true);

-- 14. Tabela Unificada de Agenda Individual e Agenda Coletiva
CREATE TABLE IF NOT EXISTS public.agenda_itens (
    id TEXT PRIMARY KEY,
    escopo TEXT NOT NULL CHECK (escopo IN ('INDIVIDUAL', 'COLETIVA')),
    titulo TEXT NOT NULL,
    data TEXT NOT NULL,
    hora_inicio TEXT,
    hora_fim TEXT,
    categoria TEXT NOT NULL DEFAULT 'OUTRO',
    status TEXT NOT NULL DEFAULT 'PENDENTE',
    local TEXT,
    numero_pasta TEXT,
    observacoes TEXT,
    servidor_id TEXT,
    servidor_email TEXT,
    servidor_nome TEXT,
    setor_alvo TEXT,
    servidores_envolvidos JSONB DEFAULT '[]'::jsonb,
    publicar_na_escala BOOLEAN DEFAULT FALSE,
    escala_id TEXT,
    criado_por_id TEXT,
    criado_por_nome TEXT,
    criado_por_cargo TEXT,
    criado_em TIMESTAMPTZ DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agenda_itens_escopo_data ON public.agenda_itens (escopo, data);
CREATE INDEX IF NOT EXISTS idx_agenda_itens_servidor_id ON public.agenda_itens (servidor_id);
CREATE INDEX IF NOT EXISTS idx_agenda_itens_servidor_email ON public.agenda_itens (servidor_email);

ALTER TABLE public.agenda_itens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir Acesso Completo Agenda Itens" ON public.agenda_itens;
CREATE POLICY "Permitir Acesso Completo Agenda Itens" ON public.agenda_itens FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE public.escala ADD COLUMN IF NOT EXISTS texto_escala TEXT;
ALTER TABLE public.escala ADD COLUMN IF NOT EXISTS periodo TEXT;




