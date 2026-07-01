import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';

export function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isActive = (path: string) => location.pathname.startsWith(path);

  return (
    <div className="min-h-screen bg-dark-300 flex">
      <aside className="w-64 bg-dark-200 border-r border-gray-800 flex flex-col">
        <div className="p-6 border-b border-gray-800">
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <span className="text-2xl">📚</span>
            Docunest
          </h1>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          <Link
            to="/dashboard"
            className={`flex items-center gap-3 px-4 py-2 rounded-lg transition-colors ${
              isActive('/dashboard')
                ? 'bg-primary-600 text-white'
                : 'text-gray-400 hover:bg-dark-100 hover:text-white'
            }`}
          >
            <span>🏠</span>
            Dashboard
          </Link>

          <Link
            to="/dashboard"
            className={`flex items-center gap-3 px-4 py-2 rounded-lg transition-colors ${
              isActive('/projects')
                ? 'bg-primary-600 text-white'
                : 'text-gray-400 hover:bg-dark-100 hover:text-white'
            }`}
          >
            <span>📁</span>
            Projects
          </Link>

          {user?.role === 'ADMIN' && (
            <Link
              to="/admin"
              className={`flex items-center gap-3 px-4 py-2 rounded-lg transition-colors ${
                isActive('/admin')
                  ? 'bg-primary-600 text-white'
                  : 'text-gray-400 hover:bg-dark-100 hover:text-white'
              }`}
            >
              <span>⚙️</span>
              Admin
            </Link>
          )}
        </nav>

        <div className="p-4 border-t border-gray-800">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-primary-600 flex items-center justify-center text-white font-semibold">
              {user?.displayName?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-white text-sm font-medium truncate">
                {user?.displayName || 'User'}
              </p>
              <p className="text-gray-500 text-xs truncate">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-dark-100 text-gray-400 hover:text-white rounded-lg transition-colors"
          >
            <span>🚪</span>
            Logout
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
