import { Link, useLocation } from 'react-router-dom';
import { Layers } from 'lucide-react';

export default function Layout({ children }) {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <nav className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            <Link to="/" className="flex items-center gap-2 text-gray-900 hover:text-primary-600 transition-colors duration-150">
              <Layers className="w-5 h-5 text-primary-600" />
              <span className="font-semibold text-sm">Section Canvas</span>
            </Link>
            <div className="flex items-center gap-1">
              <NavLink to="/" active={location.pathname === '/'}>Canvas Demo</NavLink>
            </div>
          </div>
        </div>
      </nav>
      <main className="flex-1 flex flex-col">{children}</main>
    </div>
  );
}

function NavLink({ to, active, children }) {
  return (
    <Link
      to={to}
      className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors duration-150 ${
        active
          ? 'bg-primary-50 text-primary-700'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
      }`}
    >
      {children}
    </Link>
  );
}
