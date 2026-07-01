import { create } from 'zustand';
import { api } from '../lib/api';

export interface Project {
  id: string;
  name: string;
  description?: string;
  slug: string;
  latestVersion?: {
    version: string;
    publishedAt: string;
  };
  versionCount: number;
  createdAt: string;
  updatedAt: string;
  members?: ProjectMember[];
}

export interface ProjectMember {
  id: string;
  userId: string;
  role: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl?: string;
  };
}

export interface Version {
  id: string;
  version: string;
  commitSha?: string;
  publishedAt: string;
  createdAt: string;
  endpointCount: number;
  commentCount: number;
  endpoints?: Endpoint[];
  spec?: any;
}

export interface Endpoint {
  id: string;
  method: string;
  path: string;
  summary?: string;
  description?: string;
  operationId?: string;
  parameters?: any[];
  requestBody?: any;
  responses?: Record<string, any>;
  tags?: string[];
  deprecated?: boolean;
}

interface ProjectState {
  projects: Project[];
  currentProject: Project | null;
  versions: Version[];
  currentVersion: Version | null;
  isLoading: boolean;
  error: string | null;
  fetchProjects: () => Promise<void>;
  fetchProject: (slug: string) => Promise<void>;
  createProject: (data: { name: string; description?: string; slug: string }) => Promise<Project>;
  updateProject: (slug: string, data: { name?: string; description?: string }) => Promise<void>;
  deleteProject: (slug: string) => Promise<void>;
  fetchVersions: (slug: string) => Promise<void>;
  fetchVersion: (slug: string, version: string) => Promise<void>;
  publishVersion: (slug: string, data: { version: string; spec: any; commitSha?: string }) => Promise<void>;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  currentProject: null,
  versions: [],
  currentVersion: null,
  isLoading: false,
  error: null,

  fetchProjects: async () => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.get<{ data: Project[] }>('/projects');
      set({ projects: response.data.data, isLoading: false });
    } catch (error: any) {
      set({ error: error.message, isLoading: false });
    }
  },

  fetchProject: async (slug: string) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.get<Project>(`/projects/${slug}`);
      set({ currentProject: response.data, isLoading: false });
    } catch (error: any) {
      set({ error: error.message, isLoading: false });
    }
  },

  createProject: async (data) => {
    const response = await api.post<Project>('/projects', data);
    set((state) => ({ projects: [response.data, ...state.projects] }));
    return response.data;
  },

  updateProject: async (slug: string, data) => {
    const response = await api.put<Project>(`/projects/${slug}`, data);
    set((state) => ({
      projects: state.projects.map((p) => (p.slug === slug ? response.data : p)),
      currentProject: state.currentProject?.slug === slug ? response.data : state.currentProject,
    }));
  },

  deleteProject: async (slug: string) => {
    await api.delete(`/projects/${slug}`);
    set((state) => ({
      projects: state.projects.filter((p) => p.slug !== slug),
      currentProject: state.currentProject?.slug === slug ? null : state.currentProject,
    }));
  },

  fetchVersions: async (slug: string) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.get<{ data: Version[] }>(`/projects/${slug}/versions`);
      set({ versions: response.data.data, isLoading: false });
    } catch (error: any) {
      set({ error: error.message, isLoading: false });
    }
  },

  fetchVersion: async (slug: string, version: string) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.get<Version>(`/projects/${slug}/versions/${version}`);
      set({ currentVersion: response.data, isLoading: false });
    } catch (error: any) {
      set({ error: error.message, isLoading: false });
    }
  },

  publishVersion: async (slug: string, data) => {
    const response = await api.post<{ id: string; version: string; portalUrl: string }>(
      `/projects/${slug}/versions`,
      data
    );
    await get().fetchVersions(slug);
    return response.data;
  },
}));
