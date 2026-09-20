import React, { useState, useEffect } from 'react';
import { 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  Wrench, 
  History, 
  Clock, 
  User, 
  Plus, 
  Trash2, 
  Save, 
  ShieldCheck, 
  Languages, 
  FileText, 
  GitCommit,
  Check,
  HelpCircle
} from 'lucide-react';
import { StructuredGuide, ProcedureVersion } from '../types';
import { getDraftGuides, getGuides, reviewGuide, updateGuide, getGuideHistory } from '../utils/api';
import { SupportedLanguage } from '../utils/i18n';

interface ReviewQueueProps {
  currentRole: 'senior' | 'operator';
  currentLanguage?: SupportedLanguage;
  onProcedureVerified?: () => void;
}

export const ReviewQueue: React.FC<ReviewQueueProps> = ({
  currentRole,
  currentLanguage,
  onProcedureVerified,
}) => {
  const [drafts, setDrafts] = useState<StructuredGuide[]>([]);
  const [verifiedGuides, setVerifiedGuides] = useState<StructuredGuide[]>([]);
  const [selectedGuide, setSelectedGuide] = useState<StructuredGuide | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Editing state for selected draft
  const [editTask, setEditTask] = useState('');
  const [editMachine, setEditMachine] = useState('');
  const [editSteps, setEditSteps] = useState<string[]>([]);
  const [editWarnings, setEditWarnings] = useState<string[]>([]);
  const [editTools, setEditTools] = useState<string[]>([]);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  // Version History state
  const [viewHistoryGuideId, setViewHistoryGuideId] = useState<string | null>(null);
  const [historyList, setHistoryList] = useState<ProcedureVersion[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Active review sub-tab
  const [reviewTab, setReviewTab] = useState<'pending' | 'verified_history'>('pending');

  const isSelectedGuideRequest = Boolean(
    selectedGuide?.tags?.includes('knowledge_request') || 
    selectedGuide?.worker_role?.includes('Knowledge Need') || 
    selectedGuide?.task?.startsWith('[Operator Request]')
  );

  const loadData = async () => {
    try {
      setLoading(true);
      const draftRes = await getDraftGuides();
      setDrafts(draftRes.drafts || []);

      const allRes = await getGuides();
      const verified = (allRes.guides || []).filter((g) => g.status === 'verified');
      setVerifiedGuides(verified);

      if (draftRes.drafts && draftRes.drafts.length > 0) {
        initSelection(draftRes.drafts[0]);
      } else {
        setSelectedGuide(null);
      }
    } catch (err) {
      console.error('Failed to load review queue:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const initSelection = (guide: StructuredGuide) => {
    setSelectedGuide(guide);
    setEditTask(guide.task);
    setEditMachine(guide.machine_or_area);
    setEditSteps([...guide.steps]);
    setEditWarnings([...guide.warnings]);
    setEditTools([...guide.tools_required]);
  };

  const handleApprove = async () => {
    if (!selectedGuide || currentRole !== 'senior') return;
    try {
      // 1. Save any inline edits first
      await updateGuide(selectedGuide.id, {
        task: editTask,
        machine_or_area: editMachine,
        steps: editSteps,
        warnings: editWarnings,
        tools_required: editTools,
      }, 'Senior Plant Superintendent', 'Verified by Senior Supervisor');

      // 2. Approve procedure
      await reviewGuide(selectedGuide.id, 'approve', 'Senior Plant Superintendent');
      setActionMessage(`✓ Procedure "${editTask}" approved and verified into Factory Brain!`);
      setTimeout(() => setActionMessage(null), 5000);
      await loadData();
      if (onProcedureVerified) onProcedureVerified();
    } catch (err: any) {
      alert(err.message || 'Approval failed');
    }
  };

  const handleReject = async () => {
    if (!selectedGuide || currentRole !== 'senior') return;
    try {
      await reviewGuide(selectedGuide.id, 'reject', 'Senior Plant Superintendent', rejectReason);
      setShowRejectModal(false);
      setRejectReason('');
      setActionMessage(`Procedure rejected.`);
      setTimeout(() => setActionMessage(null), 5000);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Rejection failed');
    }
  };

  const handleSaveEditsOnly = async () => {
    if (!selectedGuide) return;
    try {
      await updateGuide(selectedGuide.id, {
        task: editTask,
        machine_or_area: editMachine,
        steps: editSteps,
        warnings: editWarnings,
        tools_required: editTools,
      }, currentRole === 'senior' ? 'Senior Plant Superintendent' : 'Operator', 'Inline draft adjustments');

      setActionMessage('✓ Draft changes saved.');
      setTimeout(() => setActionMessage(null), 3000);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Save failed');
    }
  };

  const loadHistoryForGuide = async (id: string) => {
    try {
      setLoadingHistory(true);
      setViewHistoryGuideId(id);
      const res = await getGuideHistory(id);
      setHistoryList(res.history || []);
    } catch (err) {
      console.error('Failed to load history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Top Banner: Role Mode Context */}
      <div className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
        currentRole === 'senior'
          ? 'bg-amber-50/70 border-amber-200 text-amber-900'
          : 'bg-slate-50 border-slate-200 text-slate-700'
      }`}>
        <div className="flex items-center space-x-3">
          <ShieldCheck className={`w-6 h-6 shrink-0 ${currentRole === 'senior' ? 'text-amber-600' : 'text-slate-500'}`} />
          <div>
            <h4 className="text-sm font-bold">
              {currentRole === 'senior' ? 'Senior Supervisor Authorization Active' : 'Junior Operator Mode (Read-Only Review)'}
            </h4>
            <p className="text-xs opacity-90">
              {currentRole === 'senior'
                ? 'You have full authorization to edit steps inline, verify procedures into the Brain, or reject unverified drafts.'
                : 'Procedures can be inspected, but only a Senior Supervisor can approve or reject drafts for factory-wide use.'}
            </p>
          </div>
        </div>

        {/* Sub-tab Navigation */}
        <div className="flex items-center space-x-2 bg-white/80 p-1 rounded-lg border border-slate-200/80 shrink-0">
          <button
            onClick={() => setReviewTab('pending')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              reviewTab === 'pending'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Pending Drafts ({drafts.length})
          </button>
          <button
            onClick={() => setReviewTab('verified_history')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              reviewTab === 'verified_history'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Verified Procedures ({verifiedGuides.length})
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center space-x-2 animate-screen-enter">
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{actionMessage}</span>
        </div>
      )}

      {/* Main Review Section */}
      {reviewTab === 'pending' ? (
        drafts.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-slate-300">
            <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">Review Queue is Clean!</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
              There are no pending draft procedures. All captured voice notes have been verified and indexed into the factory brain.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left Column: Draft Queue List (4 cols) */}
            <div className="lg:col-span-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Awaiting Verification ({drafts.length})
              </h3>
              <div className="space-y-2">
                {drafts.map((d) => {
                  const isSelected = selectedGuide?.id === d.id;
                  const isReq = d.tags?.includes('knowledge_request') || 
                                d.worker_role?.includes('Knowledge Need') || 
                                d.task?.startsWith('[Operator Request]');
                  return (
                    <div
                      key={d.id}
                      onClick={() => initSelection(d)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? isReq
                            ? 'border-purple-500 bg-purple-50/40 shadow-xs ring-1 ring-purple-400/20'
                            : 'border-amber-500 bg-amber-50/40 shadow-xs ring-1 ring-amber-400/20'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        {isReq ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200 flex items-center space-x-1">
                            <HelpCircle className="w-2.5 h-2.5 text-purple-600" />
                            <span>Operator Request</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                            Draft v{d.version || 1}
                          </span>
                        )}
                        <div className="flex items-center text-[11px] text-slate-400">
                          <Clock className="w-3 h-3 mr-1" />
                          <span>{new Date(d.recorded_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{d.task}</h4>
                      <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{d.machine_or_area}</p>
                      <div className="flex items-center space-x-2 mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                        <User className="w-3 h-3 text-slate-400" />
                        <span className="truncate">{d.worker_name}</span>
                        {isReq && (
                          <span className="ml-auto px-1.5 py-0.5 rounded text-[9px] bg-purple-100 text-purple-700 font-bold uppercase tracking-wider">
                            Need Cue
                          </span>
                        )}
                        {!isReq && d.language && (
                          <span className="ml-auto px-1.5 py-0.2 rounded text-[9px] bg-slate-100 text-slate-600 font-medium">
                            {d.language}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Detailed Procedure Editor & Verification Panel (8 cols) */}
            {selectedGuide && (
              <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
                
                {/* Header & Meta */}
                <div className="border-b border-slate-100 pb-4">
                  {isSelectedGuideRequest && (
                    <div className="mb-4 p-4 rounded-xl bg-purple-50 border border-purple-200 flex items-start space-x-3">
                      <HelpCircle className="w-5 h-5 text-purple-600 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-xs font-bold text-purple-950 uppercase tracking-wider">
                          Shop Floor Operator Knowledge Request
                        </h4>
                        <p className="text-xs text-purple-800 mt-1 leading-relaxed">
                          This entry was logged by operator <strong>{selectedGuide.worker_name}</strong> as an unmet knowledge need. As Senior Plant Superintendent, inspect the requested topic, refine the procedural steps and safety warnings below, and click <strong>Approve & Verify Procedure</strong> to make this SOP available to operators via the AI Mentor.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center space-x-2">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                        isSelectedGuideRequest
                          ? 'bg-purple-100 text-purple-800 border-purple-200'
                          : 'bg-amber-100 text-amber-800 border-amber-200'
                      }`}>
                        {isSelectedGuideRequest ? 'Operator Request Review' : 'Awaiting Senior Approval'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-600 flex items-center space-x-1">
                        <Languages className="w-3.5 h-3.5 text-slate-500" />
                        <span>Language: {selectedGuide.language}</span>
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 flex items-center space-x-1">
                      <User className="w-3.5 h-3.5" />
                      <span>{isSelectedGuideRequest ? 'Requested by:' : 'Captured by:'} <strong>{selectedGuide.worker_name}</strong></span>
                    </div>
                  </div>

                  {/* Task and Machine Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1 uppercase tracking-wider">
                        Procedure Title
                      </label>
                      <input
                        type="text"
                        value={editTask}
                        onChange={(e) => setEditTask(e.target.value)}
                        className="w-full text-sm font-bold text-slate-900 px-3 py-2 rounded-lg border border-slate-200 focus:outline-hidden focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1 uppercase tracking-wider">
                        Target Machine / Equipment
                      </label>
                      <input
                        type="text"
                        value={editMachine}
                        onChange={(e) => setEditMachine(e.target.value)}
                        className="w-full text-sm font-medium text-slate-900 px-3 py-2 rounded-lg border border-slate-200 focus:outline-hidden focus:border-amber-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Original Audio / Transcript Reference */}
                {selectedGuide.original_transcript && (
                  <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-slate-700 flex items-center space-x-1">
                        <FileText className="w-3.5 h-3.5 text-amber-600" />
                        <span>Original Voice Transcript ({selectedGuide.language})</span>
                      </span>
                    </div>
                    <p className="text-slate-600 italic font-sans leading-relaxed">
                      "{selectedGuide.original_transcript}"
                    </p>
                  </div>
                )}

                {/* Extracted Steps (Inline Editable) */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center space-x-1.5">
                      <span>Operational Steps</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono">
                        {editSteps.length} Steps
                      </span>
                    </h4>
                    <button
                      onClick={() => setEditSteps([...editSteps, ''])}
                      className="text-xs font-semibold text-amber-700 hover:text-amber-800 flex items-center space-x-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Step</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {editSteps.map((step, idx) => (
                      <div key={idx} className="flex items-start space-x-2 group">
                        <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 font-bold text-xs flex items-center justify-center shrink-0 mt-1">
                          {idx + 1}
                        </span>
                        <textarea
                          rows={2}
                          value={step}
                          onChange={(e) => {
                            const updated = [...editSteps];
                            updated[idx] = e.target.value;
                            setEditSteps(updated);
                          }}
                          className="flex-1 text-xs text-slate-800 p-2 rounded-lg border border-slate-200 focus:outline-hidden focus:border-amber-500 font-sans"
                        />
                        <button
                          onClick={() => {
                            const updated = editSteps.filter((_, i) => i !== idx);
                            setEditSteps(updated);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors mt-1 cursor-pointer"
                          title="Delete step"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Safety Warnings & Tools */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Warnings */}
                  <div className="p-3.5 rounded-xl bg-amber-50/40 border border-amber-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-900 flex items-center space-x-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        <span>Safety Warnings</span>
                      </span>
                      <button
                        onClick={() => setEditWarnings([...editWarnings, ''])}
                        className="text-[11px] font-semibold text-amber-700 hover:text-amber-900 cursor-pointer"
                      >
                        + Add
                      </button>
                    </div>
                    {editWarnings.map((w, idx) => (
                      <div key={idx} className="flex items-center space-x-1.5">
                        <input
                          type="text"
                          value={w}
                          onChange={(e) => {
                            const updated = [...editWarnings];
                            updated[idx] = e.target.value;
                            setEditWarnings(updated);
                          }}
                          className="flex-1 text-xs text-slate-800 p-1.5 rounded-md border border-amber-200 bg-white"
                        />
                        <button
                          onClick={() => setEditWarnings(editWarnings.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Tools Required */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center space-x-1">
                        <Wrench className="w-3.5 h-3.5 text-slate-600" />
                        <span>Tools Required</span>
                      </span>
                      <button
                        onClick={() => setEditTools([...editTools, ''])}
                        className="text-[11px] font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                      >
                        + Add
                      </button>
                    </div>
                    {editTools.map((t, idx) => (
                      <div key={idx} className="flex items-center space-x-1.5">
                        <input
                          type="text"
                          value={t}
                          onChange={(e) => {
                            const updated = [...editTools];
                            updated[idx] = e.target.value;
                            setEditTools(updated);
                          }}
                          className="flex-1 text-xs text-slate-800 p-1.5 rounded-md border border-slate-200 bg-white"
                        />
                        <button
                          onClick={() => setEditTools(editTools.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Verification Actions Bar */}
                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <button
                    onClick={handleSaveEditsOnly}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Save className="w-4 h-4 text-slate-500" />
                    <span>Save Draft Edits</span>
                  </button>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setShowRejectModal(true)}
                      disabled={currentRole !== 'senior'}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all ${
                        currentRole === 'senior'
                          ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer'
                          : 'border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Reject</span>
                    </button>

                    <button
                      onClick={handleApprove}
                      disabled={currentRole !== 'senior'}
                      className={`px-5 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 shadow-xs transition-all ${
                        currentRole === 'senior'
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer btn-scale'
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      <span>Approve & Verify into Factory Brain</span>
                    </button>
                  </div>
                </div>

              </div>
            )}

          </div>
        )
      ) : (
        /* Verified Procedures & Version History View */
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {verifiedGuides.map((g) => (
              <div key={g.id} className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Verified v{g.version || 1}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {new Date(g.verified_at || g.recorded_at).toLocaleDateString()}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">{g.task}</h4>
                <p className="text-xs text-slate-500">{g.machine_or_area}</p>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                  <span>By: {g.worker_name}</span>
                  <button
                    onClick={() => loadHistoryForGuide(g.id)}
                    className="text-amber-700 hover:text-amber-800 font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Version History</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Version History Drawer / Modal */}
          {viewHistoryGuideId && (
            <div className="p-6 rounded-2xl bg-white border border-amber-300 shadow-md space-y-4 animate-screen-enter">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2">
                  <GitCommit className="w-5 h-5 text-amber-600" />
                  <h4 className="text-sm font-bold text-slate-900">
                    Version Audit Trail & Modification Diffs
                  </h4>
                </div>
                <button
                  onClick={() => setViewHistoryGuideId(null)}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  Close ✕
                </button>
              </div>

              {loadingHistory ? (
                <p className="text-xs text-slate-400 py-4">Loading revision history...</p>
              ) : historyList.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 text-xs text-slate-500 text-center">
                  This procedure is at initial publication version (v1). No previous revisions recorded.
                </div>
              ) : (
                <div className="space-y-4">
                  {historyList.map((ver, idx) => (
                    <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">
                          Version {ver.version} — Modified by {ver.modified_by}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(ver.modified_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-amber-800 font-medium italic">
                        "{ver.change_summary || 'Standard update'}"
                      </p>
                      <div className="mt-2 space-y-1 text-xs">
                        <div className="text-[10px] uppercase font-bold text-slate-500">Archived Steps:</div>
                        {ver.steps.map((s, sIdx) => (
                          <div key={sIdx} className="text-slate-600 font-mono text-[11px] pl-3 border-l-2 border-slate-300">
                            {sIdx + 1}. {s}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      )}

      {/* Rejection Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4 border border-slate-200">
            <h3 className="text-sm font-bold text-rose-900 flex items-center space-x-2">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <span>Reject Procedure Draft</span>
            </h3>
            <p className="text-xs text-slate-600">
              Provide specific feedback so the operator can adjust or re-record the procedure:
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Missing lockout tagout step before opening hydraulic manifold..."
              className="w-full text-xs p-3 rounded-lg border border-slate-300 focus:outline-hidden focus:border-rose-500 font-sans"
            />
            <div className="flex items-center justify-end space-x-2">
              <button
                onClick={() => setShowRejectModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
