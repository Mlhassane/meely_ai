-- Extension pgvector (recherche sémantique knowledge_chunks).
-- Idempotente : déjà créée en tête de 0001 avant les tables utilisant le type vector.
CREATE EXTENSION IF NOT EXISTS vector;
