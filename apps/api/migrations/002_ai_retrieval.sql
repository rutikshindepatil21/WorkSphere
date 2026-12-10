CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE ai_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source_type VARCHAR(32) NOT NULL,
  source_id UUID NOT NULL,
  access_scope VARCHAR(32) NOT NULL,
  embedding_version VARCHAR(64) NOT NULL,
  title VARCHAR(255),
  source_url TEXT,
  retention_until TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  content_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, source_type, source_id, content_hash)
);

CREATE TABLE ai_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES ai_documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  content TEXT NOT NULL,
  embedding vector(1536),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id, chunk_index)
);
CREATE INDEX ai_chunks_document_idx ON ai_chunks(document_id);
