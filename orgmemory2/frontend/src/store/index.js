import { create } from 'zustand';

export const useChatStore = create((set) => ({
  messages: [],
  isLoading: false,
  debugEnabled: false,
  debugData: null,

  addMessage: (msg) => set(s => ({ messages: [...s.messages, { id: Date.now() + Math.random(), ...msg }] })),
  setLoading: (v) => set({ isLoading: v }),
  toggleDebug: () => set(s => ({ debugEnabled: !s.debugEnabled })),
  setDebugData: (d) => set({ debugData: d }),
  clearMessages: () => set({ messages: [], debugData: null }),
}));

export const useDocStore = create((set, get) => ({
  documents: [],
  loading: false,

  setDocuments: (docs) => set({ documents: docs }),
  setLoading: (v) => set({ loading: v }),
  addDocument: (doc) => set(s => ({ documents: [doc, ...s.documents] })),
  updateDocument: (id, patch) => set(s => ({
    documents: s.documents.map(d => d.id === id ? { ...d, ...patch } : d)
  })),
  removeDocument: (id) => set(s => ({ documents: s.documents.filter(d => d.id !== id) })),
}));

export const useNotionStore = create((set) => ({
  connected: false,
  databases: [],
  searchResults: [],
  searching: false,

  setConnected: (v) => set({ connected: v }),
  setDatabases: (dbs) => set({ databases: dbs }),
  setSearchResults: (r) => set({ searchResults: r }),
  setSearching: (v) => set({ searching: v }),
}));
