-- ====================================================================
-- SCRIPT SUPABASE: AGENDA INDIVIDUAL & AGENDA COLETIVA (VIGILÂNCIA SANITÁRIA BC)
-- Execute este script no SQL Editor do seu projeto Supabase (+ New Query -> RUN)
-- ====================================================================

-- 1. Tabela unificada da Agenda (Individual por servidor + Coletiva da equipe)
CREATE TABLE IF NOT EXISTS public.agenda_itens (
    id TEXT PRIMARY KEY,
    escopo TEXT NOT NULL CHECK (escopo IN ('INDIVIDUAL', 'COLETIVA')),
    titulo TEXT NOT NULL,
    data TEXT NOT NULL, -- Formato YYYY-MM-DD
    hora_inicio TEXT,
    hora_fim TEXT,
    categoria TEXT NOT NULL DEFAULT 'OUTRO',
    status TEXT NOT NULL DEFAULT 'PENDENTE',
    local TEXT,
    numero_pasta TEXT,
    observacoes TEXT,

    -- Campos específicos da Agenda Individual
    servidor_id TEXT,
    servidor_email TEXT,
    servidor_nome TEXT,

    -- Campos específicos da Agenda Coletiva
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

-- Migrações seguras caso a tabela já exista parcialmente
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS hora_inicio TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS hora_fim TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS categoria TEXT NOT NULL DEFAULT 'OUTRO';
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'PENDENTE';
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS local TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS numero_pasta TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS observacoes TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS servidor_id TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS servidor_email TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS servidor_nome TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS setor_alvo TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS servidores_envolvidos JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS publicar_na_escala BOOLEAN DEFAULT FALSE;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS escala_id TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS criado_por_id TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS criado_por_nome TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS criado_por_cargo TEXT;
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS criado_em TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.agenda_itens ADD COLUMN IF NOT EXISTS atualizado_em TIMESTAMPTZ DEFAULT NOW();

-- Índices para consultas rápidas por escopo, data e servidor
CREATE INDEX IF NOT EXISTS idx_agenda_itens_escopo_data ON public.agenda_itens (escopo, data);
CREATE INDEX IF NOT EXISTS idx_agenda_itens_servidor_id ON public.agenda_itens (servidor_id);
CREATE INDEX IF NOT EXISTS idx_agenda_itens_servidor_email ON public.agenda_itens (servidor_email);

-- Segurança / Permissões (RLS) compatível com a chave anônima do portal
ALTER TABLE public.agenda_itens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir Acesso Completo Agenda Itens" ON public.agenda_itens;
CREATE POLICY "Permitir Acesso Completo Agenda Itens"
  ON public.agenda_itens FOR ALL USING (true) WITH CHECK (true);

-- 2. Garantir compatibilidade da tabela escala (escala operacional vinculada)
CREATE TABLE IF NOT EXISTS public.escala (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    data DATE NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'PLANTAO',
    servidores TEXT NOT NULL DEFAULT '',
    descricao TEXT,
    texto_escala TEXT,
    periodo TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.escala ADD COLUMN IF NOT EXISTS descricao TEXT;
ALTER TABLE public.escala ADD COLUMN IF NOT EXISTS texto_escala TEXT;
ALTER TABLE public.escala ADD COLUMN IF NOT EXISTS periodo TEXT;

ALTER TABLE public.escala ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir Acesso Anonimo Escala" ON public.escala;
CREATE POLICY "Permitir Acesso Anonimo Escala"
  ON public.escala FOR ALL USING (true) WITH CHECK (true);

-- 3. Garantir coluna data_nascimento em operadores (para aniversários na Agenda Coletiva)
DO $$
BEGIN
  IF to_regclass('public.operadores') IS NOT NULL THEN
    ALTER TABLE public.operadores ADD COLUMN IF NOT EXISTS data_nascimento TEXT;
    ALTER TABLE public.operadores ADD COLUMN IF NOT EXISTS setor TEXT DEFAULT 'VIGILÂNCIA SANITÁRIA';
    ALTER TABLE public.operadores ADD COLUMN IF NOT EXISTS nivel_acesso TEXT DEFAULT 'VISA (FISCAL)';
  END IF;
END $$;

-- 4. Habilitar sincronização em tempo real (Supabase Realtime)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agenda_itens;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.escala;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
