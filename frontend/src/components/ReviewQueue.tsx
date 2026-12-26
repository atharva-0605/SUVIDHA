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
  HelpCircle,
  RefreshCw,
  Edit3,
  Inbox,
} from 'lucide-react';
import { StructuredGuide, ProcedureVersion } from '../types';
import {
  getDraftGuides,
  getGuides,
  reviewGuide,
  updateGuide,
  reembedGuide,
  getGuideHistory,
  getKnowledgeRequests,
  updateKnowledgeRequest,
} from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { SupportedLanguage } from '../utils/i18n';

interface ReviewQueueProps {
  currentRole: 'senior' | 'operator';
  currentLanguage?: SupportedLanguage;
  onProcedureVerified?: () => void;
}

export const ReviewQueue: React.FC<ReviewQueueProps> = ({
  currentRole,
  onProcedureVerified,
}) => {
  const { user } = useAuth();
  const actorName = user?.fullName || user?.email || 'Senior Reviewer';

  const [drafts, setDrafts] = useState<StructuredGuide[]>([]);
  const [verifiedGuides, setVerifiedGuides] = useState<StructuredGuide[]>([]);
  const [rejectedGuides, setRejectedGuides] = useState<StructuredGuide[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [selectedGuide, setSelectedGuide] = useState<StructuredGuide | null>(null);
  const [loading, setLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ kind: 'success' | 'warn' | 'error'; text: string } | null>(null);

  // Editing state
  const [editTask, setEditTask] = useState('');
  const [editMachine, setEditMachine] = useState('');
  const [editPurpose, setEditPurpose] = useState('');
  const [editPrerequisites, setEditPrerequisites] = useState('');
  const [editPpe, setEditPpe] = useState('');
  const [editSteps, setEditSteps] = useState<string[]>([]);
  const [editWarnings, setEditWarnings] = useState<string[]>([]);
  const [editTools, setEditTools] = useState<string[]>([]);
  const [editMistakes, setEditMistakes] = useState('');
  const [editTroubleshooting, setEditTroubleshooting] = useState('');
  const [editMissingFlags, setEditMissingFlags] = useState<string[]>([]);
  const [changeSummary, setChangeSummary] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  // Version History state
  const [viewHistoryGuideId, setViewHistoryGuideId] = useState<string | null>(null);
  const [historyList, setHistoryList] = useState<ProcedureVersion[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Operator Request resolution state
  const [selectedSopByReq, setSelectedSopByReq] = useState<Record<string, string>>({});

  // Sub-tabs
  const [reviewTab, setReviewTab] = useState<'pending' | 'verified_history' | 'rejected' | 'requests'>('pending');

  const splitLines = (text: string) =>
    text.split('\n').map((s) => s.trim()).filter(Boolean);

  const initSelection = (guide: StructuredGuide) => {
    setSelectedGuide(guide);
    setEditTask(guide.task);
    setEditMachine(guide.machine_or_area);
    setEditPurpose(guide.purpose || '');
    setEditPrerequisites((guide.prerequisites || []).join('\n'));
    setEditPpe((guide.ppe_required || []).join('\n'));
    setEditSteps([...guide.steps]);
    setEditWarnings([...guide.warnings]);
    setEditTools([...guide.tools_required]);
    setEditMistakes((guide.common_mistakes || []).join('\n'));
    setEditTroubleshooting((guide.troubleshooting || []).join('\n'));
    setEditMissingFlags([...(guide.missing_info_flags || [])]);
    setChangeSummary('');
  };

  const loadData = async (preserveId?: string) => {
    try {
      setLoading(true);
      const [draftRes, verifiedRes, rejectedRes, reqRes] = await Promise.all([
        getDraftGuides(),
        getGuides('verified'),
        getGuides('rejected'),
        getKnowledgeRequests(),
      ]);
      const dList = draftRes.drafts || [];
      const vList = verifiedRes.guides || [];
      const rList = rejectedRes.guides || [];
      setDrafts(dList);
      setVerifiedGuides(vList);
      setRejectedGuides(rList);
      setRequests(reqRes.requests || []);

      if (preserveId) {
        const match = [...dList, ...vList, ...rList].find((g) => g.id === preserveId);
        if (match) {
          initSelection(match);
          return;
        }
      }
      if (dList.length > 0 && !selectedGuide) {
        initSelection(dList[0]);
      } else if (dList.length === 0 && reviewTab === 'pending') {
        setSelectedGuide(null);
      }
    } catch (err: any) {
      setActionMessage({ kind: 'error', text: err.message || 'Failed to load review queue.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const buildUpdatePayload = () => ({
    task: editTask.trim(),
    machine_or_area: editMachine.trim(),
    purpose: editPurpose.trim() || null,
    prerequisites: splitLines(editPrerequisites),
    ppe_required: splitLines(editPpe),
    steps: editSteps.map((s) => s.trim()).filter(Boolean),
    warnings: editWarnings.map((w) => w.trim()).filter(Boolean),
    tools_required: editTools.map((t) => t.trim()).filter(Boolean),
    common_mistakes: splitLines(editMistakes),
    troubleshooting: splitLines(editTroubleshooting),
    missing_info_flags: editMissingFlags.map((f) => f.trim()).filter(Boolean),
  });

  const handleSaveEditsOnly = async () => {
    if (!selectedGuide || currentRole !== 'senior') return;
    setIsBusy(true);
    setActionMessage(null);
    try {
      const res = await updateGuide(
        selectedGuide.id,
        buildUpdatePayload(),
        actorName,
        changeSummary.trim() || (selectedGuide.status === 'verified' ? 'Verified procedure revision' : 'Inline draft edits')
      );
      const saved: StructuredGuide = res.guide;
      if (saved.embedding_status === 'failed') {
        setActionMessage({
          kind: 'warn',
          text: `Saved v${saved.version}, but pgvector embedding failed (${saved.embedding_error || 'unavailable'}). Retry embeddings below.`,
        });
      } else {
        setActionMessage({ kind: 'success', text: `Saved procedure v${saved.version}.` });
      }
      await loadData(saved.id);
      if (onProcedureVerified) onProcedureVerified();
    } catch (err: any) {
      setActionMessage({ kind: 'error', text: err.message || 'Save failed.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!selectedGuide || currentRole !== 'senior') return;
    setIsBusy(true);
    setActionMessage(null);
    try {
      await updateGuide(
        selectedGuide.id,
        buildUpdatePayload(),
        actorName,
        changeSummary.trim() || 'Reviewed and approved by Senior'
      );
      const res = await reviewGuide(selectedGuide.id, 'approve', actorName);
      if (res.embeddingStatus === 'failed') {
        setActionMessage({
          kind: 'warn',
          text: `Procedure "${editTask}" approved, but preparing it for AI search failed (${res.embeddingError || 'service unavailable'}). You can retry from Approved Procedures.`,
        });
      } else {
        setActionMessage({ kind: 'success', text: `Procedure "${editTask}" approved and ready for AI search.` });
      }
      setSelectedGuide(null);
      await loadData();
      if (onProcedureVerified) onProcedureVerified();
    } catch (err: any) {
      setActionMessage({ kind: 'error', text: err.message || 'Approval failed.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleReject = async () => {
    if (!selectedGuide || currentRole !== 'senior') return;
    setIsBusy(true);
    setActionMessage(null);
    try {
      await reviewGuide(selectedGuide.id, 'reject', actorName, rejectReason.trim());
      setShowRejectModal(false);
      setRejectReason('');
      setSelectedGuide(null);
      setActionMessage({ kind: 'success', text: 'Procedure rejected and excluded from Operator retrieval.' });
      await loadData();
      if (onProcedureVerified) onProcedureVerified();
    } catch (err: any) {
      setActionMessage({ kind: 'error', text: err.message || 'Rejection failed.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRetryEmbed = async (id: string) => {
    setIsBusy(true);
    setActionMessage(null);
    try {
      const res = await reembedGuide(id);
      if (res.success) {
        setActionMessage({ kind: 'success', text: 'Procedure is now ready for AI search.' });
      } else {
        setActionMessage({ kind: 'warn', text: res.message });
      }
      await loadData(selectedGuide?.id === id ? id : undefined);
    } catch (err: any) {
      setActionMessage({ kind: 'error', text: err.message || 'Embedding retry failed.' });
    } finally {
      setIsBusy(false);
    }
  };

  const loadHistoryForGuide = async (id: string) => {
    try {
      setLoadingHistory(true);
      setViewHistoryGuideId(id);
      const res = await getGuideHistory(id);
      setHistoryList(res.history || []);
    } catch (err: any) {
      setActionMessage({ kind: 'error', text: err.message || 'Failed to load history.' });
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleUpdateRequestStatus = async (reqId: string, status: 'open' | 'fulfilled' | 'closed') => {
    setIsBusy(true);
    setActionMessage(null);
    try {
      const linkedSopId = status === 'fulfilled' ? selectedSopByReq[reqId] || undefined : undefined;
      await updateKnowledgeRequest(reqId, {
        status,
        resolved_procedure_id: linkedSopId,
      });
      setActionMessage({ kind: 'success', text: `Knowledge request marked ${status}.` });
      await loadData(selectedGuide?.id);
    } catch (err: any) {
      setActionMessage({ kind: 'error', text: err.message || 'Failed to update request.' });
    } finally {
      setIsBusy(false);
    }
  };

  const renderEmbedBadge = (g: StructuredGuide) => {
    const status = g.embedding_status || 'pending';
    return (
      <span
        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
          status === 'indexed'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : status === 'failed'
            ? 'bg-rose-50 text-rose-700 border-rose-200'
            : 'bg-slate-100 text-slate-600 border-slate-200'
        }`}
        title={g.embedding_error || undefined}
      >
        {status === 'indexed'
          ? 'Search Ready'
          : status === 'failed'
          ? 'Search Setup Failed'
          : 'Preparing Search'}
      </span>
    );
  };

  const openRequestsCount = requests.filter((r) => r.status === 'open').length;

  return (
    <div className="space-y-6">
      {/* Top Banner + Sub-tabs */}
      <div className="p-4 rounded-xl border flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 bg-amber-50/70 border-amber-200 text-amber-900">
        <div className="flex items-center space-x-3">
          <ShieldCheck className="w-6 h-6 shrink-0 text-amber-600" />
          <div>
            <h4 className="text-sm font-bold">Senior Procedure Review &amp; Approval</h4>
            <p className="text-xs opacity-90">
              Review drafts, resolve missing details, manage procedure versions, check AI search readiness, and reply to operator requests.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-white/90 p-1 rounded-lg border border-slate-200/80 shrink-0">
          {[
            { id: 'pending', label: `Pending (${drafts.length})` },
            { id: 'verified_history', label: `Verified (${verifiedGuides.length})` },
            { id: 'rejected', label: `Rejected (${rejectedGuides.length})` },
            { id: 'requests', label: `Requests (${openRequestsCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setReviewTab(tab.id as any)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                reviewTab === tab.id
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {actionMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            actionMessage.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : actionMessage.kind === 'warn'
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center space-x-2">
            {actionMessage.kind === 'success' ? (
              <CheckCircle className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button onClick={() => setActionMessage(null)} className="font-bold cursor-pointer">✕</button>
        </div>
      )}

      {/* TAB 1: PENDING DRAFTS & INLINE EDITOR (also edits verified procedures when clicked from Verified tab) */}
      {reviewTab === 'pending' && (
        drafts.length === 0 && !selectedGuide ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-slate-300">
            <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">Review Queue is Clean</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
              {loading ? 'Loading drafts...' : 'No pending draft procedures awaiting approval.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Queue List */}
            <div className="lg:col-span-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Awaiting Verification ({drafts.length})
              </h3>
              <div className="space-y-2">
                {drafts.map((d) => {
                  const isSelected = selectedGuide?.id === d.id;
                  const flags = d.missing_info_flags?.length || 0;
                  return (
                    <div
                      key={d.id}
                      onClick={() => initSelection(d)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-amber-500 bg-amber-50/40 shadow-xs ring-1 ring-amber-400/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                          Draft v{d.version || 1}
                        </span>
                        {renderEmbedBadge(d)}
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{d.task}</h4>
                      <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{d.machine_or_area}</p>
                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                        <span className="flex items-center space-x-1 truncate">
                          <User className="w-3 h-3 text-slate-400" />
                          <span>{d.worker_name}</span>
                        </span>
                        {flags > 0 && (
                          <span className="text-[10px] font-bold text-amber-700">{flags} flag{flags === 1 ? '' : 's'}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Editor Panel */}
            {selectedGuide && (
              <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
                <div className="border-b border-slate-100 pb-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                        selectedGuide.status === 'verified'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border-amber-200'
                      }`}>
                        {selectedGuide.status === 'verified' ? `Editing Verified v${selectedGuide.version || 1}` : `Draft v${selectedGuide.version || 1}`}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-600 flex items-center space-x-1">
                        <Languages className="w-3.5 h-3.5 text-slate-500" />
                        <span>{selectedGuide.language}</span>
                      </span>
                      {renderEmbedBadge(selectedGuide)}
                    </div>

                    {selectedGuide.embedding_status === 'failed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRetryEmbed(selectedGuide.id)}
                        className="px-3 py-1 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center space-x-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                        <span>Retry Embeddings</span>
                      </button>
                    )}
                  </div>

                  {selectedGuide.embedding_status === 'failed' && selectedGuide.embedding_error && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800">
                      <strong>Embedding error:</strong> {selectedGuide.embedding_error}
                    </div>
                  )}

                  {/* Missing info review alert */}
                  {editMissingFlags.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2 text-xs text-amber-950">
                      <div className="flex items-center justify-between font-bold">
                        <span className="flex items-center space-x-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600" />
                          <span>Missing / Uncertain Information ({editMissingFlags.length})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditMissingFlags([])}
                          className="text-[11px] text-amber-800 underline cursor-pointer"
                        >
                          Clear all once verified
                        </button>
                      </div>
                      <ul className="space-y-1 text-[11px]">
                        {editMissingFlags.map((flag, idx) => (
                          <li key={idx} className="flex items-center justify-between gap-2">
                            <span>• {flag}</span>
                            <button
                              type="button"
                              onClick={() => setEditMissingFlags(editMissingFlags.filter((_, i) => i !== idx))}
                              className="text-amber-700 hover:text-rose-700 font-bold cursor-pointer"
                            >
                              Resolve
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1 uppercase">Procedure Title</label>
                      <input
                        type="text"
                        value={editTask}
                        onChange={(e) => setEditTask(e.target.value)}
                        className="w-full text-sm font-bold text-slate-900 px-3 py-2 rounded-lg border border-slate-200 focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1 uppercase">Machine / Equipment</label>
                      <input
                        type="text"
                        value={editMachine}
                        onChange={(e) => setEditMachine(e.target.value)}
                        className="w-full text-sm font-medium text-slate-900 px-3 py-2 rounded-lg border border-slate-200 focus:border-amber-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Source Transcript + Translation */}
                {selectedGuide.original_transcript && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                    <div className="font-bold text-slate-700 flex items-center space-x-1">
                      <FileText className="w-3.5 h-3.5 text-amber-600" />
                      <span>Original Source ({selectedGuide.language})</span>
                    </div>
                    <p className="text-slate-600 italic">&ldquo;{selectedGuide.original_transcript}&rdquo;</p>
                    {selectedGuide.english_transcript && selectedGuide.english_transcript !== selectedGuide.original_transcript && (
                      <>
                        <div className="font-bold text-slate-700 pt-1">English Translation</div>
                        <p className="text-slate-700">{selectedGuide.english_transcript}</p>
                      </>
                    )}
                  </div>
                )}

                {/* Purpose, Prerequisites, PPE */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Purpose</label>
                    <textarea
                      rows={2}
                      value={editPurpose}
                      onChange={(e) => setEditPurpose(e.target.value)}
                      placeholder="Why this SOP is performed"
                      className="w-full p-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Prerequisites (1 per line)</label>
                    <textarea
                      rows={2}
                      value={editPrerequisites}
                      onChange={(e) => setEditPrerequisites(e.target.value)}
                      placeholder="e.g. Main isolator OFF"
                      className="w-full p-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Required PPE (1 per line)</label>
                    <textarea
                      rows={2}
                      value={editPpe}
                      onChange={(e) => setEditPpe(e.target.value)}
                      placeholder="e.g. Safety goggles"
                      className="w-full p-2 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                {/* Ordered Operational Steps */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Operational Steps ({editSteps.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() => setEditSteps([...editSteps, ''])}
                      className="text-xs font-semibold text-amber-700 hover:text-amber-800 flex items-center space-x-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Step</span>
                    </button>
                  </div>
                  <div className="space-y-2">
                    {editSteps.map((step, idx) => (
                      <div key={idx} className="flex items-start space-x-2">
                        <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 font-bold text-xs flex items-center justify-center shrink-0 mt-1">
                          {idx + 1}
                        </span>
                        <textarea
                          rows={2}
                          value={step}
                          onChange={(e) => {
                            const next = [...editSteps];
                            next[idx] = e.target.value;
                            setEditSteps(next);
                          }}
                          className="flex-1 text-xs text-slate-800 p-2 rounded-lg border border-slate-200"
                        />
                        <button
                          type="button"
                          onClick={() => setEditSteps(editSteps.filter((_, i) => i !== idx))}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Warnings & Tools */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-amber-50/40 border border-amber-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-900 flex items-center space-x-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        <span>Safety Warnings</span>
                      </span>
                      <button type="button" onClick={() => setEditWarnings([...editWarnings, ''])} className="text-[11px] font-semibold text-amber-700 cursor-pointer">+ Add</button>
                    </div>
                    {editWarnings.map((w, idx) => (
                      <div key={idx} className="flex items-center space-x-1.5">
                        <input
                          type="text"
                          value={w}
                          onChange={(e) => {
                            const next = [...editWarnings];
                            next[idx] = e.target.value;
                            setEditWarnings(next);
                          }}
                          className="flex-1 text-xs p-1.5 rounded-md border border-amber-200 bg-white"
                        />
                        <button type="button" onClick={() => setEditWarnings(editWarnings.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-rose-600 cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center space-x-1">
                        <Wrench className="w-3.5 h-3.5 text-slate-600" />
                        <span>Tools Required</span>
                      </span>
                      <button type="button" onClick={() => setEditTools([...editTools, ''])} className="text-[11px] font-semibold text-slate-700 cursor-pointer">+ Add</button>
                    </div>
                    {editTools.map((t, idx) => (
                      <div key={idx} className="flex items-center space-x-1.5">
                        <input
                          type="text"
                          value={t}
                          onChange={(e) => {
                            const next = [...editTools];
                            next[idx] = e.target.value;
                            setEditTools(next);
                          }}
                          className="flex-1 text-xs p-1.5 rounded-md border border-slate-200 bg-white"
                        />
                        <button type="button" onClick={() => setEditTools(editTools.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-rose-600 cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Common Mistakes & Troubleshooting */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Common Mistakes (1 per line)</label>
                    <textarea
                      rows={2}
                      value={editMistakes}
                      onChange={(e) => setEditMistakes(e.target.value)}
                      className="w-full p-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Troubleshooting Guidance (1 per line)</label>
                    <textarea
                      rows={2}
                      value={editTroubleshooting}
                      onChange={(e) => setEditTroubleshooting(e.target.value)}
                      className="w-full p-2 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                <div className="text-xs">
                  <label className="font-bold text-slate-700 block mb-1">Revision / Change Note (optional)</label>
                  <input
                    type="text"
                    value={changeSummary}
                    onChange={(e) => setChangeSummary(e.target.value)}
                    placeholder="e.g. Added torque tolerance & verified PPE with safety officer"
                    className="w-full p-2 rounded-lg border border-slate-200"
                  />
                </div>

                {/* Actions */}
                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleSaveEditsOnly}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Save className="w-4 h-4 text-slate-500" />
                    <span>{selectedGuide.status === 'verified' ? 'Save New Version' : 'Save Draft Edits'}</span>
                  </button>

                  {selectedGuide.status !== 'verified' && (
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setShowRejectModal(true)}
                        className="px-4 py-2 rounded-xl text-xs font-semibold border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 flex items-center space-x-1.5 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={handleApprove}
                        className="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center space-x-2 shadow-xs cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Approve & Verify SOP</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )
      )}

      {/* TAB 2: VERIFIED PROCEDURES & VERSION HISTORY */}
      {reviewTab === 'verified_history' && (
        <div className="space-y-4">
          {verifiedGuides.length === 0 ? (
            <div className="p-10 text-center bg-white rounded-2xl border border-dashed border-slate-300 text-xs text-slate-500">
              No verified SOPs yet. Approve a draft to publish it for Operators.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {verifiedGuides.map((g) => (
                <div key={g.id} className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Verified v{g.version || 1}
                    </span>
                    {renderEmbedBadge(g)}
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{g.task}</h4>
                  <p className="text-xs text-slate-500">{g.machine_or_area}</p>
                  <div className="text-[11px] text-slate-400">
                    Approved by {g.verified_by || 'Senior'} · {new Date(g.verified_at || g.recorded_at).toLocaleDateString()}
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      onClick={() => {
                        initSelection(g);
                        setReviewTab('pending');
                      }}
                      className="text-sky-700 hover:text-sky-900 font-semibold flex items-center space-x-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit / New Version</span>
                    </button>
                    <button
                      onClick={() => loadHistoryForGuide(g.id)}
                      className="text-amber-700 hover:text-amber-800 font-semibold flex items-center space-x-1 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>History</span>
                    </button>
                    {g.embedding_status === 'failed' && (
                      <button
                        onClick={() => handleRetryEmbed(g.id)}
                        className="text-rose-700 font-bold cursor-pointer"
                      >
                        Retry Embed
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {viewHistoryGuideId && (
            <div className="p-6 rounded-2xl bg-white border border-amber-300 shadow-md space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2">
                  <GitCommit className="w-5 h-5 text-amber-600" />
                  <h4 className="text-sm font-bold text-slate-900">Version Audit Trail</h4>
                </div>
                <button onClick={() => setViewHistoryGuideId(null)} className="text-xs font-semibold text-slate-400 hover:text-slate-600 cursor-pointer">Close ✕</button>
              </div>
              {loadingHistory ? (
                <p className="text-xs text-slate-400">Loading revision history...</p>
              ) : historyList.length === 0 ? (
                <p className="text-xs text-slate-500">Initial version (v1) — no prior revisions yet.</p>
              ) : (
                <div className="space-y-3">
                  {historyList.map((ver, idx) => (
                    <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2 text-xs">
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span>Version {ver.version} — {ver.modified_by}</span>
                        <span className="text-[11px] font-normal text-slate-400">{new Date(ver.modified_at).toLocaleString()}</span>
                      </div>
                      <p className="text-amber-800 italic">&ldquo;{ver.change_summary || 'Update'}&rdquo;</p>
                      <div className="space-y-1">
                        {ver.steps.map((s, sIdx) => (
                          <div key={sIdx} className="text-slate-600 font-mono text-[11px] pl-3 border-l-2 border-slate-300">{sIdx + 1}. {s}</div>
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

      {/* TAB 3: REJECTED PROCEDURES */}
      {reviewTab === 'rejected' && (
        rejectedGuides.length === 0 ? (
          <div className="p-10 text-center bg-white rounded-2xl border border-dashed border-slate-300 text-xs text-slate-500">
            No rejected procedures. Rejected drafts are excluded from Operator retrieval.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rejectedGuides.map((g) => (
              <div key={g.id} className="p-4 rounded-xl border border-rose-200 bg-rose-50/30 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">Rejected v{g.version || 1}</span>
                  <span className="text-slate-400">{new Date(g.recorded_at).toLocaleDateString()}</span>
                </div>
                <h4 className="text-sm font-bold text-gray-900">{g.task}</h4>
                <p className="text-slate-600">{g.machine_or_area}</p>
                {g.rejection_reason && (
                  <p className="text-rose-800 italic">&ldquo;{g.rejection_reason}&rdquo;</p>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {/* TAB 4: OPERATOR KNOWLEDGE REQUESTS */}
      {reviewTab === 'requests' && (
        requests.length === 0 ? (
          <div className="p-10 text-center bg-white rounded-2xl border border-dashed border-slate-300 text-xs text-slate-500 space-y-2">
            <Inbox className="w-8 h-8 mx-auto text-slate-300" />
            <p>No operator knowledge requests submitted yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((r) => (
              <div key={r.id} className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center space-x-2">
                      <HelpCircle className="w-4 h-4 text-amber-600" />
                      <h4 className="text-sm font-bold text-gray-900">{r.topic}</h4>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono text-[10px] uppercase">{r.priority}</span>
                    </div>
                    <p className="text-slate-500 mt-0.5">
                      {r.machineOrArea} · Requested by {r.requesterName} · {new Date(r.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                    r.status === 'fulfilled' ? 'bg-emerald-100 text-emerald-800' : r.status === 'closed' ? 'bg-slate-200 text-slate-700' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {r.status}
                  </span>
                </div>

                <p className="text-slate-700 leading-relaxed">{r.details}</p>

                {r.resolvedProcedure && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                    Linked Verified SOP: {r.resolvedProcedure.task} (v{r.resolvedProcedure.version})
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <select
                    value={selectedSopByReq[r.id] || r.resolvedProcedureId || ''}
                    onChange={(e) => setSelectedSopByReq((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="p-1.5 rounded-lg border border-slate-300 bg-white text-xs max-w-xs"
                  >
                    <option value="">-- Link Verified SOP (optional) --</option>
                    {verifiedGuides.map((v) => (
                      <option key={v.id} value={v.id}>{v.task} (v{v.version || 1})</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleUpdateRequestStatus(r.id, 'fulfilled')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    Mark Fulfilled
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleUpdateRequestStatus(r.id, 'closed')}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                  {r.status !== 'open' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleUpdateRequestStatus(r.id, 'open')}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 font-semibold cursor-pointer"
                    >
                      Reopen
                    </button>
                  )}
                </div>

                {Array.isArray(r.history) && r.history.length > 0 && (
                  <div className="text-[11px] text-slate-500 space-y-0.5 pt-1">
                    {r.history.map((h: any, idx: number) => (
                      <div key={idx}>• [{h.status}] {h.note} — {h.by} ({new Date(h.at).toLocaleString()})</div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {/* Reject Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4 border border-slate-200">
            <h3 className="text-sm font-bold text-rose-900 flex items-center space-x-2">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <span>Reject Procedure Draft</span>
            </h3>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain what is missing or unsafe so it can be corrected..."
              className="w-full text-xs p-3 rounded-lg border border-slate-300"
            />
            <div className="flex items-center justify-end space-x-2">
              <button onClick={() => setShowRejectModal(false)} className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">Cancel</button>
              <button onClick={handleReject} disabled={isBusy} className="px-4 py-2 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer">Confirm Rejection</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
