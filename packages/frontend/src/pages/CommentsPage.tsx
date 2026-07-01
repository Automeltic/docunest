import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useProjectStore } from '../stores/projectStore';
import { useAuthStore } from '../stores/authStore';
import { api } from '../lib/api';
import toast from 'react-hot-toast';

interface Comment {
  id: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl?: string;
  };
  endpoint?: {
    id: string;
    method: string;
    path: string;
  };
}

export function CommentsPage() {
  const { slug, version } = useParams<{ slug: string; version: string }>();
  const { user } = useAuthStore();
  const { currentVersion, fetchVersion } = useProjectStore();
  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const [filterEndpoint, setFilterEndpoint] = useState<string>('all');

  useEffect(() => {
    if (slug && version) {
      fetchVersion(slug, version);
    }
  }, [slug, version, fetchVersion]);

  useEffect(() => {
    fetchComments();
  }, [slug, version, filterEndpoint]);

  const fetchComments = async () => {
    try {
      setIsLoading(true);
      const url = filterEndpoint === 'all'
        ? `/projects/${slug}/versions/${version}/comments`
        : `/projects/${slug}/versions/${version}/comments?endpointId=${filterEndpoint}`;
      const response = await api.get(url);
      setComments(response.data);
    } catch (error) {
      toast.error('Failed to fetch comments');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    try {
      const response = await api.post(`/projects/${slug}/versions/${version}/comments`, {
        content: newComment,
      });
      setComments([...comments, response.data]);
      setNewComment('');
      toast.success('Comment added!');
    } catch (error) {
      toast.error('Failed to add comment');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await api.delete(`/projects/${slug}/versions/${version}/comments/${commentId}`);
      setComments(comments.filter(c => c.id !== commentId));
      toast.success('Comment deleted');
    } catch (error) {
      toast.error('Failed to delete comment');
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
              <h1 className="text-lg font-semibold text-white">Comments</h1>
              <p className="text-sm text-gray-500">Version {version}</p>
            </div>
          </div>
          <select
            value={filterEndpoint}
            onChange={(e) => setFilterEndpoint(e.target.value)}
            className="bg-dark-100 border border-gray-700 text-white text-sm rounded-lg px-3 py-2"
          >
            <option value="all">All Endpoints</option>
            {currentVersion?.endpoints?.map((ep) => (
              <option key={ep.id} value={ep.id}>
                {ep.method} {ep.path}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          <form onSubmit={handleSubmitComment} className="card">
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">Add Comment</h3>
            <textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              className="input min-h-[100px] mb-4"
              placeholder="Share your feedback or suggestions..."
            />
            <button type="submit" className="btn btn-primary" disabled={!newComment.trim()}>
              Post Comment
            </button>
          </form>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full"></div>
            </div>
          ) : comments.length === 0 ? (
            <div className="card text-center py-12 text-gray-500">
              <div className="text-5xl mb-4">💬</div>
              <p>No comments yet</p>
              <p className="text-sm mt-1">Be the first to share your feedback</p>
            </div>
          ) : (
            <div className="space-y-4">
              {comments.map((comment) => (
                <div key={comment.id} className="card">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary-600 flex items-center justify-center text-white font-semibold">
                        {comment.user?.displayName?.[0]?.toUpperCase() || 'U'}
                      </div>
                      <div>
                        <p className="text-white font-medium">{comment.user?.displayName}</p>
                        <p className="text-gray-500 text-sm">
                          {new Date(comment.createdAt).toLocaleDateString()} at{' '}
                          {new Date(comment.createdAt).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>
                    {comment.user?.id === user?.id && (
                      <button
                        onClick={() => handleDeleteComment(comment.id)}
                        className="text-gray-600 hover:text-red-400 transition-colors"
                      >
                        🗑️
                      </button>
                    )}
                  </div>
                  {comment.endpoint && (
                    <div className="mb-3 px-3 py-2 bg-dark-200 rounded-lg text-sm">
                      <span className={`font-mono font-semibold ${
                        comment.endpoint.method === 'GET' ? 'text-green-400' :
                        comment.endpoint.method === 'POST' ? 'text-blue-400' :
                        comment.endpoint.method === 'PUT' ? 'text-yellow-400' :
                        comment.endpoint.method === 'DELETE' ? 'text-red-400' : 'text-gray-400'
                      }`}>
                        {comment.endpoint.method}
                      </span>
                      <span className="text-gray-400 ml-2 font-mono">{comment.endpoint.path}</span>
                    </div>
                  )}
                  <p className="text-gray-300 whitespace-pre-wrap">{comment.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
