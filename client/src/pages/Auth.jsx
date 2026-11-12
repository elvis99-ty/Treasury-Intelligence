import React, { useState } from 'react';
import { Shield, ArrowRight, Mail, Lock, User } from 'lucide-react';

const Auth = () => {
  const [isLogin, setIsLogin] = useState(true);

  return (
    <div className="min-h-screen bg-slate-950 flex">
      {/* Left Side: Branding (Hidden on mobile) */}
      <div className="hidden lg:flex w-1/2 bg-blue-600 p-12 flex-col justify-between text-white relative overflow-hidden">
        <div className="z-10">
          <div className="flex items-center gap-2 mb-12">
            <Shield className="w-8 h-8 fill-white" />
            <span className="text-2xl font-bold">Treasury Intelligence</span>
          </div>
          <h2 className="text-5xl font-black leading-tight">
            The standard in <br /> 
            <span className="text-blue-200">Financial Control.</span>
          </h2>
          <p className="mt-6 text-blue-100 text-lg max-w-md">
            Built with the precision of Dynamics 365, designed for the speed of the modern web. 
            Secure your assets with enterprise-grade intelligence.
          </p>
        </div>
        
        {/* Decorative Grid/Circle */}
        <div className="absolute -bottom-20 -left-20 w-96 h-96 bg-blue-500 rounded-full opacity-50 blur-3xl"></div>
      </div>

      {/* Right Side: Forms */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8">
        <div className="w-full max-w-md space-y-8">
          <div className="text-center lg:text-left">
            <h2 className="text-3xl font-bold text-white">
              {isLogin ? 'Welcome Back' : 'Create Account'}
            </h2>
            <p className="text-slate-400 mt-2">
              {isLogin ? 'Access your treasury dashboard' : 'Initialize your corporate ledger'}
            </p>
          </div>

          <form className="space-y-4">
            {!isLogin && (
              <div className="relative">
                <User className="absolute left-3 top-3 w-5 h-5 text-slate-500" />
                <input type="text" placeholder="Full Name" className="w-full bg-slate-900 border border-slate-800 rounded-lg py-2.5 pl-10 pr-4 text-white focus:outline-none focus:border-blue-500 transition-all" />
              </div>
            )}
            <div className="relative">
              <Mail className="absolute left-3 top-3 w-5 h-5 text-slate-500" />
              <input type="email" placeholder="Corporate Email" className="w-full bg-slate-900 border border-slate-800 rounded-lg py-2.5 pl-10 pr-4 text-white focus:outline-none focus:border-blue-500 transition-all" />
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-3 w-5 h-5 text-slate-500" />
              <input type="password" placeholder="Password" className="w-full bg-slate-900 border border-slate-800 rounded-lg py-2.5 pl-10 pr-4 text-white focus:outline-none focus:border-blue-500 transition-all" />
            </div>
            
            <button className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-lg transition-all flex items-center justify-center gap-2">
              {isLogin ? 'Sign In' : 'Get Started'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="text-center">
            <button 
              onClick={() => setIsLogin(!isLogin)}
              className="text-slate-400 hover:text-white text-sm transition-colors"
            >
              {isLogin ? "Don't have an account? Register" : "Already have an account? Login"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;