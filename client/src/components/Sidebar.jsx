import React from 'react';
import { 
  LayoutDashboard, 
  Wallet, 
  ArrowUpRight, 
  Settings, 
  LogOut, 
  ShieldCheck 
} from 'lucide-react';

const Sidebar = () => {
  const menuItems = [
    { icon: <LayoutDashboard size={20} />, label: 'Overview', active: true },
    { icon: <Wallet size={20} />, label: 'Treasury' },
    { icon: <ArrowUpRight size={20} />, label: 'Transactions' },
    { icon: <Settings size={20} />, label: 'Security' },
  ];

  const handleLogout = () => {
    // Clear the handshake token and session
    localStorage.removeItem('userInfo');
    window.location.href = '/';
  };

  return (
    <div className="h-screen w-64 bg-slate-900 border-r border-slate-800 flex flex-col p-6 fixed left-0 top-0 z-50">
      {/* Brand Header */}
      <div className="flex items-center gap-3 mb-10 px-2">
        <ShieldCheck className="text-emerald-500" size={28} />
        <h1 className="text-sm font-black tracking-tighter leading-none uppercase text-white">
          TREASURY<br/>INTELLIGENCE
        </h1>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-2">
        {menuItems.map((item, idx) => (
          <button
            key={idx}
            className={`w-full flex items-center gap-4 px-4 py-3 rounded-xl transition-all group ${
              item.active 
                ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' 
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className={item.active ? 'text-emerald-500' : 'text-slate-500 group-hover:text-emerald-400'}>
              {item.icon}
            </span>
            <span className="text-[11px] font-bold uppercase tracking-widest">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Bottom Actions */}
      <div className="pt-6 border-t border-slate-800">
        <button 
          onClick={handleLogout}
          className="w-full flex items-center gap-4 px-4 py-3 text-slate-500 hover:text-red-400 transition-colors group"
        >
          <LogOut size={20} className="group-hover:rotate-180 transition-transform duration-500" />
          <span className="text-[11px] font-bold uppercase tracking-widest">Terminate Session</span>
        </button>
      </div>
    </div>
  );
};

export default Sidebar;