import { create } from 'zustand';

interface Collaborator {
  userId: string;
  displayName: string;
  cursorPos?: any;
}

interface EditorState {
  content: string;
  originalContent: string;
  isDirty: boolean;
  collaborators: Collaborator[];
  operationHistory: any[];
  historyIndex: number;
  setContent: (content: string) => void;
  setOriginalContent: (content: string) => void;
  addCollaborator: (collaborator: Collaborator) => void;
  removeCollaborator: (userId: string) => void;
  updateCollaborator: (userId: string, data: Partial<Collaborator>) => void;
  pushOperation: (op: any) => void;
  undo: () => void;
  redo: () => void;
  reset: () => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  content: '',
  originalContent: '',
  isDirty: false,
  collaborators: [],
  operationHistory: [],
  historyIndex: -1,

  setContent: (content: string) => {
    set({ content, isDirty: content !== get().originalContent });
  },

  setOriginalContent: (originalContent: string) => {
    set({ originalContent, content: originalContent, isDirty: false });
  },

  addCollaborator: (collaborator: Collaborator) => {
    set((state) => ({
      collaborators: [...state.collaborators.filter(c => c.userId !== collaborator.userId), collaborator],
    }));
  },

  removeCollaborator: (userId: string) => {
    set((state) => ({
      collaborators: state.collaborators.filter(c => c.userId !== userId),
    }));
  },

  updateCollaborator: (userId: string, data: Partial<Collaborator>) => {
    set((state) => ({
      collaborators: state.collaborators.map(c =>
        c.userId === userId ? { ...c, ...data } : c
      ),
    }));
  },

  pushOperation: (op: any) => {
    set((state) => ({
      operationHistory: [...state.operationHistory.slice(0, state.historyIndex + 1), op],
      historyIndex: state.historyIndex + 1,
    }));
  },

  undo: () => {
    const { historyIndex, operationHistory } = get();
    if (historyIndex < 0) return;
    set({ historyIndex: historyIndex - 1 });
  },

  redo: () => {
    const { historyIndex, operationHistory } = get();
    if (historyIndex >= operationHistory.length - 1) return;
    set({ historyIndex: historyIndex + 1 });
  },

  reset: () => {
    set({
      content: '',
      originalContent: '',
      isDirty: false,
      collaborators: [],
      operationHistory: [],
      historyIndex: -1,
    });
  },
}));
