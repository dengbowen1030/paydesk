CREATE TABLE schedule_public_weeks (
  week_start TEXT PRIMARY KEY, published_at INTEGER NOT NULL,
  published_by TEXT NOT NULL REFERENCES users(id));

CREATE TABLE chat_conversations (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('general','shop')),
  shop_id TEXT UNIQUE REFERENCES shops(id),
  CHECK ((kind='general' AND shop_id IS NULL) OR (kind='shop' AND shop_id IS NOT NULL)));
CREATE UNIQUE INDEX chat_one_general ON chat_conversations(kind) WHERE kind='general';
INSERT INTO chat_conversations VALUES('general','general',NULL);
INSERT INTO chat_conversations SELECT 'shop:'||id,'shop',id FROM shops;
CREATE TRIGGER chat_conversation_new_shop AFTER INSERT ON shops BEGIN
  INSERT INTO chat_conversations VALUES('shop:'||NEW.id,'shop',NEW.id);
END;

CREATE TABLE chat_files_new (
  id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES chat_conversations(id),
  shop_id TEXT REFERENCES shops(id), uploader_id TEXT NOT NULL REFERENCES users(id),
  content_hash TEXT NOT NULL, content_type TEXT NOT NULL, extension TEXT NOT NULL,
  size INTEGER NOT NULL, created_at INTEGER NOT NULL);
INSERT INTO chat_files_new SELECT id,'shop:'||shop_id,shop_id,uploader_id,content_hash,content_type,extension,size,created_at FROM chat_files;
DROP TABLE chat_files;
ALTER TABLE chat_files_new RENAME TO chat_files;
CREATE INDEX chat_files_conversation_uploader_hash ON chat_files(conversation_id,uploader_id,content_hash);
CREATE INDEX chat_files_shop_uploader_hash ON chat_files(shop_id,uploader_id,content_hash);

CREATE TABLE chat_sequence_backup AS SELECT seq FROM sqlite_sequence WHERE name='chat_messages';
CREATE TABLE chat_messages_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id TEXT NOT NULL REFERENCES chat_conversations(id),
  shop_id TEXT REFERENCES shops(id), sender_id TEXT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL, files_json TEXT NOT NULL, date TEXT NOT NULL, created_at INTEGER NOT NULL);
INSERT INTO chat_messages_new SELECT id,'shop:'||shop_id,shop_id,sender_id,text,files_json,date,created_at FROM chat_messages;
DROP TABLE chat_messages;
ALTER TABLE chat_messages_new RENAME TO chat_messages;
UPDATE sqlite_sequence SET seq=MAX(seq,COALESCE((SELECT MAX(seq) FROM chat_sequence_backup),0)) WHERE name='chat_messages';
INSERT INTO sqlite_sequence(name,seq) SELECT 'chat_messages',MAX(seq) FROM chat_sequence_backup HAVING MAX(seq) IS NOT NULL AND NOT EXISTS(SELECT 1 FROM sqlite_sequence WHERE name='chat_messages');
DROP TABLE chat_sequence_backup;
CREATE INDEX chat_shop_date ON chat_messages(shop_id,date,id);
CREATE INDEX chat_messages_date_id ON chat_messages(date,id DESC);
CREATE INDEX chat_messages_conversation_date ON chat_messages(conversation_id,date,id);
