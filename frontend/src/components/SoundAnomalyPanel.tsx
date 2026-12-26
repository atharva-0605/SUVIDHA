import React, { useState, useEffect, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  FileAudio,
  Info,
  Mic,
  RefreshCw,
  ShieldAlert,
  Square,
  Upload,
} from 'lucide-react';
import {
  AcousticBaseline,
  AcousticFeatures,
  SoundDiagnoseResponse,
  SoundInspectionRecord,
} from '../types';
import {
  createSoundBaseline,
  diagnoseSoundAnomaly,
  getSoundBaselines,
  getSoundHistory,
} from '../utils/api';
import {
  ACOUSTIC_BAND_LABELS,
  AudioFeatureMetadata,
  extractAudioFeaturesFromBlob,
  isEffectivelySilent,
} from '../utils/audioFeatures';

interface SoundAnomalyPanelProps {
  currentRole: 'senior' | 'operator';
  onOpenSop?: (procedureId: string) => void;
}

interface StagedAudio {
  blob: Blob;
  url: string;
  name: string;
  features: AcousticFeatures;
  metadata: AudioFeatureMetadata;
  silent: boolean;
}

export const SoundAnomalyPanel: React.FC<SoundAnomalyPanelProps> = ({
  currentRole,
  onOpenSop,
}) => {
  const isSenior = currentRole === 'senior';

  // Persisted factory-scoped state
  const [baselines, setBaselines] = useState<AcousticBaseline[]>([]);
  const [history, setHistory] = useState<SoundInspectionRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState('');

  // Active recording target (only one MediaRecorder active at a time)
  const [recordingTarget, setRecordingTarget] = useState<'baseline' | 'inspection' | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // Senior baseline form state
  const [baseMachineId, setBaseMachineId] = useState('');
  const [baseMachineType, setBaseMachineType] = useState('');
  const [baseNotes, setBaseNotes] = useState('');
  const [baseAudio, setBaseAudio] = useState<StagedAudio | null>(null);
  const [extractingBase, setExtractingBase] = useState(false);
  const [savingBaseline, setSavingBaseline] = useState(false);
  const [baseError, setBaseError] = useState<string | null>(null);
  const [baseSuccess, setBaseSuccess] = useState<string | null>(null);

  // Inspection comparison form state (Operators + Seniors)
  const [selectedBaselineId, setSelectedBaselineId] = useState('');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [inspAudio, setInspAudio] = useState<StagedAudio | null>(null);
  const [extractingInsp, setExtractingInsp] = useState(false);
  const [runningDiagnose, setRunningDiagnose] = useState(false);
  const [inspError, setInspError] = useState<string | null>(null);

  // Active result displayed on the right
  const [latestResponse, setLatestResponse] = useState<SoundDiagnoseResponse | null>(null);
  const [selectedInspection, setSelectedInspection] = useState<SoundInspectionRecord | null>(null);

  const selectedBaseline = baselines.find((b) => b.id === selectedBaselineId) || null;
  const activeInspection = selectedInspection || latestResponse?.inspection || null;

  const stopTracksAndTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopTracksAndTimer();
      if (baseAudio?.url) URL.revokeObjectURL(baseAudio.url);
      if (inspAudio?.url) URL.revokeObjectURL(inspAudio.url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSoundData = async (machineFilter?: string) => {
    setLoadingData(true);
    setDataError(null);
    try {
      const [baseRes, histRes] = await Promise.all([
        getSoundBaselines(),
        getSoundHistory(machineFilter),
      ]);
      const nextBaselines = Array.isArray(baseRes?.baselines) ? baseRes.baselines : [];
      setBaselines(nextBaselines);
      setHistory(Array.isArray(histRes?.history) ? histRes.history : []);
      if (nextBaselines.length > 0 && !nextBaselines.some((b) => b.id === selectedBaselineId)) {
        setSelectedBaselineId(nextBaselines[0].id);
      } else if (nextBaselines.length === 0) {
        setSelectedBaselineId('');
      }
    } catch (err: any) {
      setDataError(err?.message || 'Unable to load factory acoustic records.');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    loadSoundData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const processAudioBlob = async (
    target: 'baseline' | 'inspection',
    blob: Blob,
    name: string
  ) => {
    const setExtracting = target === 'baseline' ? setExtractingBase : setExtractingInsp;
    const setError = target === 'baseline' ? setBaseError : setInspError;
    const setAudio = target === 'baseline' ? setBaseAudio : setInspAudio;
    const currentAudio = target === 'baseline' ? baseAudio : inspAudio;

    setExtracting(true);
    setError(null);
    if (target === 'baseline') setBaseSuccess(null);

    try {
      const { features, metadata } = await extractAudioFeaturesFromBlob(blob, name);
      const silent = isEffectivelySilent(features);
      if (currentAudio?.url) URL.revokeObjectURL(currentAudio.url);
      const url = URL.createObjectURL(blob);
      setAudio({ blob, url, name, features, metadata, silent });
      if (silent) {
        setError(
          'Recording appears silent or below energy threshold. Record active machine audio before saving or comparing.'
        );
      }
    } catch (err: any) {
      if (currentAudio?.url) URL.revokeObjectURL(currentAudio.url);
      setAudio(null);
      setError(err?.message || 'Failed to decode and extract acoustic features.');
    } finally {
      setExtracting(false);
    }
  };

  const startMicRecording = async (target: 'baseline' | 'inspection') => {
    if (recordingTarget) return;
    const setError = target === 'baseline' ? setBaseError : setInspError;
    setError(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not supported in this browser. Upload an audio file instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      setRecordingSeconds(0);
      setRecordingTarget(target);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        const recordedMime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: recordedMime });
        stopTracksAndTimer();
        setRecordingTarget(null);
        await processAudioBlob(
          target,
          blob,
          `${target}-mic-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.webm`
        );
      };

      recorder.start();
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err: any) {
      stopTracksAndTimer();
      setRecordingTarget(null);
      setError(err?.message || 'Microphone access denied. Upload an audio file instead.');
    }
  };

  const stopMicRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopTracksAndTimer();
      setRecordingTarget(null);
    }
  };

  const handleFileChange = async (
    target: 'baseline' | 'inspection',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processAudioBlob(target, file, file.name);
  };

  const handleSaveBaseline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSenior) return;
    setBaseError(null);
    setBaseSuccess(null);

    if (!baseMachineId.trim() || !baseMachineType.trim()) {
      setBaseError('Machine ID and Machine Type are required.');
      return;
    }
    if (!baseAudio) {
      setBaseError('Record or upload normal-operation audio before saving a baseline.');
      return;
    }
    if (baseAudio.silent) {
      setBaseError('Silent or zero-energy audio cannot be saved as an acoustic baseline.');
      return;
    }

    setSavingBaseline(true);
    try {
      const res = await createSoundBaseline({
        machine_id: baseMachineId.trim(),
        machine_type: baseMachineType.trim(),
        features: baseAudio.features,
        notes: baseNotes.trim() || undefined,
      });
      setBaseSuccess(
        `Saved baseline for ${res.baseline.machine_id} (${res.baseline.machine_type}).`
      );
      if (baseAudio.url) URL.revokeObjectURL(baseAudio.url);
      setBaseAudio(null);
      setBaseNotes('');
      setSelectedBaselineId(res.baseline.id);
      await loadSoundData(historyFilter);
    } catch (err: any) {
      setBaseError(err?.message || 'Failed to save acoustic baseline.');
    } finally {
      setSavingBaseline(false);
    }
  };

  const handleRunComparison = async (e: React.FormEvent) => {
    e.preventDefault();
    setInspError(null);

    if (!selectedBaseline) {
      setInspError('Select a saved machine baseline before running comparison.');
      return;
    }
    if (!inspAudio) {
      setInspError('Record or upload inspection audio first.');
      return;
    }
    if (inspAudio.silent) {
      setInspError('Silent or zero-energy inspection audio cannot be analyzed.');
      return;
    }

    setRunningDiagnose(true);
    try {
      const res = await diagnoseSoundAnomaly({
        machine_id: selectedBaseline.machine_id,
        machine_type: selectedBaseline.machine_type,
        baseline_id: selectedBaseline.id,
        current_features: inspAudio.features,
        user_notes: inspectionNotes.trim() || undefined,
      });
      setLatestResponse(res);
      setSelectedInspection(null);
      setInspectionNotes('');
      if (inspAudio.url) URL.revokeObjectURL(inspAudio.url);
      setInspAudio(null);
      await loadSoundData(historyFilter);
    } catch (err: any) {
      setInspError(err?.message || 'Machine sound check failed.');
    } finally {
      setRunningDiagnose(false);
    }
  };

  const statusBadgeClass = (status: 'Normal' | 'Watch' | 'Anomaly') =>
    status === 'Anomaly'
      ? 'bg-rose-100 text-rose-800 border-rose-300'
      : status === 'Watch'
      ? 'bg-amber-100 text-amber-900 border-amber-300'
      : 'bg-emerald-100 text-emerald-800 border-emerald-300';

  const renderFeatureReadout = (audio: StagedAudio) => (
    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-[11px]">
      <div className="flex items-center justify-between text-slate-700">
        <span className="font-semibold flex items-center space-x-1.5 truncate">
          <FileAudio className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="truncate">{audio.name}</span>
        </span>
        <span className="font-mono text-slate-500 shrink-0">
          {audio.metadata.duration_sec}s · {(audio.metadata.sample_rate / 1000).toFixed(1)} kHz
        </span>
      </div>
      <audio controls src={audio.url} className="w-full h-8" />
      <div className="grid grid-cols-3 gap-2 font-mono text-[10px]">
        <div className="p-1.5 rounded-lg bg-white border border-slate-200">
          <div className="text-slate-400">RMS Energy</div>
          <div className="font-bold text-slate-800">{audio.features.rms_energy.toFixed(4)}</div>
        </div>
        <div className="p-1.5 rounded-lg bg-white border border-slate-200">
          <div className="text-slate-400">Centroid</div>
          <div className="font-bold text-slate-800">{audio.features.spectral_centroid.toFixed(1)} Hz</div>
        </div>
        <div className="p-1.5 rounded-lg bg-white border border-slate-200">
          <div className="text-slate-400">ZCR</div>
          <div className="font-bold text-slate-800">{audio.features.zero_crossing_rate.toFixed(4)}</div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Persistent Non-Diagnostic Indicator Notice */}
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start space-x-3 text-xs text-amber-950">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Machine Sound Check Indicator Only: </span>
          <span>
            Results compare recorded sound levels and frequency patterns against a real machine baseline saved by your factory. Findings highlight possible sound changes and are{' '}
            <strong>not confirmed mechanical faults</strong>. Always inspect the machine with a qualified technician before maintenance.
          </span>
        </div>
      </div>

      {dataError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between gap-2">
          <span>{dataError}</span>
          <button
            type="button"
            onClick={() => loadSoundData(historyFilter)}
            className="px-3 py-1 rounded-full bg-white border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT COLUMN: Recording & Comparison Controls */}
        <div className="lg:col-span-5 space-y-6">
          {/* SENIOR-ONLY: Record & Save Machine Acoustic Baseline */}
          {isSenior && (
            <form
              onSubmit={handleSaveBaseline}
              className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <h3 className="text-sm font-bold text-gray-900 flex items-center space-x-2">
                  <Mic className="w-4 h-4 text-amber-600" />
                  <span>Record Machine Baseline</span>
                </h3>
                <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Senior Only
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Machine ID *</label>
                  <input
                    type="text"
                    value={baseMachineId}
                    onChange={(e) => setBaseMachineId(e.target.value)}
                    placeholder="e.g. DX-200"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3.5 py-2 text-xs text-gray-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Machine Type *</label>
                  <input
                    type="text"
                    value={baseMachineType}
                    onChange={(e) => setBaseMachineType(e.target.value)}
                    placeholder="e.g. CNC Turning Center"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3.5 py-2 text-xs text-gray-900 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700 block mb-1">Reference Notes (optional)</label>
                  <input
                    type="text"
                    value={baseNotes}
                    onChange={(e) => setBaseNotes(e.target.value)}
                    placeholder="e.g. Post-calibration warm-up, steady RPM"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3.5 py-2 text-xs text-gray-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {recordingTarget === 'baseline' ? (
                  <button
                    type="button"
                    onClick={stopMicRecording}
                    className="px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center space-x-2 animate-pulse cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop ({recordingSeconds}s)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={recordingTarget !== null || extractingBase || savingBaseline}
                    onClick={() => startMicRecording('baseline')}
                    className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-xs flex items-center space-x-2 cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5 text-amber-400" />
                    <span>Record Baseline</span>
                  </button>
                )}

                <label className={`px-4 py-2 rounded-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs flex items-center space-x-2 cursor-pointer ${recordingTarget !== null || extractingBase || savingBaseline ? 'opacity-40 pointer-events-none' : ''}`}>
                  <Upload className="w-3.5 h-3.5 text-slate-500" />
                  <span>Upload Audio</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => handleFileChange('baseline', e)}
                    className="hidden"
                  />
                </label>
              </div>

              {extractingBase && (
                <div className="text-xs text-slate-500 font-mono flex items-center space-x-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
                  <span>Decoding audio and extracting real spectral features...</span>
                </div>
              )}

              {baseAudio && renderFeatureReadout(baseAudio)}

              {baseError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                  {baseError}
                </div>
              )}

              {baseSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{baseSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={savingBaseline || extractingBase || !baseAudio || baseAudio.silent || !baseMachineId.trim() || !baseMachineType.trim()}
                className="w-full py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white font-bold text-xs shadow-sm shadow-amber-500/20 cursor-pointer transition-all"
              >
                {savingBaseline ? 'Saving Baseline...' : 'Save Machine Acoustic Baseline'}
              </button>
            </form>
          )}

          {/* INSPECTION COMPARISON CARD (Operators & Seniors) */}
          <form
            onSubmit={handleRunComparison}
            className="p-6 rounded-3xl bg-white border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)] space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-sm font-bold text-gray-900 flex items-center space-x-2">
                <Activity className="w-4 h-4 text-amber-600" />
                <span>Run Acoustic Inspection</span>
              </h3>
              <span className="text-[10px] font-mono text-slate-500">
                {baselines.length} baseline{baselines.length === 1 ? '' : 's'}
              </span>
            </div>

            {loadingData ? (
              <div className="py-4 text-xs text-slate-500 flex items-center space-x-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
                <span>Loading saved factory baselines...</span>
              </div>
            ) : baselines.length === 0 ? (
              <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-600 space-y-1">
                <div className="font-bold text-slate-800">No acoustic baselines recorded yet</div>
                <p>
                  {isSenior
                    ? 'Record and save a real normal-operation baseline above before running inspection comparisons.'
                    : 'Ask a Senior supervisor to record a normal-operation acoustic baseline for your machine before running an inspection.'}
                </p>
              </div>
            ) : (
              <>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Select Saved Machine Baseline *
                  </label>
                  <select
                    value={selectedBaselineId}
                    onChange={(e) => setSelectedBaselineId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs text-gray-900 focus:outline-none"
                  >
                    {baselines.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.machine_id} — {b.machine_type} ({new Date(b.created_at).toLocaleDateString()})
                      </option>
                    ))}
                  </select>
                  {selectedBaseline && (
                    <div className="mt-1.5 text-[10px] font-mono text-slate-500">
                      Baseline RMS {selectedBaseline.features.rms_energy.toFixed(4)} · Centroid{' '}
                      {selectedBaseline.features.spectral_centroid.toFixed(1)} Hz
                      {selectedBaseline.notes ? ` · ${selectedBaseline.notes}` : ''}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Inspection Notes (optional)
                  </label>
                  <input
                    type="text"
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    placeholder="e.g. Slight whining noise during high-RPM pass"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3.5 py-2 text-xs text-gray-900 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {recordingTarget === 'inspection' ? (
                    <button
                      type="button"
                      onClick={stopMicRecording}
                      className="px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center space-x-2 animate-pulse cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>Stop ({recordingSeconds}s)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={recordingTarget !== null || extractingInsp || runningDiagnose}
                      onClick={() => startMicRecording('inspection')}
                      className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-xs flex items-center space-x-2 cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5 text-amber-400" />
                      <span>Record Inspection</span>
                    </button>
                  )}

                  <label className={`px-4 py-2 rounded-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs flex items-center space-x-2 cursor-pointer ${recordingTarget !== null || extractingInsp || runningDiagnose ? 'opacity-40 pointer-events-none' : ''}`}>
                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                    <span>Upload Audio</span>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => handleFileChange('inspection', e)}
                      className="hidden"
                    />
                  </label>
                </div>

                {extractingInsp && (
                  <div className="text-xs text-slate-500 font-mono flex items-center space-x-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
                    <span>Decoding inspection audio...</span>
                  </div>
                )}

                {inspAudio && renderFeatureReadout(inspAudio)}

                {inspError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                    {inspError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={runningDiagnose || extractingInsp || !selectedBaseline || !inspAudio || inspAudio.silent}
                  className="w-full py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white font-bold text-xs shadow-sm shadow-amber-500/20 cursor-pointer transition-all"
                >
                  {runningDiagnose ? 'Running Acoustic Comparison...' : 'Run Anomaly Comparison'}
                </button>
              </>
            )}
          </form>
        </div>

        {/* RIGHT COLUMN: Acoustic Results & Persisted History */}
        <div className="lg:col-span-7 space-y-6">
          {/* Active Anomaly Comparison Result */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-sm font-bold text-gray-900">Acoustic Comparison Result</h3>
              {activeInspection && (
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${statusBadgeClass(activeInspection.status)}`}>
                  {activeInspection.status} indicator
                </span>
              )}
            </div>

            {!activeInspection ? (
              <div className="py-10 text-center text-slate-400 text-xs space-y-2">
                <Activity className="w-8 h-8 mx-auto text-slate-300" />
                <p className="font-semibold text-slate-600">No inspection selected yet</p>
                <p>Run an acoustic comparison or choose a persisted record from history below.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Machine</div>
                    <div className="text-xs font-bold text-gray-900 mt-0.5 truncate">{activeInspection.machine_id}</div>
                    <div className="text-[10px] text-slate-500 truncate">{activeInspection.machine_type}</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Health Index</div>
                    <div className="text-lg font-black font-mono text-gray-900">{activeInspection.health_score}/100</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Deviation</div>
                    <div className="text-lg font-black font-mono text-gray-900">{activeInspection.deviation_pct}%</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Confirmation</div>
                    <div className="text-[11px] font-bold text-amber-800 mt-0.5">Unconfirmed</div>
                    <div className="text-[10px] text-slate-500">Indicator only</div>
                  </div>
                </div>

                {/* Measured vs Baseline feature table */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-700">Measured vs. Baseline Features</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {new Date(activeInspection.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-mono">
                    <div className="p-2 rounded-xl bg-white border border-slate-200">
                      <div className="text-slate-400 text-[10px]">RMS Energy</div>
                      <div className="font-bold text-slate-900">
                        {activeInspection.features.rms_energy.toFixed(4)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        base: {activeInspection.baseline_features.rms_energy.toFixed(4)}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-white border border-slate-200">
                      <div className="text-slate-400 text-[10px]">Spectral Centroid</div>
                      <div className="font-bold text-slate-900">
                        {activeInspection.features.spectral_centroid.toFixed(1)} Hz
                      </div>
                      <div className="text-[10px] text-slate-500">
                        base: {activeInspection.baseline_features.spectral_centroid.toFixed(1)} Hz
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-white border border-slate-200">
                      <div className="text-slate-400 text-[10px]">Zero-Crossing Rate</div>
                      <div className="font-bold text-slate-900">
                        {activeInspection.features.zero_crossing_rate.toFixed(4)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        base: {activeInspection.baseline_features.zero_crossing_rate.toFixed(4)}
                      </div>
                    </div>
                  </div>

                  {/* Band energy profile comparison */}
                  {activeInspection.features.band_energies.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span className="font-semibold">Frequency Band Energy Share (Measured vs Baseline)</span>
                        <span className="flex items-center space-x-2">
                          <span className="flex items-center space-x-1"><span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /><span>Current</span></span>
                          <span className="flex items-center space-x-1"><span className="w-2 h-2 rounded-full bg-slate-400 inline-block" /><span>Baseline</span></span>
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {activeInspection.features.band_energies.map((val, idx) => {
                          const baseVal = activeInspection.baseline_features.band_energies[idx] ?? 0;
                          const label = ACOUSTIC_BAND_LABELS[idx] || `Band ${idx + 1}`;
                          return (
                            <div key={idx} className="space-y-0.5 text-[10px] font-mono">
                              <div className="flex justify-between text-slate-600">
                                <span>{label}</span>
                                <span>{(val * 100).toFixed(0)}%</span>
                              </div>
                              <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-amber-500" style={{ width: `${Math.min(100, val * 100)}%` }} />
                              </div>
                              <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-slate-400" style={{ width: `${Math.min(100, baseVal * 100)}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Possible Causes & Suggested Non-Invasive Checks */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-slate-800 flex items-center justify-between">
                      <span>Possible Factors</span>
                      {activeInspection.ai_analysis_status === 'unavailable' && (
                        <span className="text-[10px] font-mono text-amber-700 font-semibold">AI unavailable</span>
                      )}
                    </div>
                    {activeInspection.possible_causes.length === 0 ? (
                      <p className="text-[11px] text-slate-500">
                        Not available{latestResponse?.ai_error ? ` — ${latestResponse.ai_error}` : '.'}
                      </p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                        {activeInspection.possible_causes.map((c, i) => <li key={i}>{c}</li>)}
                      </ul>
                    )}
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-slate-800">Suggested Checks</div>
                    {activeInspection.suggested_checks.length === 0 ? (
                      <p className="text-[11px] text-slate-500">Not available.</p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                        {activeInspection.suggested_checks.map((c, i) => <li key={i}>{c}</li>)}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Disclaimer */}
                <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-950 flex items-start space-x-2">
                  <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>{activeInspection.disclaimer}</span>
                </div>

                {/* Verified SOP References */}
                <div className="pt-2 border-t border-gray-100 space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider font-bold text-slate-500">
                    Related Verified SOPs
                  </div>
                  {activeInspection.related_procedures.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      No verified factory SOPs matched this inspection.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {activeInspection.related_procedures.map((proc, idx) => (
                        <button
                          key={`${proc.procedure_id}-${proc.step_number}-${idx}`}
                          type="button"
                          onClick={() => onOpenSop?.(proc.procedure_id)}
                          className="px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-semibold flex items-center space-x-1.5 cursor-pointer transition-colors"
                          title={`Open verified SOP: ${proc.task}`}
                        >
                          <BookOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span className="truncate max-w-[200px]">{proc.task}</span>
                          <span className="font-mono text-[10px] text-amber-700">
                            v{proc.version} · S{proc.step_number} · {proc.relevance_level}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Persisted Inspection History */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
              <h3 className="text-sm font-bold text-gray-900 flex items-center space-x-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <span>Inspection History ({history.length})</span>
              </h3>
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  value={historyFilter}
                  onChange={(e) => setHistoryFilter(e.target.value)}
                  placeholder="Filter machine ID"
                  className="bg-slate-50 border border-slate-200 rounded-full px-3 py-1 text-[11px] text-gray-900 focus:outline-none focus:border-amber-500 w-36"
                />
                <button
                  type="button"
                  onClick={() => loadSoundData(historyFilter)}
                  className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                  title="Refresh history"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {loadingData ? (
              <div className="py-6 text-center text-xs text-slate-400">Loading inspection history...</div>
            ) : history.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 space-y-1">
                <AlertTriangle className="w-7 h-7 mx-auto text-slate-300" />
                <p className="font-semibold text-slate-600">No acoustic inspections recorded yet</p>
                <p>Completed inspections will persist here for your factory.</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {history.map((item) => {
                  const isActive = activeInspection?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedInspection(item);
                        setLatestResponse(null);
                      }}
                      className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isActive
                          ? 'bg-amber-50 border-amber-400 shadow-2xs'
                          : 'bg-slate-50/70 border-slate-200 hover:border-amber-300 hover:bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-xs text-gray-900 truncate">{item.machine_id}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${statusBadgeClass(item.status)}`}>
                            {item.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {item.machine_type} · Health {item.health_score}/100 · Deviation {item.deviation_pct}%
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {new Date(item.timestamp).toLocaleDateString()}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
