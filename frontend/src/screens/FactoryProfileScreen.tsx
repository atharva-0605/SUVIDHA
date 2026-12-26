import React, { useState, useEffect } from 'react';
import {
  Building2,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Info,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getFactoryProfile, updateFactoryProfile, getCbamStatus } from '../utils/api';

const UDYAM_REGEX = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;

export const FactoryProfileScreen: React.FC = () => {
  const { role, reloadProfile } = useAuth();
  const isSenior = role === 'SENIOR';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cbamBadge, setCbamBadge] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('');
  const [location, setLocation] = useState('');
  const [state, setState] = useState('');
  const [employeeCount, setEmployeeCount] = useState('');
  const [turnoverBand, setTurnoverBand] = useState('');
  const [monthlyKwh, setMonthlyKwh] = useState('');
  const [udyamNumber, setUdyamNumber] = useState('');
  const [exportsToEu, setExportsToEu] = useState(false);
  const [udyamStatus, setUdyamStatus] = useState<string>('not_provided');

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [profRes, cbamRes] = await Promise.all([
          getFactoryProfile(),
          getCbamStatus().catch(() => null),
        ]);
        if (!active) return;
        const p = profRes.profile;
        setName(p.name || '');
        setIndustry(p.industry || '');
        setLocation(p.location || '');
        setState(p.state || '');
        setEmployeeCount(p.employee_count !== null && p.employee_count !== undefined ? String(p.employee_count) : '');
        setTurnoverBand(p.annual_turnover_band || '');
        setMonthlyKwh(p.monthly_kwh !== null && p.monthly_kwh !== undefined ? String(p.monthly_kwh) : '');
        setUdyamNumber(p.udyam_number || '');
        setExportsToEu(Boolean(p.exports_to_eu));
        setUdyamStatus(p.udyam_verification_status || 'not_provided');
        setCbamBadge(cbamRes?.badge || null);
      } catch (err: any) {
        if (active) setError(err?.message || 'Failed to load factory profile.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSenior) return;
    setError(null);
    setSuccess(null);

    const cleanUdyam = udyamNumber.trim().toUpperCase();
    if (cleanUdyam && !UDYAM_REGEX.test(cleanUdyam)) {
      setError('UDYAM number must match format UDYAM-XX-00-0000000.');
      return;
    }

    setSaving(true);
    try {
      const res = await updateFactoryProfile({
        name: name.trim(),
        industry: industry.trim(),
        location: location.trim(),
        state: state.trim() || null,
        employeeCount: employeeCount.trim() ? Number(employeeCount) : null,
        turnoverBand: turnoverBand.trim() || null,
        monthlyKwh: monthlyKwh.trim() ? Number(monthlyKwh) : null,
        udyamNumber: cleanUdyam || null,
        exportsToEu,
      });
      setUdyamStatus(res.profile.udyam_verification_status);
      const cbamRes = await getCbamStatus().catch(() => null);
      if (cbamRes?.badge) setCbamBadge(cbamRes.badge);
      await reloadProfile();
      setSuccess('Factory profile updated successfully.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save factory profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto py-16 flex items-center justify-center space-x-2 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-amber-600" />
        <span>Loading factory profile...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-amber-700 font-mono text-xs uppercase tracking-wider font-bold">
            <Building2 className="w-4 h-4 text-amber-600" />
            <span>Factory Settings</span>
          </div>
          <h2 className="text-2xl font-extrabold text-gray-900 mt-1">Factory Profile</h2>
          <p className="text-xs text-slate-500 mt-1">
            {isSenior
              ? 'Manage your registered factory details stored in PostgreSQL.'
              : 'Read-only view of your assigned factory profile.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isSenior && (
            <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              <span>Read-Only (Operator)</span>
            </span>
          )}
          {cbamBadge && (
            <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
              <span>{cbamBadge}</span>
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Factory Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!isSenior}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 disabled:text-slate-600 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Industry / Sector</label>
            <input
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              disabled={!isSenior}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 disabled:text-slate-600 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">City / Industrial Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              disabled={!isSenior}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 disabled:text-slate-600 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">State</label>
            <input
              type="text"
              value={state}
              onChange={(e) => setState(e.target.value)}
              disabled={!isSenior}
              placeholder="Not specified"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 disabled:text-slate-600 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Employee Count</label>
            <input
              type="number"
              min={0}
              value={employeeCount}
              onChange={(e) => setEmployeeCount(e.target.value)}
              disabled={!isSenior}
              placeholder="Not specified"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 disabled:text-slate-600 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Annual Turnover Band</label>
            <select
              value={turnoverBand}
              onChange={(e) => setTurnoverBand(e.target.value)}
              disabled={!isSenior}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 disabled:text-slate-600 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
            >
              <option value="">Not specified</option>
              <option value="Micro (< ₹5 Cr)">Micro (&lt; ₹5 Cr)</option>
              <option value="₹5 Cr – ₹10 Cr">₹5 Cr – ₹10 Cr</option>
              <option value="₹10 Cr – ₹50 Cr">₹10 Cr – ₹50 Cr</option>
              <option value="Medium (> ₹50 Cr)">Medium (&gt; ₹50 Cr)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Monthly Electricity Usage (kWh)</label>
            <input
              type="number"
              min={0}
              step="any"
              value={monthlyKwh}
              onChange={(e) => setMonthlyKwh(e.target.value)}
              disabled={!isSenior}
              placeholder="Not available"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 disabled:text-slate-600 focus:bg-white focus:border-amber-500 text-sm outline-none transition-all"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">UDYAM Registration Number (Optional)</label>
            <input
              type="text"
              value={udyamNumber}
              onChange={(e) => setUdyamNumber(e.target.value.toUpperCase())}
              disabled={!isSenior}
              placeholder="UDYAM-XX-00-0000000"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 disabled:text-slate-600 focus:bg-white focus:border-amber-500 text-sm font-mono outline-none transition-all"
            />
            <p className="text-[11px] text-slate-500 flex items-center space-x-1.5">
              <Info className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span>
                Status:{' '}
                <strong>
                  {udyamStatus === 'format_only_not_gov_verified'
                    ? 'Format validated only — not government verified'
                    : 'Not provided'}
                </strong>
              </span>
            </p>
          </div>
        </div>

        <label className="inline-flex items-center space-x-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={exportsToEu}
            onChange={(e) => setExportsToEu(e.target.checked)}
            disabled={!isSenior}
            className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
          />
          <span>Exports directly or indirectly to the European Union</span>
        </label>

        {isSenior && (
          <div className="pt-3 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white font-bold text-xs shadow-sm shadow-amber-500/25 flex items-center space-x-2 transition-all cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        )}
      </form>
    </div>
  );
};
