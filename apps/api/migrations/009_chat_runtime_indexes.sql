CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created
  ON chat_messages(session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_leads_public_dedupe
  ON leads(
    phone,
    COALESCE(
      source_channel,
      CASE WHEN source_page = 'public_chat_instagram_style' THEN 'instagram' ELSE 'public_chat' END
    ),
    COALESCE(normalized_intent, ''),
    created_at DESC
  );
