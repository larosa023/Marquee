-- 0.6.0: local AI (Ollama) was removed. Drop its stored embeddings and settings.
DROP TABLE IF EXISTS embeddings;
DELETE FROM settings WHERE key = 'ai';
