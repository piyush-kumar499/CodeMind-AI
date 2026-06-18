import Dexie from 'dexie';

const db = new Dexie('CodeMindDB');

db.version(1).stores({
  chats: '++id, title, pinned, folderId, createdAt, updatedAt',
  messages: '++id, chatId, role, createdAt',
  folders: '++id, name, order',
  providers: '++id, name, baseURL, apiKey, isDefault',
  settings: '++id, key',
});

db.version(2).stores({
  chats: '++id, title, pinned, folderId, createdAt, updatedAt',
  messages: '++id, chatId, role, createdAt',
  folders: '++id, name, order',
  providers: '++id, name, baseURL, apiKey, isDefault',
  settings: '++id, key',
  logs: '++id, provider, model, timestamp, status',
});

export default db;
