ALTER TABLE chat_messages ADD COLUMN user_message_id TEXT REFERENCES chat_messages(id) ON DELETE SET NULL;
ALTER TABLE chat_messages ADD COLUMN route TEXT;
ALTER TABLE chat_messages ADD COLUMN resolved_intent TEXT;
ALTER TABLE chat_messages ADD COLUMN answer_source TEXT;
ALTER TABLE chat_messages ADD COLUMN customer_language TEXT;
ALTER TABLE chat_messages ADD COLUMN response_language TEXT;
ALTER TABLE chat_messages ADD COLUMN language_fallback_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_chat_messages_user_message
  ON chat_messages(user_message_id);

CREATE INDEX IF NOT EXISTS idx_chat_messages_learning_intent_created
  ON chat_messages(resolved_intent, created_at DESC)
  WHERE role = 'assistant';
