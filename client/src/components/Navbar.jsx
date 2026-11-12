import React from 'react';
import { Shield } from 'lucide-react'; // A clean financial icon

const Navbar = () => {
  return (
    <nav className="fixed top-0 w-full z-50 border-b border-slate-800 bg-slate-950/50 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        
        {/* Logo Section */}
        <div className="flex items-center gap-2">
          <Shield className="text-blue-500 w-6 h-6" />
          <span className="text-white font-bold text-xl tracking-tight">
            Treasury <span className="text-blue-500">Intelligence</span>
          </span>
        </div>

        {/* Navigation Links (Minimalist) */}
        <div className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-400">
          <a href="#" className="hover:text-white transition-colors">Features</a>
          <a href="#" className="hover:text-white transition-colors">Solutions</a>
          <a href="#" className="hover:text-white transition-colors">Pricing</a>
        </div>

        {/* Action Button */}
        <div>
          <button className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-2 rounded-lg text-sm font-semibold transition-all shadow-lg shadow-blue-500/20">
            Get Started
          </button>
        </div>

      </div>
    </nav>
  );
};

export default Navbar;