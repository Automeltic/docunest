import { useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import SwaggerUI from 'swagger-ui-react';
import 'swagger-ui/dist/swagger-ui.css';
import { useProjectStore } from '../stores/projectStore';

export function VersionPage() {
  const { slug, version } = useParams<{ slug: string; version: string }>();
  const { currentVersion, fetchVersion, isLoading } = useProjectStore();

  useEffect(() => {
    if (slug && version) {
      fetchVersion(slug, version);
    }
  }, [slug, version, fetchVersion]);

  return (
    <div className="h-full flex flex-col">
      <div className="p-4 border-b border-gray-800 bg-dark-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to={`/projects/${slug}`} className="text-gray-500 hover:text-white transition-colors">
              ← Back
            </Link>
            <div>
              <h1 className="text-lg font-semibold text-white">
                {currentVersion?.spec?.info?.title || slug}
              </h1>
              <p className="text-sm text-gray-500">
                Version {version}
                {currentVersion?.commitSha && (
                  <span className="ml-2 font-mono">{currentVersion.commitSha.substring(0, 7)}</span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/projects/${slug}/versions/${version}/edit`}
              className="btn btn-outline text-sm"
            >
              Edit
            </Link>
            <Link
              to={`/projects/${slug}/versions/${version}/comments`}
              className="btn btn-secondary text-sm"
            >
              💬 Comments
            </Link>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full"></div>
          </div>
        ) : currentVersion?.spec ? (
          <SwaggerUI
            spec={currentVersion.spec}
            docExpansion="list"
            defaultModelsExpandDepth={1}
          />
        ) : (
          <div className="flex items-center justify-center h-full text-gray-500">
            <div className="text-center">
              <div className="text-6xl mb-4">📄</div>
              <p>No spec available for this version</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
