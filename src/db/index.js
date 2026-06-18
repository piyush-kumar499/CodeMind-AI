import Dexie from 'dexie'

const db = new Dexie('CodeMindDB')

db.version(1).stores({
  chats: '++id, title, folderId, pinned, createdAt, updatedAt',
  messages: '++id, chatId, role, content, createdAt',
  folders: '++id, name, createdAt',
  providers: '++id, name, apiKey, baseUrl, active',
})

export default db
