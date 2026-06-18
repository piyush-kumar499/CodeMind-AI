import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import db from '../db'
import { v4 as uuid } from 'uuid'

const useChatStore = create(
  persist(
    (set, get) => ({
      chats: [],
      messages: [],
      folders: [],
      activeChatId: null,
      isStreaming: false,
      streamingContent: '',
      abortController: null,

      initFromDB: async () => {
        const chats = await db.chats.orderBy('updatedAt').reverse().toArray()
        const messages = await db.messages.toArray()
        const folders = await db.folders.toArray()
        set({ chats, messages, folders })
      },

      createChat: async (title = 'New Chat') => {
        const chat = {
          title,
          folderId: null,
          pinned: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }
        const id = await db.chats.add(chat)
        const chatWithId = { ...chat, id }
        set(s => ({ chats: [chatWithId, ...s.chats], activeChatId: id }))
        return id
      },

      setActiveChat: (chatId) => set({ activeChatId: chatId }),

      getActiveChat: () => {
        const { chats, activeChatId } = get()
        return chats.find(c => c.id === activeChatId) || null
      },

      getChatMessages: (chatId) => {
        return get().messages.filter(m => m.chatId === chatId).sort((a, b) => a.createdAt - b.createdAt)
      },

      addMessage: async (chatId, role, content) => {
        const msg = { chatId, role, content, createdAt: Date.now() }
        const id = await db.messages.add(msg)
        const msgWithId = { ...msg, id }
        set(s => ({ messages: [...s.messages, msgWithId] }))
        await db.chats.update(chatId, { updatedAt: Date.now() })
        set(s => ({
          chats: s.chats.map(c => c.id === chatId ? { ...c, updatedAt: Date.now() } : c),
        }))
        return id
      },

      updateMessage: async (msgId, content) => {
        await db.messages.update(msgId, { content })
        set(s => ({
          messages: s.messages.map(m => m.id === msgId ? { ...m, content } : m),
        }))
      },

      deleteChat: async (chatId) => {
        await db.chats.delete(chatId)
        await db.messages.where('chatId').equals(chatId).delete()
        set(s => ({
          chats: s.chats.filter(c => c.id !== chatId),
          messages: s.messages.filter(m => m.chatId !== chatId),
          activeChatId: s.activeChatId === chatId ? null : s.activeChatId,
        }))
      },

      renameChat: async (chatId, title) => {
        await db.chats.update(chatId, { title })
        set(s => ({
          chats: s.chats.map(c => c.id === chatId ? { ...c, title } : c),
        }))
      },

      pinChat: async (chatId) => {
        const chat = get().chats.find(c => c.id === chatId)
        if (!chat) return
        const pinned = !chat.pinned
        await db.chats.update(chatId, { pinned })
        set(s => ({
          chats: s.chats.map(c => c.id === chatId ? { ...c, pinned } : c),
        }))
      },

      clearChat: async (chatId) => {
        await db.messages.where('chatId').equals(chatId).delete()
        set(s => ({ messages: s.messages.filter(m => m.chatId !== chatId) }))
      },

      createFolder: async (name) => {
        const folder = { name, createdAt: Date.now() }
        const id = await db.folders.add(folder)
        set(s => ({ folders: [...s.folders, { ...folder, id }] }))
        return id
      },

      deleteFolder: async (folderId) => {
        await db.folders.delete(folderId)
        await db.chats.where('folderId').equals(folderId).each(chat => {
          db.chats.update(chat.id, { folderId: null })
        })
        set(s => ({
          folders: s.folders.filter(f => f.id !== folderId),
          chats: s.chats.map(c => c.folderId === folderId ? { ...c, folderId: null } : c),
        }))
      },

      setStreaming: (val) => set({ isStreaming: val }),

      setStreamingContent: (content) => set({ streamingContent: content }),

      appendStreamingContent: (token) => set(s => ({ streamingContent: s.streamingContent + token })),

      setAbortController: (controller) => set({ abortController: controller }),

      stopStreaming: () => {
        const { abortController } = get()
        if (abortController) abortController.abort()
        set({ isStreaming: false, abortController: null })
      },

      finalizeStream: async (chatId, content) => {
        const { isStreaming } = get()
        if (!isStreaming) return
        await get().addMessage(chatId, 'assistant', content)
        set({ isStreaming: false, streamingContent: '', abortController: null })
      },
    }),
    {
      name: 'codemind-chat-storage',
      partialize: (state) => ({
        activeChatId: state.activeChatId,
      }),
    }
  )
)

export default useChatStore
