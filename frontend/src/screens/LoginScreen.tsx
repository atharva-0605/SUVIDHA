import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, ArrowRight, Loader2, AlertCircle, Building2, UserPlus } from 'lucide-react';
import suvidhaLogo from '../assets/suvidha-logo.svg';
import { Footer } from '../components/Footer';
import { useAuth } from '../context/AuthContext';

interface LoginScreenProps {
  onNavigate: (path: '/register' | '/accept-invite') => void;
  onSuccess: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onNavigate, onSuccess }) => {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      await login(trimmedEmail, password);
      onSuccess();
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 relative overflow-x-clip flex flex-col">
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-gradient-to-b from-amber-50/70 to-transparent -z-10" />
      <div className="flex-1 flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-md space-y-5 animate-fade-in">
        {/* Brand Header */}
        <div className="text-center space-y-1.5">
          <a href="/" className="inline-flex items-center justify-center space-x-2.5 group">
            <img src={suvidhaLogo} alt="SUVIDHA Logo" className="w-9 h-9 object-contain logo-spin-hover" />
            <span className="text-2xl font-black tracking-tight text-slate-900 group-hover:text-amber-700 transition-colors">SUVIDHA</span>
          </a>
          <p className="text-xs font-medium text-slate-500">
            Shared Industrial Intelligence Platform for MSMEs
          </p>
        </div>

        {/* Sign-in Card */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-[0_8px_30px_-10px_rgba(15,23,42,0.08)] space-y-5">
          <div>
            <h1 className="text-xl font-extrabold text-gray-900">Sign in to your factory</h1>
            <p className="text-xs text-slate-500 mt-1">
              Use your Senior or Operator account. Your workspace role is verified automatically.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start space-x-2" role="alert">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-bold text-slate-700">
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 text-sm text-gray-900 outline-none transition-all"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-xs font-bold text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 text-sm text-gray-900 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white font-bold text-sm shadow-sm shadow-amber-500/25 transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="py-2.5 px-3 rounded-xl border border-slate-200 hover:border-amber-300 hover:bg-amber-50/50 text-xs font-semibold text-slate-700 flex items-center justify-center space-x-1.5 transition-all cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-amber-600" />
              <span>Register Factory</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/accept-invite')}
              className="py-2.5 px-3 rounded-xl border border-slate-200 hover:border-amber-300 hover:bg-amber-50/50 text-xs font-semibold text-slate-700 flex items-center justify-center space-x-1.5 transition-all cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-amber-600" />
              <span>Accept Invitation</span>
            </button>
          </div>
        </div>
      </div>
      </div>
      <Footer compact />
    </div>
  );
};
