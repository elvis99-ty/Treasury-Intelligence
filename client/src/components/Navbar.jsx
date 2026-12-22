import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ArrowRight } from 'lucide-react';
import Logo from './Logo';

const Navbar = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const isAuthPage = location.pathname.startsWith('/auth');

  const navLinks = [
    { label: 'Platform', href: '/#platform' },
    { label: 'Accounting Engine', href: '/#engine' },
    { label: 'How It Works', href: '/#workflow' },
    { label: 'Pricing', href: '/#pricing' },
    { label: 'Security', href: '/#security' },
  ];

  return (
    <nav className="fixed top-0 inset-x-0 z-50 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand Logo -> Home */}
        <Link to="/" className="flex items-center shrink-0" onClick={() => setMobileOpen(false)}>
          <Logo size="sm" variant="full" isDarkMode={true} />
        </Link>

        {/* Desktop Section Links */}
        {!isAuthPage && (
          <div className="hidden lg:flex items-center gap-7 text-xs font-semibold text-slate-400">
            {navLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="hover:text-white transition-colors"
              >
                {item.label}
              </a>
            ))}
          </div>
        )}

        {/* Desktop Actions */}
        <div className="hidden sm:flex items-center gap-2.5">
          {isAuthPage ? (
            <Link
              to="/"
              className="px-4 py-2 rounded-xl border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white hover:border-slate-700 transition-all"
            >
              ← Back to Overview
            </Link>
          ) : (
            <>
              <Link
                to="/auth?mode=login"
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 transition-all"
              >
                Sign In
              </Link>
              <Link
                to="/auth?mode=register"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all"
              >
                Get Started Free
                <ArrowRight size={13} />
              </Link>
            </>
          )}
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="sm:hidden p-2 rounded-xl border border-slate-800 text-slate-300 hover:text-white"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="sm:hidden border-t border-slate-800 bg-slate-950 px-4 py-4 space-y-3">
          {!isAuthPage && (
            <div className="flex flex-col space-y-1">
              {navLinks.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-900 hover:text-white"
                >
                  {item.label}
                </a>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
            {isAuthPage ? (
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="w-full text-center px-4 py-2.5 rounded-xl border border-slate-800 text-xs font-semibold text-slate-200"
              >
                ← Back to Overview
              </Link>
            ) : (
              <>
                <Link
                  to="/auth?mode=login"
                  onClick={() => setMobileOpen(false)}
                  className="w-full text-center px-4 py-2.5 rounded-xl border border-slate-800 text-xs font-semibold text-slate-200"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth?mode=register"
                  onClick={() => setMobileOpen(false)}
                  className="w-full text-center px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                >
                  Get Started Free
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
