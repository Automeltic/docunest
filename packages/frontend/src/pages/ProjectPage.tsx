import { useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useProjectStore } from '../stores/projectStore';
import { useAuthStore } from '../stores/authStore';

export function ProjectPage() {
  const { slug } = useParams<{ slug: string }>();
  const { currentProject, versions, fetchProject, fetchVersions, isLoading } = useProjectStore();
  const { user } = useAuthStore();

  useEffect(() => {
    if (slug) {
      fetchProject(slug);
      fetchVersions(slug);
    }
  }, [slug, fetchProject, fetchVersions]);

  const isAdmin = currentProject?.members?.some(
    (m: any) => m.userId === user?.id && m.role === 'ADMIN'
  );

  return (
    <div className="p-8">
      {isLoading || !currentProject ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full"></div>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between mb-8">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <h1 className="text-2xl font-bold text-white">{currentProject.name}</h1>
                {isAdmin && (
                  <span className="text-xs bg-primary-600/20 text-primary-400 px-2 py-1 rounded">Admin</span>
                )}
              </div>
              {currentProject.description && (
                <p className="text-gray-400">{currentProject.description}</p>
              )}
            </div>
            <Link to={`/projects/${slug}/versions/${versions[0]?.version || '1.0.0'}/edit`} className="btn btn-primary">
              Edit Latest
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <div className="card">
                <h2 className="text-lg font-semibold text-white mb-4">Versions</h2>
                {versions.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <p>No versions published yet</p>
                    <p className="text-sm mt-1">Use the CLI to publish your first OpenAPI spec</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {versions.map((version) => (
                      <Link
                        key={version.id}
                        to={`/projects/${slug}/versions/${version.version}`}
                        className="flex items-center justify-between p-4 bg-dark-200 rounded-lg hover:bg-dark-100 transition-colors"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 rounded-lg bg-primary-600/20 flex items-center justify-center">
                            <span className="text-primary-400 font-mono font-semibold">
                              v{version.version}
                            </span>
                          </div>
                          <div>
                            <p className="text-white font-medium">
                              Version {version.version}
                              {version.commitSha && (
                                <span className="text-gray-500 text-sm ml-2 font-mono">
                                  {version.commitSha.substring(0, 7)}
                                </span>
                              )}
                            </p>
                            <p className="text-gray-500 text-sm">
                              {new Date(version.publishedAt).toLocaleDateString()} •{' '}
                              {version.endpointCount} endpoints
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-gray-600">→</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-6">
              <div className="card">
                <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">Quick Links</h3>
                <div className="space-y-2">
                  <Link
                    to={`/projects/${slug}/versions/${versions[0]?.version || '1.0.0'}`}
                    className="flex items-center gap-3 p-3 bg-dark-200 rounded-lg hover:bg-dark-100 transition-colors text-gray-300 hover:text-white"
                  >
                    <span>📖</span>
                    <span>View Documentation</span>
                  </Link>
                  <Link
                    to={`/projects/${slug}/versions/${versions[0]?.version || '1.0.0'}/edit`}
                    className="flex items-center gap-3 p-3 bg-dark-200 rounded-lg hover:bg-dark-100 transition-colors text-gray-300 hover:text-white"
                  >
                    <span>✏️</span>
                    <span>Edit Spec</span>
                  </Link>
                  <Link
                    to={`/projects/${slug}/versions/${versions[0]?.version || '1.0.0'}/comments`}
                    className="flex items-center gap-3 p-3 bg-dark-200 rounded-lg hover:bg-dark-100 transition-colors text-gray-300 hover:text-white"
                  >
                    <span>💬</span>
                    <span>Comments</span>
                  </Link>
                </div>
              </div>

              {currentProject.members && currentProject.members.length > 0 && (
                <div className="card">
                  <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">Team</h3>
                  <div className="space-y-3">
                    {currentProject.members.map((member: any) => (
                      <div key={`${member.userId}-${member.role}`} className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-600 flex items-center justify-center text-white text-sm font-medium">
                          {member.user?.displayName?.[0]?.toUpperCase() || 'U'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-sm truncate">{member.user?.displayName}</p>
                          <p className="text-gray-500 text-xs truncate">{member.user?.email}</p>
                        </div>
                        <span className="text-xs text-gray-500 bg-dark-200 px-2 py-1 rounded">
                          {member.role}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
