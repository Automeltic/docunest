import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useProjectStore } from '../stores/projectStore';
import toast from 'react-hot-toast';

export function DashboardPage() {
  const { projects, fetchProjects, createProject, isLoading } = useProjectStore();
  const [showModal, setShowModal] = useState(false);
  const [newProject, setNewProject] = useState({ name: '', description: '', slug: '' });

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const slug = newProject.slug || newProject.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      await createProject({ ...newProject, slug });
      toast.success('Project created successfully!');
      setShowModal(false);
      setNewProject({ name: '', description: '', slug: '' });
    } catch (error: any) {
      toast.error(error.response?.data?.error?.message || 'Failed to create project');
    }
  };

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-gray-400 mt-1">Manage your API documentation projects</p>
        </div>
        <button onClick={() => setShowModal(true)} className="btn btn-primary">
          + New Project
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full"></div>
        </div>
      ) : projects.length === 0 ? (
        <div className="card text-center py-16">
          <div className="text-6xl mb-4">📚</div>
          <h2 className="text-xl font-semibold text-white mb-2">No projects yet</h2>
          <p className="text-gray-400 mb-6">Create your first project to get started with API documentation</p>
          <button onClick={() => setShowModal(true)} className="btn btn-primary">
            Create First Project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((project) => (
            <Link
              key={project.id}
              to={`/projects/${project.slug}`}
              className="card hover:border-primary-500 transition-colors group"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 rounded-lg bg-primary-600/20 flex items-center justify-center text-2xl group-hover:bg-primary-600/30 transition-colors">
                  📖
                </div>
                <span className="text-xs text-gray-500 bg-dark-200 px-2 py-1 rounded">
                  {project.versionCount} versions
                </span>
              </div>
              <h3 className="text-lg font-semibold text-white mb-1 group-hover:text-primary-400 transition-colors">
                {project.name}
              </h3>
              {project.description && (
                <p className="text-gray-400 text-sm mb-4 line-clamp-2">{project.description}</p>
              )}
              {project.latestVersion && (
                <div className="pt-4 border-t border-gray-800">
                  <p className="text-xs text-gray-500">
                    Latest: <span className="text-primary-400">v{project.latestVersion.version}</span>
                  </p>
                </div>
              )}
            </Link>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-dark-200 border border-gray-700 rounded-xl p-6 w-full max-w-md">
            <h2 className="text-xl font-semibold text-white mb-4">Create New Project</h2>
            <form onSubmit={handleCreateProject} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Project Name</label>
                <input
                  type="text"
                  value={newProject.name}
                  onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                  className="input"
                  placeholder="My Awesome API"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Description (optional)</label>
                <textarea
                  value={newProject.description}
                  onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                  className="input min-h-[80px]"
                  placeholder="Brief description of your API..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Slug</label>
                <input
                  type="text"
                  value={newProject.slug}
                  onChange={(e) => setNewProject({ ...newProject, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                  className="input"
                  placeholder="auto-generated-from-name"
                />
                <p className="text-xs text-gray-500 mt-1">Leave empty to auto-generate from name</p>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary flex-1">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary flex-1">
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
