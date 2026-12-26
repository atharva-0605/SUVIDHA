import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Building2,
  User,
  Mail,
  Lock,
  MapPin,
  Factory,
  ArrowLeft,
  ArrowRight,
  Loader2,
  AlertCircle,
  Info,
} from 'lucide-react';
import suvidhaLogo from '../assets/suvidha-logo.svg';
import { Footer } from '../components/Footer';
import { useAuth } from '../context/AuthContext';

interface RegisterFactoryScreenProps {
  onNavigateLogin: () => void;
  onSuccess: () => void;
}

const UDYAM_REGEX = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;

export const RegisterFactoryScreen: React.FC<RegisterFactoryScreenProps> = ({
  onNavigateLogin,
  onSuccess,
}) => {
  const { registerFactory } = useAuth();
  const [factoryName, setFactoryName] = useState('');
  const [industry, setIndustry] = useState('');
  const [location, setLocation] = useState('');
  const [state, setState] = useState('');
  const [employeeCount, setEmployeeCount] = useState('');
  const [turnoverBand, setTurnoverBand] = useState('');
  const [udyamNumber, setUdyamNumber] = useState('');
  const [exportsToEu, setExportsToEu] = useState(false);

  const [seniorFullName, setSeniorFullName] = useState('');
  const [seniorEmail, setSeniorEmail] = useState('');
  const [seniorPassword, setSeniorPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (factoryName.trim().length < 2) {
      setError('Factory name must be at least 2 characters.');
      return;
    }
    if (industry.trim().length < 2) {
      setError('Industry / sector is required.');
      return;
    }
    if (location.trim().length < 2) {
      setError('Factory location is required.');
      return;
    }
    const cleanUdyam = udyamNumber.trim().toUpperCase();
    if (cleanUdyam && !UDYAM_REGEX.test(cleanUdyam)) {
      setError('UDYAM number must match format UDYAM-XX-00-0000000.');
      return;
    }
    if (seniorFullName.trim().length < 2) {
      setError('Senior account full name is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(seniorEmail.trim())) {
      setError('Please enter a valid work email address.');
      return;
    }
    if (seniorPassword.length < 10 || !/[A-Za-z]/.test(seniorPassword) || !/\d/.test(seniorPassword)) {
      setError('Password must be at least 10 characters and include letters and numbers.');
      return;
    }
    if (seniorPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const parsedEmployees = employeeCount.trim() ? Number(employeeCount) : undefined;
    if (parsedEmployees !== undefined && (!Number.isInteger(parsedEmployees) || parsedEmployees < 1)) {
      setError('Employee count must be a positive whole number.');
      return;
    }

    setIsSubmitting(true);
    try {
      await registerFactory({
        factoryName: factoryName.trim(),
        industry: industry.trim(),
        location: location.trim(),
        state: state.trim() || undefined,
        employeeCount: parsedEmployees,
        turnoverBand: turnoverBand.trim() || undefined,
        exportsToEu,
        udyamNumber: cleanUdyam || undefined,
        seniorFullName: seniorFullName.trim(),
        seniorEmail: seniorEmail.trim().toLowerCase(),
        seniorPassword,
      });
      onSuccess();
    } catch (err: any) {
      setError(err?.message || 'Registration failed. Please review your details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 relative overflow-x-clip flex flex-col">
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-gradient-to-b from-amber-50/70 to-transparent -z-10" />
      <div className="flex-1 flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-2xl space-y-5 animate-fade-in">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center space-x-2.5">
            <img src={suvidhaLogo} alt="SUVIDHA Logo" className="w-8 h-8 object-contain" />
            <span className="text-2xl font-black tracking-tight text-gray-900">SUVIDHA</span>
          </div>
          <button
            type="button"
            onClick={onNavigateLogin}
            className="text-xs font-semibold text-slate-600 hover:text-amber-700 flex items-center space-x-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sign In</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-8 shadow-[0_8px_30px_-10px_rgba(15,23,42,0.08)] space-y-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">Register your Factory</h1>
            <p className="text-xs text-slate-500 mt-1">
              Creates your factory workspace and its initial authorized Senior administrator account.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start space-x-2" role="alert">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            {/* Factory Details */}
            <div className="space-y-3.5">
              <div className="flex items-center space-x-2 text-xs font-mono font-bold uppercase tracking-wider text-amber-700 border-b border-slate-100 pb-2">
                <Building2 className="w-4 h-4" />
                <span>Factory Details</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Factory Name *</label>
                  <div className="relative">
                    <Factory className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={factoryName}
                      onChange={(e) => setFactoryName(e.target.value)}
                      placeholder="Registered unit name"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Industry / Sector *</label>
                  <input
                    type="text"
                    required
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="e.g. Precision Machining"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">City / Industrial Area *</label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Pune MIDC"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">State (Optional)</label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="e.g. Maharashtra"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Employee Count (Optional)</label>
                  <input
                    type="number"
                    min={1}
                    value={employeeCount}
                    onChange={(e) => setEmployeeCount(e.target.value)}
                    placeholder="e.g. 25"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Annual Turnover Band (Optional)</label>
                  <select
                    value={turnoverBand}
                    onChange={(e) => setTurnoverBand(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
                  >
                    <option value="">Not specified</option>
                    <option value="Micro (< ₹5 Cr)">Micro (&lt; ₹5 Cr)</option>
                    <option value="₹5 Cr – ₹10 Cr">₹5 Cr – ₹10 Cr</option>
                    <option value="₹10 Cr – ₹50 Cr">₹10 Cr – ₹50 Cr</option>
                    <option value="Medium (> ₹50 Cr)">Medium (&gt; ₹50 Cr)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">UDYAM Number (Optional)</label>
                  <input
                    type="text"
                    value={udyamNumber}
                    onChange={(e) => setUdyamNumber(e.target.value.toUpperCase())}
                    placeholder="UDYAM-XX-00-0000000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm font-mono outline-none transition-all"
                  />
                  <p className="text-[10px] text-slate-500 flex items-center space-x-1">
                    <Info className="w-3 h-3 shrink-0" />
                    <span>Format validation only — not government verified.</span>
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center space-x-2 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={exportsToEu}
                  onChange={(e) => setExportsToEu(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span>Our factory exports goods directly or indirectly to the European Union</span>
              </label>
            </div>

            {/* Initial Senior Account */}
            <div className="space-y-3.5">
              <div className="flex items-center space-x-2 text-xs font-mono font-bold uppercase tracking-wider text-amber-700 border-b border-slate-100 pb-2">
                <User className="w-4 h-4" />
                <span>Initial Senior Account</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={seniorFullName}
                    onChange={(e) => setSeniorFullName(e.target.value)}
                    placeholder="Authorized Senior / Owner"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Work Email *</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={seniorEmail}
                      onChange={(e) => setSeniorEmail(e.target.value)}
                      placeholder="owner@company.com"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Password *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={seniorPassword}
                      onChange={(e) => setSeniorPassword(e.target.value)}
                      placeholder="Min 10 chars, letter & number"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Confirm Password *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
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
                  <span>Creating Factory Workspace...</span>
                </>
              ) : (
                <>
                  <span>Create Factory & Senior Account</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
      </div>
      <Footer compact />
    </div>
  );
};
