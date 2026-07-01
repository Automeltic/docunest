import { useEffect, useRef, useCallback, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { useProjectStore } from '../stores/projectStore';
import { useEditorStore } from '../stores/editorStore';
import { socketApi } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import toast from 'react-hot-toast';
import YAML from 'yaml';

export function EditorPage() {
  const { slug, version } = useParams<{ slug: string; version: string }>();
  const { currentVersion, fetchVersion, publishVersion } = useProjectStore();
  const { content, setContent, setOriginalContent, collaborators, isDirty } = useEditorStore();
  const { token } = useAuthStore();
  const socketRef = useRef<any>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (slug && version) {
      fetchVersion(slug, version);
    }
  }, [slug, version, fetchVersion]);

  useEffect(() => {
    if (currentVersion?.spec) {
      const specContent = typeof currentVersion.spec === 'string' 
        ? currentVersion.spec 
        : YAML.stringify(currentVersion.spec);
      setOriginalContent(specContent);
    }
  }, [currentVersion, setOriginalContent]);

  useEffect(() => {
    if (token && slug && version) {
      const socket = socketApi.connect(token);
      socketRef.current = socket;

      if (socket.connected) {
        socket.emit('doc:join', { projectSlug: slug, version, token });
      } else {
        socket.on('connect', () => {
          socket.emit('doc:join', { projectSlug: slug, version, token });
        });
      }

      return () => {
        socket.emit('doc:leave', { projectSlug: slug, version });
        socketApi.disconnect();
      };
    }
  }, [token, slug, version]);

  const handleEditorChange = useCallback((value: string | undefined) => {
    if (value !== undefined) {
      setContent(value);
    }
  }, [setContent]);

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      let spec;
      try {
        spec = YAML.parse(content);
      } catch {
        spec = JSON.parse(content);
      }

      await publishVersion(slug!, { version: version!, spec });
      setOriginalContent(content);
      toast.success('Spec saved successfully!');
    } catch (error: any) {
      if (error?.response?.data?.error?.code === 'VERSION_EXISTS') {
        toast.error('Version already exists. Create a new version to update.');
      } else {
        toast.error(error?.response?.data?.error?.message || 'Failed to save');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col">
      <div className="p-4 border-b border-gray-800 bg-dark-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to={`/projects/${slug}/versions/${version}`} className="text-gray-500 hover:text-white transition-colors">
              ← Back
            </Link>
            <div>
              <h1 className="text-lg font-semibold text-white">
                Editing: {currentVersion?.spec?.info?.title || slug}
              </h1>
              <p className="text-sm text-gray-500">Version {version}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {collaborators.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-400">Collaborators:</span>
                <div className="flex -space-x-2">
                  {collaborators.slice(0, 5).map((c) => (
                    <div
                      key={c.userId}
                      className="w-8 h-8 rounded-full bg-primary-600 flex items-center justify-center text-white text-xs border-2 border-dark-200"
                      title={c.displayName}
                    >
                      {c.displayName[0].toUpperCase()}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {isDirty && (
              <span className="text-sm text-yellow-500">● Unsaved</span>
            )}
            <button onClick={handleSave} disabled={isSaving || !isDirty} className="btn btn-primary">
              {isSaving ? 'Saving...' : 'Save & Publish'}
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        <Editor
          height="100%"
          defaultLanguage="yaml"
          theme="vs-dark"
          value={content}
          onChange={handleEditorChange}
          options={{
            minimap: { enabled: true },
            fontSize: 14,
            fontFamily: "'Fira Code', monospace",
            lineNumbers: 'on',
            renderWhitespace: 'selection',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            wordWrap: 'on',
          }}
        />
      </div>
    </div>
  );
}
