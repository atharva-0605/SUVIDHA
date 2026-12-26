import React, { useState, useEffect, useRef } from 'react';
import { 
  Mic, 
  Square, 
  Upload, 
  Sparkles, 
  AlertTriangle, 
  Wrench, 
  CheckCircle2, 
  Clock, 
  User, 
  Send, 
  ShieldAlert, 
  ShieldCheck,
  Languages,
  RefreshCw, 
  Trash2, 
  Bot, 
  FileAudio,
  Layers, 
  ArrowRight, 
  PlusCircle, 
  MessageSquare, 
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  Printer,
  GraduationCap,
  FileCheck,
  ListChecks,
  Check,
  Zap,
  HelpCircle,
  FileText,
  Inbox,
  Activity
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  StructuredGuide,
  ChatMessage,
  TrainingPackage,
  QuizSubmissionResult,
  TrainingAttemptRecord,
  PreProcedureSafetyBrief,
} from '../types';
import { 
  getGuides, 
  getGuideById,
  createGuide, 
  deleteGuide, 
  reembedGuide,
  transcribeAudio, 
  translateSourceText,
  extractStructuredGuide, 
  askMentor,
  getDraftGuides,
  troubleshootPhoto,
  getTraining,
  getTrainingHistory,
  submitTrainingQuiz,
  getAllChunks,
  getKnowledgeRequests,
  createKnowledgeRequest,
} from '../utils/api';
import { useAuth } from '../context/AuthContext';
import {
  isSimulatedOffline,
  searchOfflineMentor,
  syncChunksToIndexedDB,
} from '../utils/offlineStore';
import { ReviewQueue } from '../components/ReviewQueue';
import { SoundAnomalyPanel } from '../components/SoundAnomalyPanel';
import { SupportedLanguage, t } from '../utils/i18n';

interface KnowledgeCaptureScreenProps {
  currentLanguage?: SupportedLanguage;
  currentRole?: 'senior' | 'operator';
  initialTask?: string;
  initialMachine?: string;
}

export const KnowledgeCaptureScreen: React.FC<KnowledgeCaptureScreenProps> = ({
  currentLanguage = 'en',
  currentRole = 'senior',
  initialTask,
  initialMachine,
}) => {
  // Senior Mode: 'record_guide' | 'review_queue' | 'sound_anomaly'
  // Operator Mode: 'ask_mentor' | 'request_info' | 'sound_anomaly' | 'training_quiz'
  const [activeTab, setActiveTab] = useState<
    'record_guide' | 'review_queue' | 'ask_mentor' | 'request_info' | 'sound_anomaly' | 'training_quiz'
  >(currentRole === 'senior' ? 'record_guide' : 'ask_mentor');

  useEffect(() => {
    if (activeTab === 'sound_anomaly') return;
    if (currentRole === 'senior') {
      if (activeTab === 'ask_mentor' || activeTab === 'request_info' || activeTab === 'training_quiz') {
        setActiveTab('record_guide');
      }
    } else {
      if (activeTab === 'record_guide' || activeTab === 'review_queue') {
        setActiveTab('ask_mentor');
      }
    }
  }, [currentRole]);

  const { user } = useAuth();
  const [pendingDraftCount, setPendingDraftCount] = useState(0);
  const [detectedLanguageChip, setDetectedLanguageChip] = useState<string | null>(null);
  const [draftSavedBanner, setDraftSavedBanner] = useState<string | null>(null);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [isRetryingEmbed, setIsRetryingEmbed] = useState(false);

  // --- OPERATOR KNOWLEDGE NEED / REQUEST INFO STATE ---
  const [requestTopic, setRequestTopic] = useState('');
  const [requestMachine, setRequestMachine] = useState('CNC Turning Center DX-200');
  const [requestPriority, setRequestPriority] = useState<'routine' | 'high' | 'urgent'>('routine');
  const [requestDetails, setRequestDetails] = useState('');
  const [requesterName, setRequesterName] = useState(user?.fullName || '');
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [requestSuccessBanner, setRequestSuccessBanner] = useState<string | null>(null);
  const [recentRequests, setRecentRequests] = useState<any[]>([]);

  // --- GUIDES STATE (Initially empty - zero ghost data) ---
  const [guides, setGuides] = useState<StructuredGuide[]>([]);
  const [selectedGuide, setSelectedGuide] = useState<StructuredGuide | null>(null);
  const [loadingGuides, setLoadingGuides] = useState(false);

  // --- RECORDER / INGESTION STATE (All start completely empty) ---
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [workerName, setWorkerName] = useState('');
  const [workerRole, setWorkerRole] = useState('');
  const [machineTag, setMachineTag] = useState('');
  const [language, setLanguage] = useState('English');
  const [manualTranscript, setManualTranscript] = useState('');
  
  // Pipeline Progress Animation State
  const [pipelineStep, setPipelineStep] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [isProcessing, setIsProcessing] = useState(false);

  // Audio recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);

  // --- AI MENTOR CHAT STATE (Initially empty) ---
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [mentorLanguage, setMentorLanguage] = useState<'auto' | 'en' | 'hi' | 'mr'>('auto');
  const [viewingSop, setViewingSop] = useState<StructuredGuide | null>(null);
  const [loadingSopId, setLoadingSopId] = useState<string | null>(null);
  const [chatPhotoFile, setChatPhotoFile] = useState<File | null>(null);
  const [chatPhotoPreview, setChatPhotoPreview] = useState<string | null>(null);
  const [expandedInspections, setExpandedInspections] = useState<Record<string, boolean>>({});
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const chatFileInputRef = useRef<HTMLInputElement>(null);
  const chatCameraInputRef = useRef<HTMLInputElement>(null);

  const openVerifiedSop = async (procedureId: string) => {
    const local = guides.find((g) => g.id === procedureId && g.status === 'verified');
    if (local) {
      setViewingSop(local);
      return;
    }
    setLoadingSopId(procedureId);
    try {
      const res = await getGuideById(procedureId);
      if (res?.guide) setViewingSop(res.guide);
    } catch (err: any) {
      setIngestError(err.message || 'Unable to load referenced verified SOP.');
    } finally {
      setLoadingSopId(null);
    }
  };

  const handleRequestMissingSop = (questionText?: string) => {
    if (questionText && questionText.trim()) {
      setRequestTopic(questionText.trim().slice(0, 120));
      setRequestDetails(`AI Mentor could not find verified SOP evidence for: "${questionText.trim()}". Please provide a verified procedure.`);
    }
    setActiveTab('request_info');
  };

  // --- TRAINING & SAFETY STATE ---
  const [trainingModalOpen, setTrainingModalOpen] = useState(false);
  const [trainingHistoryGuide, setTrainingHistoryGuide] = useState<StructuredGuide | null>(null);
  const [selectedTrainingGuideId, setSelectedTrainingGuideId] = useState<string>('');
  const [trainingLanguage, setTrainingLanguage] = useState<'en' | 'hi' | 'mr'>('en');
  const [trainingData, setTrainingData] = useState<TrainingPackage | null>(null);
  const [isLoadingTraining, setIsLoadingTraining] = useState(false);
  const [safetyBrief, setSafetyBrief] = useState<PreProcedureSafetyBrief | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizResult, setQuizResult] = useState<QuizSubmissionResult | null>(null);
  const [trainingError, setTrainingError] = useState<string | null>(null);
  const [trainingHistory, setTrainingHistory] = useState<TrainingAttemptRecord[]>([]);
  const [loadingTrainingHistory, setLoadingTrainingHistory] = useState(false);
  const [activeTrainingTab, setActiveTrainingTab] = useState<'quiz' | 'checklist' | 'sop'>('quiz');

  // Load existing guides and gap requests on mount
  const loadStoredGuides = async () => {
    try {
      setLoadingGuides(true);
      const data = await getGuides();
      setGuides(data.guides);
      if (data.guides.length > 0 && !selectedGuide) {
        setSelectedGuide(data.guides[0]);
      }
      if (currentRole === 'senior') {
        try {
          const draftRes = await getDraftGuides();
          setPendingDraftCount(draftRes.drafts?.length || 0);
        } catch {
          // ignore draft fetch failure
        }
      }
      try {
        const reqRes = await getKnowledgeRequests();
        setRecentRequests(reqRes.requests || []);
      } catch {
        // ignore request fetch failure
      }
      try {
        const chunksData = await getAllChunks();
        if (chunksData?.chunks && Array.isArray(chunksData.chunks)) {
          await syncChunksToIndexedDB(chunksData.chunks);
        }
      } catch (err) {
        console.warn('Offline priming info:', err);
      }
    } catch (err) {
      console.error('Failed to load guides:', err);
    } finally {
      setLoadingGuides(false);
    }
  };

  const loadRequestTemplate = (topic: string, machine: string, priority: 'routine' | 'high' | 'urgent', details: string) => {
    setRequestTopic(topic);
    setRequestMachine(machine);
    setRequestPriority(priority);
    setRequestDetails(details);
  };

  const handleKnowledgeRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestTopic.trim()) {
      setIngestError('Please enter the procedure topic or information needed.');
      return;
    }
    if (!requestDetails.trim()) {
      setIngestError('Please enter brief details about what information is missing.');
      return;
    }

    setIngestError(null);
    setIsSubmittingRequest(true);
    try {
      const res = await createKnowledgeRequest({
        topic: requestTopic.trim(),
        machine_or_area: requestMachine.trim() || 'General Shop Floor',
        priority: requestPriority,
        details: requestDetails.trim(),
        requester_name: requesterName.trim() || user?.fullName || user?.email || undefined,
      });
      await loadStoredGuides();

      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.6 },
      });

      setRequestSuccessBanner(`Request "${res.request?.topic || requestTopic.trim()}" saved and sent to the Senior review queue.`);
      setRequestTopic('');
      setRequestDetails('');
      setRequestPriority('routine');

      setTimeout(() => {
        setRequestSuccessBanner(null);
      }, 7000);
    } catch (err: any) {
      setIngestError(`Failed to submit knowledge request: ${err.message}`);
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  useEffect(() => {
    loadStoredGuides();
    if (initialTask) {
      setManualTranscript(`Procedure for ${initialTask}: `);
    }
    if (initialMachine) {
      setMachineTag(initialMachine);
    }
  }, [initialTask, initialMachine]);

  useEffect(() => {
    setSafetyBrief(null);
  }, [selectedGuide?.id]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  // --- TRAINING HANDLERS ---
  const loadTrainingHistory = async (guideId: string) => {
    setLoadingTrainingHistory(true);
    try {
      const hist = await getTrainingHistory(guideId);
      setTrainingHistory(Array.isArray(hist?.attempts) ? hist.attempts : []);
    } catch {
      setTrainingHistory([]);
    } finally {
      setLoadingTrainingHistory(false);
    }
  };

  const handleOpenTrainingHistoryOnly = async (guide: StructuredGuide) => {
    setTrainingHistoryGuide(guide);
    setTrainingModalOpen(true);
    setTrainingHistory([]);
    await loadTrainingHistory(guide.id);
  };

  const handleLoadInlineTraining = async (guideId: string) => {
    if (!guideId) return;
    setSelectedTrainingGuideId(guideId);
    setIsLoadingTraining(true);
    setTrainingError(null);
    setTrainingData(null);
    setTrainingHistory([]);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizResult(null);
    setActiveTrainingTab('sop');

    try {
      const [data] = await Promise.all([
        getTraining(guideId),
        loadTrainingHistory(guideId),
      ]);
      if (data?.training) {
        setTrainingData(data.training);
        if ((data.training as any).generation_error) {
          setTrainingError((data.training as any).generation_error);
        }
      }
    } catch (e: any) {
      console.error('Failed to load training:', e);
      setTrainingError(e.message || 'Unable to load training materials for this procedure.');
    } finally {
      setIsLoadingTraining(false);
    }
  };

  const handleSelectQuizAnswer = (qId: string, optIdx: number) => {
    if (quizSubmitted) return;
    setQuizAnswers((prev) => ({ ...prev, [qId]: optIdx }));
  };

  const handleSubmitTrainingQuiz = async () => {
    if (!trainingData) return;
    setTrainingError(null);
    const answers = trainingData.questions.map((q) => ({
      question_id: q.id,
      selected_option_index: quizAnswers[q.id] ?? -1,
    }));

    try {
      const res = await submitTrainingQuiz({
        guide_id: trainingData.procedure_id,
        answers,
      });
      setQuizResult(res);
      setQuizSubmitted(true);
      await loadTrainingHistory(trainingData.procedure_id);

      if (res.passed) {
        confetti({ particleCount: 60, spread: 70 });
      }
    } catch (err: any) {
      console.error('Failed to submit training quiz:', err);
      setTrainingError(err.message || 'Failed to grade quiz assessment.');
    }
  };

  // --- RECORDER HANDLERS ---
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      alert('Microphone access unavailable. Paste or type the technician notes below.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      clearInterval(timerRef.current);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIngestError(null);
    const allowedExt = /\.(webm|wav|mp3|m4a|mp4|ogg|opus|flac|aac)$/i;
    if (!file.type.startsWith('audio/') && !allowedExt.test(file.name)) {
      setIngestError(`Unsupported file "${file.name}". Please upload WebM, WAV, MP3, M4A, OGG, FLAC, or AAC audio.`);
      e.target.value = '';
      return;
    }
    if (file.size === 0) {
      setIngestError('Uploaded audio file is empty.');
      e.target.value = '';
      return;
    }
    setAudioBlob(file);
    setAudioUrl(URL.createObjectURL(file));
  };

  const handleResetInputs = () => {
    setAudioBlob(null);
    setAudioUrl(null);
    setWorkerName('');
    setWorkerRole('');
    setMachineTag('');
    setManualTranscript('');
    setRecordingSeconds(0);
  };

  // Is data ready to be processed into a new card?
  const hasIngestedData = !!audioBlob || manualTranscript.trim().length > 0;

  // Execute Pipeline to Generate Training Card (English / Hindi / Marathi / Hinglish)
  const handleGenerateTrainingCard = async () => {
    if (!hasIngestedData) return;

    setIsProcessing(true);
    setDraftSavedBanner(null);
    setIngestError(null);
    setPipelineStep(1); // Transcribing / Translating

    try {
      let rawText = manualTranscript.trim();
      let detectedLang = language;
      let englishTranscript = '';

      // Step 1: Transcribe audio OR translate typed multilingual text
      if (audioBlob && !rawText) {
        const transcribeRes = await transcribeAudio(audioBlob, language);
        rawText = transcribeRes.original_transcript || transcribeRes.transcript;
        englishTranscript = transcribeRes.english_transcript || rawText;
        detectedLang = transcribeRes.detected_language_name || transcribeRes.detected_language || language;
        setManualTranscript(rawText);
        setDetectedLanguageChip(detectedLang);
      } else if (rawText) {
        const trRes = await translateSourceText(rawText, language);
        rawText = trRes.original_transcript || rawText;
        englishTranscript = trRes.english_transcript || rawText;
        detectedLang = trRes.detected_language_name || trRes.detected_language || language;
        setDetectedLanguageChip(detectedLang);
      }

      setPipelineStep(2); // Extracting Strict Schema

      // Step 2: Extract Strict Grounded SOP Schema via Gemini (anti-hallucination + missing info flags)
      const structured = await extractStructuredGuide(rawText, {
        worker_name: workerName.trim() || user?.fullName || user?.email || 'Unspecified',
        machine_or_area: machineTag.trim() || '',
        language: detectedLang || language,
        english_transcript: englishTranscript,
      });

      if (workerRole.trim()) {
        structured.worker_role = workerRole.trim();
      }
      structured.status = 'draft';

      setPipelineStep(3); // Save Draft & Generate pgvector Embeddings

      const createRes = await createGuide(structured);
      const savedGuide: StructuredGuide = createRes.guide || structured;

      setPipelineStep(4); // Complete

      await loadStoredGuides();
      setSelectedGuide(savedGuide);

      if (savedGuide.embedding_status === 'failed') {
        setDraftSavedBanner(
          `Draft "${savedGuide.task}" saved, but pgvector embedding failed (${savedGuide.embedding_error || 'embedding unavailable'}). Use Retry Embeddings in Review Queue.`
        );
      } else {
        setDraftSavedBanner(
          `Procedure "${savedGuide.task}" saved as Draft in PostgreSQL${savedGuide.missing_info_flags?.length ? ` (${savedGuide.missing_info_flags.length} missing info flag(s) for Senior review)` : ''}.`
        );
      }
      setIsProcessing(false);
      setPipelineStep(0);
    } catch (err: any) {
      setIngestError(err.message || 'Procedure extraction failed. Verify audio clarity or Gemini API status.');
      setIsProcessing(false);
      setPipelineStep(0);
    }
  };

  const handleRetryEmbedding = async (guideId: string) => {
    setIsRetryingEmbed(true);
    setIngestError(null);
    try {
      const res = await reembedGuide(guideId);
      setSelectedGuide(res.guide);
      if (res.success) {
        setDraftSavedBanner('Procedure is now ready for AI search.');
      } else {
        setIngestError(res.message);
      }
      await loadStoredGuides();
    } catch (err: any) {
      setIngestError(err.message || 'Failed to refresh embeddings.');
    } finally {
      setIsRetryingEmbed(false);
    }
  };

  // --- AI MENTOR CHAT SUBMISSION (TEXT + MULTIMODAL PHOTO) ---
  const handleMentorChatSubmit = async (
    e?: React.FormEvent, 
    customQuestion?: string,
    presetPhoto?: { name: string; url: string }
  ) => {
    if (e) e.preventDefault();
    const q = customQuestion || chatInput;
    const photoPreviewToUse = presetPhoto ? presetPhoto.url : chatPhotoPreview;
    const fileToUpload = chatPhotoFile;

    if (!q.trim() && !photoPreviewToUse && !fileToUpload) return;
    if (chatLoading) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: q || (photoPreviewToUse ? '📷 [Machinery Inspection Photo Uploaded]' : ''),
      photoUrl: photoPreviewToUse || undefined,
      timestamp: new Date().toISOString(),
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setChatPhotoFile(null);
    setChatPhotoPreview(null);
    setChatLoading(true);

    try {
      let res: any;

      const langArg = mentorLanguage === 'auto' ? undefined : mentorLanguage;
      if (fileToUpload) {
        const formData = new FormData();
        formData.append('photo', fileToUpload);
        if (q) formData.append('text', q);
        if (langArg) formData.append('language', langArg);
        res = await troubleshootPhoto(formData);
      } else if (presetPhoto) {
        res = await troubleshootPhoto({
          image_base64: presetPhoto.name,
          mime_type: 'image/png',
          text: q,
          language: langArg,
        });
      } else if (isSimulatedOffline() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        const offlineRes = await searchOfflineMentor(q);
        res = {
          answer: offlineRes.answer,
          citedWorker: offlineRes.citedWorker,
          citedTask: offlineRes.citedTask,
          citedMachine: offlineRes.citedMachine,
          citedStepNumber: offlineRes.citedStepNumber,
          confidencePercent: offlineRes.confidencePercent,
          isRefusal: offlineRes.isRefusal,
          refusalReason: offlineRes.refusalReason,
          detectedLanguage: currentLanguage,
        };
      } else {
        const history = chatMessages.slice(-4).map((m) => ({
          role: m.role,
          content: m.content,
        }));
        res = await askMentor(q, history, undefined, langArg, 5);
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: res.answer,
        summary: res.summary,
        orderedSteps: res.orderedSteps,
        safetyWarnings: res.safetyWarnings,
        missingDetails: res.missingDetails,
        citations: res.citations,
        responseMode: res.responseMode,
        retrievalMode: res.retrievalMode,
        relevanceLevel: res.relevanceLevel,
        emptyKnowledgeBase: res.emptyKnowledgeBase,
        embeddingAvailable: res.embeddingAvailable,
        fallbackReason: res.fallbackReason,
        originalQuestion: q,
        photoAnalysis: res.analysis,
        uncertaintyNote: res.uncertainty_note || res.analysis?.uncertainty_note || null,
        safetyConcerns: res.safety_concerns || res.analysis?.safety_concerns,
        citedProcedureId: res.citedProcedureId,
        citedWorker: res.citedWorker,
        citedTask: res.citedTask,
        citedMachine: res.citedMachine,
        citedStepNumber: res.citedStepNumber,
        confidencePercent: res.confidencePercent,
        isRefusal: res.isRefusal,
        refusalReason: res.refusalReason,
        retrievedChunks: res.retrievedChunks,
        verifiedBy: res.verifiedBy,
        verifiedAt: res.verifiedAt,
        version: res.version,
        detectedLanguage: res.detectedLanguage,
        timestamp: new Date().toISOString(),
      };

      setChatMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: `Unable to reach the AI Assistant right now: ${err.message}`,
        isRefusal: true,
        timestamp: new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev, errorMsg]);
    } finally {
      setChatLoading(false);
    }
  };

  const toggleInspection = (id: string) => {
    setExpandedInspections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDeleteGuide = async (id: string) => {
    if (!confirm('Delete this training guide and its indexed chunks?')) return;
    try {
      await deleteGuide(id);
      await loadStoredGuides();
      if (selectedGuide?.id === id) {
        setSelectedGuide(null);
      }
    } catch (err: any) {
      alert(`Failed to delete guide: ${err.message}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
      
      {/* Module Header Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
        <div className="min-w-0">
          <div className="flex items-center space-x-2 text-amber-700 text-[11px] uppercase tracking-wider font-bold">
            <Mic className="w-4 h-4 text-amber-600 shrink-0" />
            <span>AI Knowledge Hub · {currentRole === 'senior' ? 'Senior Workspace' : 'Operator Workspace'}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
            {currentRole === 'senior' ? 'Manage Machine Procedures' : 'AI Assistant & Training Desk'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            {currentRole === 'senior'
              ? 'Record expert knowledge, review and approve machine procedures, and manage operator requests and sound baselines.'
              : 'Ask the AI Assistant about approved procedures, request missing information, run machine sound checks, and practice with quizzes.'}
          </p>
        </div>

        {/* View Switcher Tabs */}
        {currentRole === 'senior' ? (
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('record_guide')}
              className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center space-x-1.5 cursor-pointer whitespace-nowrap btn-scale ${
                activeTab === 'record_guide'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <PlusCircle className="w-4 h-4 shrink-0" />
              <span>1. Record Knowledge</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('review_queue')}
              className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center space-x-1.5 cursor-pointer whitespace-nowrap btn-scale ${
                activeTab === 'review_queue'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>2. Review &amp; Approve</span>
              {pendingDraftCount > 0 && (
                <span className="ml-1 px-2 py-0.5 rounded-full bg-rose-500 text-white font-mono text-[10px] font-extrabold shadow-xs">
                  {pendingDraftCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sound_anomaly')}
              className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center space-x-1.5 cursor-pointer whitespace-nowrap btn-scale ${
                activeTab === 'sound_anomaly'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span>3. Machine Sound Check</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ask_mentor')}
              className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center space-x-1.5 cursor-pointer whitespace-nowrap btn-scale ${
                activeTab === 'ask_mentor'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <Bot className="w-4 h-4 shrink-0" />
              <span>1. Ask AI Assistant</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('request_info')}
              className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center space-x-1.5 cursor-pointer whitespace-nowrap btn-scale ${
                activeTab === 'request_info'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span>2. Request Information</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sound_anomaly')}
              className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center space-x-1.5 cursor-pointer whitespace-nowrap btn-scale ${
                activeTab === 'sound_anomaly'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span>3. Machine Sound Check</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('training_quiz')}
              className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center space-x-1.5 cursor-pointer whitespace-nowrap btn-scale ${
                activeTab === 'training_quiz'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>4. Training &amp; Quiz</span>
            </button>
          </div>
        )}
      </div>

      {/* ================================================================ */}
      {/* SENIOR TAB 1: RECORD & STRUCTURE GUIDES (SCREEN 2A & 2B)         */}
      {/* ================================================================ */}
      {activeTab === 'record_guide' && currentRole === 'senior' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Panel: Senior Worker Input Console (Cols 1-6) */}
          <div className="lg:col-span-6 space-y-6">
            
            <div className="p-7 rounded-3xl bg-gradient-to-b from-white via-white to-slate-50/60 border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)] space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <h3 className="text-sm font-bold text-gray-900 flex items-center space-x-2">
                  <Mic className="w-4 h-4 text-amber-600" />
                  <span>Add a Training Tip (Senior Worker View)</span>
                </h3>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-bold">
                  Voice & Text Ingest
                </span>
              </div>

              {/* Input Fields (Start completely empty) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Worker Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Ramesh Kumar"
                    value={workerName}
                    onChange={(e) => setWorkerName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs text-gray-900 placeholder-slate-400 focus:outline-none transition-all duration-300"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs text-gray-900 focus:outline-none transition-all duration-300"
                  >
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Marathi">Marathi</option>
                    <option value="Tamil">Tamil</option>
                    <option value="Hinglish / Mixed">Hinglish / Mixed</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700 block mb-1">Machine / Task Tag</label>
                  <input
                    type="text"
                    placeholder="e.g. CNC Turning Center DX-200, Bay 3"
                    value={machineTag}
                    onChange={(e) => setMachineTag(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs text-gray-900 placeholder-slate-400 focus:outline-none transition-all duration-300"
                  />
                </div>
              </div>

              {/* Ingestion Audio Input: Record vs Upload */}
              <div className="space-y-2 pt-2">
                <label className="text-xs font-bold text-slate-700 block">
                  Audio Ingestion (Mic or File Upload):
                </label>
                <div className="flex flex-wrap gap-2">
                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={startRecording}
                      className="px-5 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center space-x-2 transition-all duration-300 cursor-pointer shadow-xs btn-scale"
                    >
                      <Mic className="w-3.5 h-3.5 text-amber-400" />
                      <span>Start Voice Recording</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center space-x-2 animate-pulse cursor-pointer shadow-xs btn-scale"
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>Stop Recording ({recordingSeconds}s)</span>
                    </button>
                  )}

                  <label className="px-5 py-2.5 rounded-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80 font-bold text-xs flex items-center space-x-2 cursor-pointer transition-all duration-300 shadow-xs btn-scale">
                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                    <span>Upload Audio File</span>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>

                  {hasIngestedData && (
                    <button
                      type="button"
                      onClick={handleResetInputs}
                      className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold transition-all duration-300 cursor-pointer btn-scale"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {audioUrl && (
                  <div className="pt-2">
                    <audio src={audioUrl} controls className="w-full h-8" />
                  </div>
                )}
              </div>

              {/* Raw Transcript Area */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    Transcript / Spoken Notes
                  </label>
                  {detectedLanguageChip && (
                    <span className="flex items-center space-x-1 text-[11px] font-semibold text-amber-900 bg-amber-100/70 border border-amber-300/80 px-2.5 py-0.5 rounded-full animate-fade-in">
                      <Languages className="w-3 h-3 text-amber-600" />
                      <span>Detected: {detectedLanguageChip}</span>
                    </span>
                  )}
                </div>
                <textarea
                  rows={5}
                  value={manualTranscript}
                  onChange={(e) => setManualTranscript(e.target.value)}
                  placeholder="Senior worker transcript appears here after audio ingestion, or paste/type technician notes..."
                  className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-2xl p-3 text-xs text-gray-900 placeholder-slate-400 focus:outline-none transition-all duration-300 leading-relaxed font-sans"
                />
              </div>

              {/* Error Feedback Banner */}
              {ingestError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start justify-between gap-2">
                  <div className="flex items-start space-x-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{ingestError}</span>
                  </div>
                  <button type="button" onClick={() => setIngestError(null)} className="font-bold cursor-pointer">✕</button>
                </div>
              )}

              {/* Draft Saved Feedback Banner */}
              {draftSavedBanner && (
                <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-300 text-amber-950 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 animate-fade-in shadow-xs">
                  <div className="flex items-center space-x-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold">{draftSavedBanner}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('review_queue')}
                    className="px-3.5 py-1 rounded-full bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shrink-0 cursor-pointer btn-scale shadow-xs self-end sm:self-auto"
                  >
                    Open Review Queue →
                  </button>
                </div>
              )}

              {/* PROMINENT AMBER CTA BUTTON */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleGenerateTrainingCard}
                  disabled={!hasIngestedData || isProcessing}
                  className={`w-full py-3.5 px-6 rounded-full font-bold text-sm transition-all duration-300 ease-in-out flex items-center justify-center space-x-2 shadow-md btn-scale ${
                    hasIngestedData && !isProcessing
                      ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/25 hover:shadow-lg hover:shadow-amber-500/30 cursor-pointer'
                      : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed shadow-none'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {isProcessing 
                      ? 'Processing Multi-Stage Pipeline...' 
                      : '+ Generate New Training Card'}
                  </span>
                </button>
                {!hasIngestedData && (
                  <p className="text-[11px] text-slate-500 text-center mt-2">
                    Record audio or enter technician notes above to enable card generation.
                  </p>
                )}
              </div>

              {/* Animated 3-Stage Progress Pipeline with Sparkles & Checkmark Pops */}
              {isProcessing && (
                <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-50/80 via-white to-amber-50/50 border border-amber-200/80 space-y-3.5 animate-fade-in shadow-xs">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                    <span className="flex items-center space-x-2">
                      <RefreshCw className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                      <span>Pipeline Transformation in Progress</span>
                    </span>
                    <span className="font-mono bg-amber-100 px-2 py-0.5 rounded-full text-amber-800">
                      Step {pipelineStep}/3
                    </span>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {/* Stage 1 */}
                    <div className={`flex items-center space-x-2.5 transition-all duration-300 ${pipelineStep >= 1 ? 'text-amber-900 font-bold' : 'text-slate-400'}`}>
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-all duration-300 ${pipelineStep > 1 ? 'bg-emerald-500 text-white animate-checkmark-pop shadow-xs' : pipelineStep === 1 ? 'bg-amber-500 text-white animate-pulse shadow-xs' : 'bg-slate-200 text-slate-500'}`}>
                        {pipelineStep > 1 ? '✓' : '1'}
                      </span>
                      <span>Audio Transcription (Vocabulary Retention)</span>
                      {pipelineStep > 1 && <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-fade-in ml-auto" />}
                    </div>

                    {/* Stage 2 */}
                    <div className={`flex items-center space-x-2.5 transition-all duration-300 ${pipelineStep >= 2 ? 'text-amber-900 font-bold' : 'text-slate-400'}`}>
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-all duration-300 ${pipelineStep > 2 ? 'bg-emerald-500 text-white animate-checkmark-pop shadow-xs' : pipelineStep === 2 ? 'bg-amber-500 text-white animate-pulse shadow-xs' : 'bg-slate-200 text-slate-500'}`}>
                        {pipelineStep > 2 ? '✓' : '2'}
                      </span>
                      <span>Organize Instructions</span>
                      {pipelineStep > 2 && <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-fade-in ml-auto" />}
                    </div>

                    {/* Stage 3 */}
                    <div className={`flex items-center space-x-2.5 transition-all duration-300 ${pipelineStep >= 3 ? 'text-amber-900 font-bold' : 'text-slate-400'}`}>
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-all duration-300 ${pipelineStep > 3 ? 'bg-emerald-500 text-white animate-checkmark-pop shadow-xs' : pipelineStep === 3 ? 'bg-amber-500 text-white animate-pulse shadow-xs' : 'bg-slate-200 text-slate-500'}`}>
                        {pipelineStep > 3 ? '✓' : '3'}
                      </span>
                      <span>Prepare Procedures for Search</span>
                      {pipelineStep > 3 && <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-fade-in ml-auto" />}
                    </div>
                  </div>
                </div>
              )}

            </div>

          </div>

          {/* Right Panel: Live Structured Guide Card View (Cols 7-12) */}
          <div className="lg:col-span-6 space-y-4">
            
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center space-x-2">
                <BookOpen className="w-4 h-4 text-amber-600" />
                <span>Structured Training Guide Card</span>
              </h3>
              <span className="text-xs text-slate-500 font-mono">
                {selectedGuide ? 'Card Rendered' : 'Awaiting Ingestion'}
              </span>
            </div>

            {selectedGuide ? (
              /* Populated Training Guide Card */
              <div className="p-6 rounded-3xl bg-gradient-to-b from-white via-white to-slate-50/60 border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)] space-y-5 animate-fade-in">
                
                {/* Header info */}
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-gray-100">
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                      {selectedGuide.machine_or_area}
                    </span>
                    <h2 className="text-lg font-bold text-gray-900 mt-1.5">
                      {selectedGuide.task}
                    </h2>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-2">
                      <span className="flex items-center space-x-1">
                        <User className="w-3.5 h-3.5 text-amber-600" />
                        <span className="font-semibold text-slate-700">{selectedGuide.worker_name}</span>
                      </span>
                      {selectedGuide.worker_role && (
                        <span className="text-slate-400 text-[11px] truncate max-w-xs">
                          ({selectedGuide.worker_role})
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteGuide(selectedGuide.id)}
                    className="p-2 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all duration-300 cursor-pointer btn-scale"
                    title="Delete Guide"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Pre-Procedure Safety Brief & Hazard Auto-Tags */}
                {safetyBrief && (
                  <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-300 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2 text-xs font-bold text-amber-900 uppercase font-mono">
                        <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>Pre-Procedure Safety Brief</span>
                      </div>
                      {safetyBrief.lockout_required && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold border border-rose-300">
                          LOTO Required
                        </span>
                      )}
                    </div>

                    {/* Auto-tagged Hazard Badges */}
                    {safetyBrief.hazards.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {safetyBrief.hazards.map((hz) => (
                          <span
                            key={hz.id}
                            className="px-2.5 py-0.5 rounded-full text-[10px] font-bold font-mono bg-white border border-amber-200 text-amber-900 flex items-center space-x-1 shadow-2xs"
                          >
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            <span>{hz.label}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Mandatory PPE */}
                    {safetyBrief.mandatory_ppe.length > 0 && (
                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1">
                        <span className="font-bold text-slate-700">Mandatory PPE:</span>
                        {safetyBrief.mandatory_ppe.map((ppe, idx) => (
                          <span key={idx} className="bg-white/80 px-2 py-0.5 rounded text-[10px] border border-gray-200 text-slate-700">
                            {ppe}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Warnings list */}
                    {selectedGuide.warnings && selectedGuide.warnings.length > 0 && (
                      <ul className="space-y-1 text-xs text-amber-950 pl-5 list-disc pt-1 border-t border-amber-200/60">
                        {selectedGuide.warnings.map((w, idx) => (
                          <li key={idx} className="leading-relaxed">{w}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Embedding Status & Missing Info Review Flags */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className={`px-2.5 py-0.5 rounded-full font-mono font-bold border ${
                    selectedGuide.status === 'verified'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : selectedGuide.status === 'rejected'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}>
                    {(selectedGuide.status || 'draft').toUpperCase()} · v{selectedGuide.version || 1}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full font-semibold border ${
                    selectedGuide.embedding_status === 'indexed'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : selectedGuide.embedding_status === 'failed'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                    {selectedGuide.embedding_status === 'indexed'
                      ? 'Ready for AI Search'
                      : selectedGuide.embedding_status === 'failed'
                      ? 'AI Search Setup Failed'
                      : 'Preparing for AI Search'}
                  </span>
                  {selectedGuide.embedding_status === 'failed' && currentRole === 'senior' && (
                    <button
                      type="button"
                      disabled={isRetryingEmbed}
                      onClick={() => handleRetryEmbedding(selectedGuide.id)}
                      className="px-2.5 py-0.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold cursor-pointer"
                    >
                      {isRetryingEmbed ? 'Retrying...' : 'Retry Search Setup'}
                    </button>
                  )}
                </div>

                {selectedGuide.missing_info_flags && selectedGuide.missing_info_flags.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                    <div className="font-bold flex items-center space-x-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Missing / Uncertain Details Flagged for Senior Review</span>
                    </div>
                    <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                      {selectedGuide.missing_info_flags.map((f, idx) => <li key={idx}>{f}</li>)}
                    </ul>
                  </div>
                )}

                {selectedGuide.purpose && (
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <span className="font-bold text-slate-900">Purpose: </span>
                    {selectedGuide.purpose}
                  </div>
                )}

                {selectedGuide.prerequisites && selectedGuide.prerequisites.length > 0 && (
                  <div className="text-xs text-slate-700 space-y-1">
                    <span className="font-bold text-slate-900">Prerequisites:</span>
                    <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                      {selectedGuide.prerequisites.map((p, idx) => <li key={idx}>{p}</li>)}
                    </ul>
                  </div>
                )}

                {selectedGuide.ppe_required && selectedGuide.ppe_required.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-bold text-slate-700">PPE:</span>
                    {selectedGuide.ppe_required.map((p, idx) => (
                      <span key={idx} className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-medium">{p}</span>
                    ))}
                  </div>
                )}

                {selectedGuide.original_transcript && (
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
                    <div className="font-bold text-slate-800">Original Source ({selectedGuide.language})</div>
                    <p className="italic">&ldquo;{selectedGuide.original_transcript}&rdquo;</p>
                    {selectedGuide.english_transcript && selectedGuide.english_transcript !== selectedGuide.original_transcript && (
                      <>
                        <div className="font-bold text-slate-800 pt-1">English Translation</div>
                        <p>{selectedGuide.english_transcript}</p>
                      </>
                    )}
                  </div>
                )}

                {/* Steps Section */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">
                    Procedural Steps ({selectedGuide.steps.length})
                  </h4>
                  <div className="space-y-2.5">
                    {selectedGuide.steps.map((step, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-2xl bg-white border border-slate-200/80 flex items-start space-x-3 text-xs text-gray-900 leading-relaxed shadow-xs transition-transform duration-200 hover:translate-x-1"
                      >
                        <span className="w-5 h-5 rounded-full bg-amber-500 text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                          {idx + 1}
                        </span>
                        <div className="flex-1 font-sans">{step}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tools Required */}
                {selectedGuide.tools_required && selectedGuide.tools_required.length > 0 && (
                  <div className="pt-2">
                    <div className="text-xs font-bold text-slate-700 mb-2 flex items-center space-x-1.5">
                      <Wrench className="w-3.5 h-3.5 text-amber-600" />
                      <span>Required Tools & Instruments:</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedGuide.tools_required.map((tool, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Common Mistakes */}
                {selectedGuide.common_mistakes && selectedGuide.common_mistakes.length > 0 && (
                  <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200 space-y-1">
                    <div className="text-[11px] font-mono font-bold text-rose-800 uppercase">
                      Common Operator Mistakes to Avoid
                    </div>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {selectedGuide.common_mistakes.map((m, idx) => (
                        <li key={idx} className="flex items-start space-x-2">
                          <span className="text-rose-600 font-bold">×</span>
                          <span>{m}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Troubleshooting Guidance */}
                {selectedGuide.troubleshooting && selectedGuide.troubleshooting.length > 0 && (
                  <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-1">
                    <div className="text-[11px] font-mono font-bold text-sky-900 uppercase">
                      Troubleshooting Guidance
                    </div>
                    <ul className="space-y-1 text-xs text-slate-700 list-disc pl-5">
                      {selectedGuide.troubleshooting.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Senior Oversight Only: View Training Attempts (no quiz-taking or operator AI Assistant buttons) */}
                {selectedGuide.status === 'verified' && (
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenTrainingHistoryOnly(selectedGuide)}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs shadow-xs transition-all flex items-center justify-center space-x-2 cursor-pointer"
                    >
                      <GraduationCap className="w-4 h-4 text-amber-400" />
                      <span>View Operator Training Results</span>
                    </button>
                  </div>
                )}

              </div>
            ) : (
              /* Clean Empty State (Zero Ghost Data) */
              <div className="p-12 rounded-3xl bg-white border-2 border-dashed border-slate-200 text-center space-y-3 flex flex-col items-center justify-center min-h-[380px]">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
                  <FileAudio className="w-7 h-7" />
                </div>
                <h4 className="text-base font-bold text-gray-900">No Training Card Generated Yet</h4>
                <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                  Record live audio or paste technician notes in the left panel, then click <strong>"+ Generate New Training Card"</strong>.
                </p>
              </div>
            )}

          </div>

        </div>
      )}

      {/* ================================================================ */}
      {/* SENIOR TAB 2: REVIEW QUEUE (DRAFT VERIFICATION WORKFLOW)         */}
      {/* ================================================================ */}
      {activeTab === 'review_queue' && currentRole === 'senior' && (
        <ReviewQueue
          currentRole={currentRole}
          currentLanguage={currentLanguage}
          onProcedureVerified={loadStoredGuides}
        />
      )}

      {/* ================================================================ */}
      {/* OPERATOR TAB 1: AI ASSISTANT CHAT (GROUNDED IN APPROVED SOPS)    */}
      {/* ================================================================ */}
      {activeTab === 'ask_mentor' && currentRole === 'operator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Main AI Mentor Chat Interface (Cols 1-8) */}
          <div className="lg:col-span-8 flex flex-col h-[680px] rounded-3xl bg-gradient-to-b from-white via-white to-slate-50/60 border border-gray-100 overflow-hidden shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)]">
            
            {/* Chat Header */}
            <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-sm shadow-amber-500/25 shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-gray-900 flex items-center space-x-2">
                    <span>AI Assistant</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Answers from {guides.filter((g) => g.embedding_status === 'indexed').length} available procedure{guides.filter((g) => g.embedding_status === 'indexed').length === 1 ? '' : 's'} · Smart Search
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <label className="text-[11px] font-semibold text-slate-500 flex items-center space-x-1">
                  <Languages className="w-3.5 h-3.5 text-amber-600" />
                  <select
                    aria-label="AI Assistant response language"
                    value={mentorLanguage}
                    onChange={(e) => setMentorLanguage(e.target.value as any)}
                    className="bg-white border border-slate-200 rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    <option value="auto">Auto Detect</option>
                    <option value="en">English</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                  </select>
                </label>
              </div>
            </div>

            {/* Chat Messages Stream */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4">
              {chatMessages.length === 0 ? (
                /* Dynamic Clean Empty State for Chat */
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 p-8 space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                    <MessageSquare className="w-7 h-7" />
                  </div>
                  <h4 className="text-base font-bold text-gray-900">AI Assistant Ready</h4>
                  {guides.length === 0 ? (
                    <>
                      <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                        No approved machine procedures are available yet. Ask your Senior supervisor by submitting an information request.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('request_info')}
                        className="mt-2 px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-md shadow-amber-500/20 transition-all duration-200 cursor-pointer btn-scale"
                      >
                        Request Missing Procedure
                      </button>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                      Ask a question in simple English, Hindi, or Marathi about your factory&apos;s approved machine procedures.
                    </p>
                  )}
                </div>
              ) : (
                chatMessages.map((msg) => {
                  // Strip any accidentally echoed internal procedure IDs from visible text
                  const cleanDisplayText = (text?: string) =>
                    (text || '')
                      .replace(/\(?\b(?:procedure_id|id)\s*[:=]\s*[a-z0-9_-]{8,}\)?/gi, '')
                      .replace(/\s{2,}/g, ' ')
                      .trim();

                  // Group citations by procedure name & version while preserving individual step references
                  const groupedCitations = Array.isArray(msg.citations)
                    ? Object.values(
                        msg.citations.reduce<
                          Record<
                            string,
                            {
                              procedure_id: string;
                              task: string;
                              version: number;
                              steps: number[];
                            }
                          >
                        >((acc, c) => {
                          const key = `${c.procedure_id}:v${c.version}`;
                          if (!acc[key]) {
                            acc[key] = {
                              procedure_id: c.procedure_id,
                              task: c.task,
                              version: c.version,
                              steps: [],
                            };
                          }
                          if (!acc[key].steps.includes(c.step_number)) {
                            acc[key].steps.push(c.step_number);
                          }
                          return acc;
                        }, {})
                      )
                    : [];

                  return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} animate-fade-in`}
                  >
                    <div
                      className={`max-w-[92%] sm:max-w-[85%] rounded-2xl p-4 sm:p-5 shadow-xs transition-all duration-200 break-words overflow-hidden ${
                        msg.role === 'user'
                          ? 'bg-amber-500 text-white font-medium'
                          : msg.isRefusal
                          ? 'bg-slate-100 border border-slate-300 text-slate-800'
                          : 'bg-white border border-slate-200 text-slate-900 shadow-sm'
                      }`}
                    >
                      {/* Attached Photo Thumbnail in User Bubble */}
                      {msg.photoUrl && (
                        <div className="mb-2.5 rounded-xl overflow-hidden max-h-48 border border-white/20 bg-black/10 flex items-center justify-center">
                          {msg.photoUrl.startsWith('data:') || msg.photoUrl.startsWith('/api') || msg.photoUrl.startsWith('http') ? (
                            <img src={msg.photoUrl} alt="Inspection Attachment" className="w-full h-full object-cover max-h-44" />
                          ) : (
                            <div className="p-3 text-xs font-mono text-white/90">
                              📷 [{msg.photoUrl}]
                            </div>
                          )}
                        </div>
                      )}

                      {/* Assistant Metadata Badge */}
                      {msg.role === 'assistant' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200">
                          {msg.isRefusal ? (
                            <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-600">
                              <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0" />
                              <span>Not Enough Verified Information</span>
                            </div>
                          ) : (
                            <div className="flex flex-col space-y-1 min-w-0">
                              <div className="flex items-center space-x-2 text-xs font-bold text-amber-800">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span className="break-words">Verified Source: {msg.citedTask || msg.citedWorker || 'Approved Procedure'}</span>
                              </div>
                              {msg.verifiedBy && (
                                <div className="inline-flex items-center space-x-1.5 text-[11px] text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 font-medium w-fit">
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>
                                    Approved by {msg.verifiedBy}
                                    {msg.verifiedAt ? ` on ${new Date(msg.verifiedAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                                    {msg.version ? ` · v${msg.version}` : ' · v1'}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5">
                            {msg.detectedLanguage && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                                {msg.detectedLanguage.toUpperCase()}
                              </span>
                            )}
                            {msg.responseMode === 'local_extractive_fallback' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                Search Summary
                              </span>
                            )}
                            {msg.retrievalMode && msg.retrievalMode !== 'none' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-600 border border-slate-200 font-medium">
                                {msg.retrievalMode === 'hybrid_pgvector_fts'
                                  ? 'Smart Search'
                                  : msg.retrievalMode === 'pgvector'
                                  ? 'Smart Search'
                                  : msg.retrievalMode === 'pg_fts_only'
                                  ? 'Keyword Match'
                                  : 'Offline Match'}
                              </span>
                            )}
                            {msg.relevanceLevel && (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                  msg.relevanceLevel === 'strong'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                    : msg.relevanceLevel === 'moderate'
                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                    : 'bg-slate-200 text-slate-600 border-slate-300'
                                }`}
                              >
                                {msg.relevanceLevel} match
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Message Content / Structured Grounded Answer */}
                      {msg.role === 'assistant' && !msg.isRefusal && msg.orderedSteps && msg.orderedSteps.length > 0 ? (
                        <div className="space-y-3 text-sm leading-relaxed font-sans">
                          {msg.summary && (
                            <p className="font-medium text-slate-900 break-words">{cleanDisplayText(msg.summary)}</p>
                          )}
                          <ol className="space-y-2 list-decimal pl-5 text-xs sm:text-[13px] text-slate-800">
                            {msg.orderedSteps.map((s, sIdx) => (
                              <li key={sIdx} className="leading-relaxed break-words">{cleanDisplayText(s.text)}</li>
                            ))}
                          </ol>
                        </div>
                      ) : (
                        <div className="text-sm leading-relaxed whitespace-pre-line font-sans break-words">
                          {msg.role === 'assistant' ? cleanDisplayText(msg.content) : msg.content}
                        </div>
                      )}

                      {/* Safety Warnings Box */}
                      {msg.role === 'assistant' && msg.safetyWarnings && msg.safetyWarnings.length > 0 && (
                        <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                          <div className="font-bold flex items-center space-x-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>Safety Precautions</span>
                          </div>
                          <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                            {msg.safetyWarnings.map((w, wIdx) => <li key={wIdx} className="break-words">{w}</li>)}
                          </ul>
                        </div>
                      )}

                      {/* Missing Details Notice */}
                      {msg.role === 'assistant' && msg.missingDetails && msg.missingDetails.length > 0 && (
                        <div className="mt-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-0.5">
                          <div className="font-bold text-slate-700">Not Listed in the Approved Procedure:</div>
                          <ul className="list-disc pl-4">
                            {msg.missingDetails.map((d, dIdx) => <li key={dIdx} className="break-words">{d}</li>)}
                          </ul>
                        </div>
                      )}

                      {/* Grouped Clickable Verified Sources (by procedure, preserving step refs) */}
                      {msg.role === 'assistant' && groupedCitations.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                            Verified Sources
                          </span>
                          <div className="flex flex-col gap-1.5">
                            {groupedCitations.map((grp) => (
                              <button
                                key={`${grp.procedure_id}-v${grp.version}`}
                                type="button"
                                onClick={() => openVerifiedSop(grp.procedure_id)}
                                className="w-full text-left px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200 text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors"
                                title={`Open procedure: ${grp.task}`}
                              >
                                <span className="inline-flex items-center space-x-1.5 min-w-0">
                                  <BookOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  <span className="break-words">{grp.task}</span>
                                </span>
                                <span className="flex flex-wrap items-center gap-1 shrink-0">
                                  <span className="px-1.5 py-0.5 rounded bg-white/80 border border-amber-200 font-mono text-[10px] text-amber-800">
                                    v{grp.version}
                                  </span>
                                  {grp.steps
                                    .slice()
                                    .sort((a, b) => a - b)
                                    .map((stepNum) => (
                                      <span
                                        key={stepNum}
                                        className="px-1.5 py-0.5 rounded bg-amber-200/70 font-mono text-[10px] text-amber-950"
                                      >
                                        Step {stepNum}
                                      </span>
                                    ))}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Insufficient Evidence -> One-click Knowledge Request Workflow */}
                      {msg.role === 'assistant' && msg.isRefusal && (
                        <div className="mt-3 pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">Need this verified procedure?</span>
                          <button
                            type="button"
                            onClick={() => handleRequestMissingSop(msg.originalQuestion)}
                            className="px-3.5 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Request Missing SOP →
                          </button>
                        </div>
                      )}

                      {/* Collapsible "What I Saw" Multimodal Inspection Panel */}
                      {msg.photoAnalysis && (
                        <div className="mt-3 pt-3 border-t border-slate-200/80 space-y-2">
                          <button
                            type="button"
                            onClick={() => toggleInspection(msg.id)}
                            className="flex items-center justify-between w-full text-xs font-bold text-amber-800 hover:text-amber-900 cursor-pointer"
                          >
                            <span className="flex items-center space-x-1.5">
                              <Eye className="w-4 h-4 text-amber-600" />
                              <span>Multimodal Defect Inspection Panel (&ldquo;What I Saw&rdquo;)</span>
                            </span>
                            {expandedInspections[msg.id] ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>

                          {expandedInspections[msg.id] && (
                            <div className="p-3 bg-amber-50/70 border border-amber-200/70 rounded-2xl space-y-2 text-xs text-slate-800 animate-fade-in">
                              <div>
                                <span className="font-bold text-amber-950 font-mono uppercase text-[10px]">Identified Machine:</span>
                                <p className="font-semibold text-gray-900">{msg.photoAnalysis.machine_type_guess}</p>
                              </div>

                              <div>
                                <span className="font-bold text-amber-950 font-mono uppercase text-[10px]">Observable Features:</span>
                                <ul className="list-disc pl-4 space-y-0.5 text-slate-700 text-[11px] mt-0.5">
                                  {msg.photoAnalysis.observed_features.map((feat, idx) => (
                                    <li key={idx}>{feat}</li>
                                  ))}
                                </ul>
                              </div>

                              {msg.photoAnalysis.likely_issue_candidates.length > 0 && (
                                <div>
                                  <span className="font-bold text-amber-950 font-mono uppercase text-[10px]">Likely Issue Candidates:</span>
                                  <div className="space-y-1 mt-0.5">
                                    {msg.photoAnalysis.likely_issue_candidates.map((cand, idx) => (
                                      <div key={idx} className="flex items-center justify-between bg-white/80 px-2.5 py-1 rounded-xl border border-amber-200/50 text-[11px]">
                                        <span className="font-medium text-slate-900">{cand.issue}</span>
                                        <span className="font-mono text-amber-700 font-bold">{Math.round(cand.confidence * 100)}%</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {(msg.uncertaintyNote || msg.photoAnalysis.uncertainty_note) && (
                                <div className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 text-[11px]">
                                  <span className="font-bold text-slate-800">Uncertainty: </span>
                                  <span>{msg.uncertaintyNote || msg.photoAnalysis.uncertainty_note}</span>
                                </div>
                              )}

                              {msg.photoAnalysis.safety_concerns.length > 0 && (
                                <div className="p-2 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-[11px] font-semibold flex items-center space-x-2">
                                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                                  <span>{msg.photoAnalysis.safety_concerns[0]}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Machine & Step Citation Footer */}
                      {msg.citedMachine && !msg.isRefusal && (
                        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                          <span>Target: {msg.citedMachine}</span>
                          {msg.citedStepNumber && <span>Step #{msg.citedStepNumber}</span>}
                        </div>
                      )}
                    </div>

                    <span className="text-[10px] text-slate-400 mt-1 px-1">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  );
                })
              )}

              {/* Typing Indicator Animation */}
              {chatLoading && (
                <div className="flex items-center space-x-3 text-slate-700 text-xs p-3.5 px-4 rounded-2xl bg-white border border-gray-100 shadow-sm w-fit animate-fade-in">
                  <div className="w-7 h-7 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-semibold text-gray-900">AI Assistant</span>
                    <div className="flex items-center space-x-1 pt-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-[typingDot_1.2s_infinite_ease-in-out]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-[typingDot_1.2s_infinite_ease-in-out_0.2s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-[typingDot_1.2s_infinite_ease-in-out_0.4s]" />
                      <span className="text-[11px] text-slate-500 ml-1 font-sans">Finding the right steps...</span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={chatBottomRef} />
            </div>

            {/* Quick Prompt Test Pills (Dynamic from Guides or Empty Ready State) */}
            {guides.length > 0 ? (
              <div className="px-6 py-2.5 bg-slate-50/80 border-t border-gray-100 overflow-x-auto flex gap-2 items-center animate-fade-in transition-all duration-300">
                <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider shrink-0 self-center">
                  Quick Test:
                </span>
                {guides.slice(0, 4).map((g) => {
                  const machine = g.machine_or_area || g.machine_tag || 'Machinery';
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => handleMentorChatSubmit(undefined, `How do I perform ${g.task} on ${machine}?`)}
                      className="text-xs px-3.5 py-1.5 rounded-full bg-white hover:bg-slate-100 text-slate-700 hover:text-amber-800 border border-slate-200/80 whitespace-nowrap transition-all duration-200 shadow-xs cursor-pointer btn-scale max-w-xs truncate font-medium"
                      title={`Ask AI Mentor: ${g.task}`}
                    >
                      {machine}: {g.task}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="px-6 py-2 bg-slate-50/60 border-t border-gray-100 flex items-center space-x-2 text-xs text-slate-500 font-mono">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                <span>AI Mentor Ready · Ingest and approve guides to generate dynamic quick prompts</span>
              </div>
            )}

            {/* Chat Input Box */}
            <form onSubmit={handleMentorChatSubmit} className="p-4 border-t border-gray-100 bg-white space-y-2">
              {/* Staged Photo Preview */}
              {chatPhotoPreview && (
                <div className="flex items-center justify-between p-2 bg-amber-50 border border-amber-200 rounded-2xl animate-fade-in">
                  <div className="flex items-center space-x-2">
                    <img src={chatPhotoPreview} alt="Preview" className="w-10 h-10 rounded-xl object-cover border border-amber-300" />
                    <div>
                      <span className="text-xs font-bold text-amber-900 block">Machinery Photo Staged</span>
                      <span className="text-[10px] text-amber-700">Multimodal vision defect inspection will trigger</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setChatPhotoFile(null); setChatPhotoPreview(null); }}
                    className="text-xs text-amber-800 hover:text-rose-600 font-bold px-2 py-1 cursor-pointer"
                  >
                    ✕ Remove
                  </button>
                </div>
              )}

              <div className="flex items-center space-x-2">
                <input
                  ref={chatFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setChatPhotoFile(file);
                      const r = new FileReader();
                      r.onload = () => setChatPhotoPreview(r.result as string);
                      r.readAsDataURL(file);
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <input
                  ref={chatCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setChatPhotoFile(file);
                      const r = new FileReader();
                      r.onload = () => setChatPhotoPreview(r.result as string);
                      r.readAsDataURL(file);
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => chatCameraInputRef.current?.click()}
                  className="p-3 rounded-full bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-700 border border-slate-200 transition-colors cursor-pointer shrink-0"
                  title="Capture Machinery Photo with Camera"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => chatFileInputRef.current?.click()}
                  className="p-3 rounded-full bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-700 border border-slate-200 transition-colors cursor-pointer shrink-0"
                  title="Upload Machinery Photo for Defect Troubleshooting"
                >
                  <Upload className="w-4 h-4" />
                </button>

                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask about a machine procedure or describe a photo issue..."
                  className="flex-1 min-w-0 bg-slate-50 border border-slate-200/80 focus:border-amber-500 focus:bg-white rounded-full px-4 sm:px-5 py-3 text-sm text-gray-900 placeholder-slate-400 focus:outline-none transition-all duration-200"
                  disabled={chatLoading}
                />
                <button
                  type="submit"
                  disabled={chatLoading || (!chatInput.trim() && !chatPhotoFile && !chatPhotoPreview)}
                  className="px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white font-bold text-sm shadow-md shadow-amber-500/20 transition-all duration-300 flex items-center space-x-1.5 shrink-0 cursor-pointer btn-scale"
                >
                  <span>Ask</span>
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>

          </div>

          {/* Right Panel: Approved Machine Procedures (Cols 9-12) */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-gray-900 tracking-tight flex items-center space-x-2">
                <BookOpen className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Approved Machine Procedures</span>
              </h3>
              <span className="text-xs text-slate-600 font-semibold bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                {guides.filter((g) => g.status === 'verified').length} Available Procedure{guides.filter((g) => g.status === 'verified').length === 1 ? '' : 's'}
              </span>
            </div>

            {guides.length === 0 ? (
              /* Clean Empty State (Zero Ghost Data) */
              <div className="p-8 rounded-3xl bg-white border-2 border-dashed border-slate-200 text-center space-y-3 flex flex-col items-center justify-center min-h-[300px]">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                  <Layers className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-gray-900">No Approved Procedures Yet</h4>
                <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
                  Approved machine procedures from your Senior supervisor will appear here once published.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('request_info')}
                  className="mt-2 px-5 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-all cursor-pointer shadow-xs btn-scale"
                >
                  Request Missing Procedure
                </button>
              </div>
            ) : (
              /* List of Approved Machine Procedures (no title truncation) */
              <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                {guides
                  .filter((g) => g.status === 'verified')
                  .map((g) => {
                    const searchReady = g.embedding_status === 'indexed';
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setSelectedGuide(g);
                          openVerifiedSop(g.id);
                        }}
                        className={`w-full text-left p-4 rounded-2xl cursor-pointer transition-all duration-200 border hover:border-amber-400 ${
                          selectedGuide?.id === g.id
                            ? 'bg-amber-50/50 border-amber-500 shadow-sm ring-1 ring-amber-400/30'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[11px] text-amber-800 font-semibold block">
                              {g.machine_or_area}
                            </span>
                            <h4 className="text-xs sm:text-[13px] font-bold text-gray-900 mt-0.5 break-words leading-snug">
                              {g.task}
                            </h4>
                          </div>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                            {g.steps.length} {g.steps.length === 1 ? 'Step' : 'Steps'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 text-[11px] text-slate-600">
                          <span className="inline-flex items-center space-x-1.5 min-w-0">
                            <User className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span className="font-medium truncate">{g.worker_name || 'Senior Reviewer'}</span>
                          </span>
                          {!searchReady && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                              Not ready for AI search yet
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

        </div>
      )}

      {/* ================================================================ */}
      {/* OPERATOR TAB 2: REQUEST INFORMATION / KNOWLEDGE NEED            */}
      {/* ================================================================ */}
      {activeTab === 'request_info' && currentRole === 'operator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fade-in">
          
          {/* Header Card for Knowledge Request */}
          <div className="lg:col-span-12 p-6 rounded-3xl bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-slate-50 border border-amber-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-start space-x-3.5">
              <div className="p-3 rounded-2xl bg-amber-500 text-white shrink-0 shadow-sm shadow-amber-500/30">
                <HelpCircle className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] font-mono font-bold uppercase bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full">
                    Shop Floor Feedback Loop
                  </span>
                  <span className="text-xs font-mono text-slate-500">Direct to Senior Verification Queue</span>
                </div>
                <h3 className="text-lg font-bold text-gray-900 mt-1">
                  Request Missing Information or Machine Procedure
                </h3>
                <p className="text-xs text-slate-600 max-w-2xl mt-0.5 leading-relaxed">
                  Missing a Standard Operating Procedure (SOP), safety threshold, or troubleshooting guideline? Submit your request below. It will immediately stage as an actionable draft cue in the Senior Superintendent's verification queue.
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2 shrink-0">
              <span className="px-3 py-1 rounded-full bg-white border border-amber-300 text-amber-800 text-xs font-bold font-mono shadow-2xs">
                {recentRequests.length} Staged Request{recentRequests.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {/* Success Banner */}
          {requestSuccessBanner && (
            <div className="lg:col-span-12 p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 flex items-center justify-between shadow-xs animate-screen-enter">
              <div className="flex items-center space-x-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span className="text-xs font-bold">{requestSuccessBanner}</span>
              </div>
              <button
                onClick={() => setRequestSuccessBanner(null)}
                className="text-emerald-700 hover:text-emerald-950 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* Left Column (Cols 1-7): Knowledge Need Request Form */}
          <div className="lg:col-span-7 space-y-6">
            <form 
              onSubmit={handleKnowledgeRequestSubmit}
              className="p-7 rounded-3xl bg-white border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)] space-y-5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <h4 className="text-sm font-bold text-gray-900 flex items-center space-x-2">
                  <FileText className="w-4 h-4 text-amber-600" />
                  <span>Procedure Need Specification</span>
                </h4>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-bold">
                  Operator Submission
                </span>
              </div>

              {/* Topic / Task Title */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Procedure or Missing Knowledge Topic <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={requestTopic}
                  onChange={(e) => setRequestTopic(e.target.value)}
                  placeholder="e.g., Lathe Turret Vibration & Coupler Alignment SOP"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-xs font-medium text-slate-800 placeholder:text-slate-400"
                />
              </div>

              {/* Machine Workcenter & Urgency */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Target Machine / Workcenter
                  </label>
                  <select
                    value={requestMachine}
                    onChange={(e) => setRequestMachine(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-xs font-medium text-slate-800 bg-white"
                  >
                    <option value="CNC Turning Center DX-200">CNC Turning Center DX-200</option>
                    <option value="5-Axis VMC Milling">5-Axis VMC Milling (BFW Agni)</option>
                    <option value="Windsor SP-130 Molding">Windsor SP-130 Injection Molding</option>
                    <option value="100T Hydraulic Forming Press">100T Hydraulic Forming Press</option>
                    <option value="Thermax Boiler 2.5 TPH">Thermax Industrial Boiler 2.5 TPH</option>
                    <option value="General Shop Floor Tooling">General Shop Floor Tooling</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Shift Priority / Impact
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRequestPriority('routine')}
                      className={`py-2 px-1 text-center rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                        requestPriority === 'routine'
                          ? 'bg-slate-800 text-white border-slate-800 shadow-xs'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Routine
                    </button>
                    <button
                      type="button"
                      onClick={() => setRequestPriority('high')}
                      className={`py-2 px-1 text-center rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                        requestPriority === 'high'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      High
                    </button>
                    <button
                      type="button"
                      onClick={() => setRequestPriority('urgent')}
                      className={`py-2 px-1 text-center rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                        requestPriority === 'urgent'
                          ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                          : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                      }`}
                    >
                      Urgent
                    </button>
                  </div>
                </div>
              </div>

              {/* Specific Details / Observation */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Detailed Observation & Information Needed <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  rows={4}
                  value={requestDetails}
                  onChange={(e) => setRequestDetails(e.target.value)}
                  placeholder="Describe what symptom occurred, what specific calibration step or tool size is unknown, or why this procedure is needed for the shift..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-xs font-medium text-slate-800 placeholder:text-slate-400"
                />
              </div>

              {/* Requester Name / Shift Tag */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Logged By (Operator Name / Shift Tag)
                </label>
                <input
                  type="text"
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800"
                />
              </div>

              {/* Submit & Reset Actions */}
              <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setRequestTopic('');
                    setRequestDetails('');
                    setRequestPriority('routine');
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                >
                  Clear Form
                </button>

                <button
                  type="submit"
                  disabled={isSubmittingRequest || !requestTopic.trim()}
                  className="px-6 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-amber-500/25 transition-all flex items-center space-x-2 cursor-pointer btn-scale"
                >
                  <Send className={`w-3.5 h-3.5 ${isSubmittingRequest ? 'animate-spin' : ''}`} />
                  <span>{isSubmittingRequest ? 'Submitting to Queue...' : 'Submit Request to Senior Queue'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Right Column (Cols 8-12): Shop Floor Queue */}
          <div className="lg:col-span-5 space-y-6">

            {/* Recent Logged Requests in Queue */}
            <div className="p-6 rounded-3xl bg-white border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)] space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center space-x-1.5">
                  <Inbox className="w-3.5 h-3.5 text-slate-600" />
                  <span>Staged Requests in Senior Queue ({recentRequests.length})</span>
                </span>
                <span className="text-[10px] font-mono text-emerald-600 font-bold">Live Sync</span>
              </div>

              {recentRequests.length === 0 ? (
                <div className="py-6 text-center text-slate-400 text-xs">
                  <Clock className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                  <p>No operator requests yet.</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Submit the form to send a request to the Senior review queue.</p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {recentRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-2xl bg-slate-50/70 border border-slate-200/80 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-gray-900 line-clamp-1">
                          {req.topic}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 uppercase ${
                          req.status === 'fulfilled'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'closed'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {req.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 line-clamp-2">{req.details}</p>
                      {req.resolvedProcedure && (
                        <div className="text-[11px] text-emerald-700 font-semibold">
                          Resolved by SOP: {req.resolvedProcedure.task} (v{req.resolvedProcedure.version})
                        </div>
                      )}
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{req.machineOrArea} · {req.priority}</span>
                        <span>{new Date(req.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

        </div>
      )}

      {/* ================================================================ */}
      {/* SHARED TAB 3: MACHINE SOUND CHECK (SENIOR BASELINE + INSPECTION) */}
      {/* ================================================================ */}
      {activeTab === 'sound_anomaly' && (
        <SoundAnomalyPanel
          currentRole={currentRole}
          onOpenSop={openVerifiedSop}
        />
      )}

      {/* ================================================================ */}
      {/* OPERATOR TAB 4: TRAINING & QUIZ (DEDICATED INLINE WORKSPACE)     */}
      {/* ================================================================ */}
      {activeTab === 'training_quiz' && currentRole === 'operator' && (
        <div className="space-y-6 animate-fade-in">
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center space-x-2 text-amber-700 text-[11px] uppercase tracking-wider font-bold">
                <GraduationCap className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Training &amp; Quiz</span>
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">
                Practice Approved Machine Procedures
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Select an approved procedure to read its steps, review the safety checklist, take a short quiz, and track your previous scores.
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-2.5 shrink-0">
              <div className="min-w-[220px]">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Approved Procedure
                </label>
                <select
                  aria-label="Select approved procedure for training"
                  value={selectedTrainingGuideId}
                  onChange={(e) => setSelectedTrainingGuideId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-xs font-medium text-slate-900 outline-none"
                >
                  <option value="">Choose a procedure...</option>
                  {guides
                    .filter((g) => g.status === 'verified')
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.task} ({g.machine_or_area} · v{g.version || 1})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Language
                </label>
                <select
                  aria-label="Training display language"
                  value={trainingLanguage}
                  onChange={(e) => setTrainingLanguage(e.target.value as 'en' | 'hi' | 'mr')}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-900 outline-none cursor-pointer"
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                  <option value="mr">मराठी (Marathi)</option>
                </select>
              </div>

              <button
                type="button"
                disabled={!selectedTrainingGuideId || isLoadingTraining}
                onClick={() => handleLoadInlineTraining(selectedTrainingGuideId)}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                {isLoadingTraining ? 'Loading...' : 'Start Training'}
              </button>
            </div>
          </div>

          {guides.filter((g) => g.status === 'verified').length === 0 ? (
            <div className="p-10 rounded-2xl bg-white border-2 border-dashed border-slate-200 text-center space-y-2">
              <GraduationCap className="w-8 h-8 text-slate-300 mx-auto" />
              <h4 className="text-sm font-bold text-slate-900">No Approved Procedures Available</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Training and quizzes unlock automatically once a Senior supervisor approves machine procedures for your factory.
              </p>
            </div>
          ) : isLoadingTraining ? (
            <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-500 space-y-2">
              <RefreshCw className="w-6 h-6 animate-spin text-amber-600 mx-auto" />
              <p className="font-semibold text-slate-700">Loading training instructions and quiz...</p>
            </div>
          ) : !trainingData ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
              {guides
                .filter((g) => g.status === 'verified')
                .map((g) => (
                  <div
                    key={g.id}
                    className="p-5 rounded-2xl bg-white border border-slate-200/80 hover:border-amber-300 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4 h-full"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-amber-800">{g.machine_or_area}</span>
                        <span className="font-mono text-slate-500">v{g.version || 1}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 break-words">{g.task}</h4>
                      <p className="text-xs text-slate-500">
                        {g.steps.length} {g.steps.length === 1 ? 'step' : 'steps'} · Approved by {g.verified_by || 'Senior Supervisor'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLoadInlineTraining(g.id)}
                      className="w-full py-2 rounded-xl bg-amber-50 hover:bg-amber-500 text-amber-900 hover:text-white border border-amber-200 text-xs font-bold transition-all cursor-pointer"
                    >
                      Open Training &amp; Quiz
                    </button>
                  </div>
                ))}
            </div>
          ) : (
            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                      {trainingData.machine_or_area}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                      Version {trainingData.procedure_version || 1}
                    </span>
                  </div>
                  <h4 className="text-lg font-extrabold text-slate-900 mt-1.5 break-words">
                    {trainingData.procedure_task}
                  </h4>
                  {trainingLanguage !== 'en' && (
                    <p className="text-[11px] text-amber-800 mt-1">
                      Original vernacular instructions are shown alongside English wherever recorded. Quiz questions follow the approved English procedure text.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTrainingData(null);
                    setQuizResult(null);
                    setQuizSubmitted(false);
                    setQuizAnswers({});
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 cursor-pointer"
                >
                  Change Procedure
                </button>
              </div>

              {/* Sub-tab Switcher */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2.5 print:hidden">
                <button
                  type="button"
                  onClick={() => setActiveTrainingTab('sop')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                    activeTrainingTab === 'sop'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <FileCheck className="w-3.5 h-3.5" />
                  <span>Training Instructions</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTrainingTab('checklist')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                    activeTrainingTab === 'checklist'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>Safety Checklist</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTrainingTab('quiz')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                    activeTrainingTab === 'quiz'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Take Quiz ({trainingData.questions.length})</span>
                </button>
              </div>

              {trainingError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                  {trainingError}
                </div>
              )}

              {/* Sub-tab: Training Instructions */}
              {activeTrainingTab === 'sop' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 print:hidden">
                    <span className="text-xs text-slate-500">Read all steps and safety precautions before taking the quiz.</span>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-amber-400" />
                      <span>Print Card</span>
                    </button>
                  </div>

                  {trainingData.bilingual_sop.warnings.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                      <div className="font-bold flex items-center space-x-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Important Safety Precautions</span>
                      </div>
                      <ul className="pl-5 list-disc space-y-0.5 text-[11px]">
                        {trainingData.bilingual_sop.warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {trainingData.bilingual_sop.steps_bilingual.map((st) => (
                      <div
                        key={st.step_number}
                        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start space-x-3 text-xs"
                      >
                        <span className="w-6 h-6 rounded-full bg-amber-500 text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {st.step_number}
                        </span>
                        <div className="flex-1 space-y-1 min-w-0">
                          <div className="font-semibold text-slate-900 break-words">{st.text_en}</div>
                          {st.text_vernacular && st.text_vernacular !== st.text_en && (
                            <div className="text-slate-600 break-words">{st.text_vernacular}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveTrainingTab('quiz')}
                      className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Proceed to Quiz →
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-tab: Safety Checklist */}
              {activeTrainingTab === 'checklist' && (
                <div className="space-y-2.5">
                  {trainingData.checklist.map((item) => (
                    <label
                      key={item.step_number}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start space-x-3 text-xs text-slate-900 cursor-pointer hover:bg-white transition-all"
                    >
                      <input type="checkbox" className="mt-0.5 rounded text-amber-600 focus:ring-amber-500" />
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="font-bold flex items-center justify-between gap-2">
                          <span className="break-words">{item.title}</span>
                          <span className="font-mono text-[10px] text-slate-500 shrink-0">Step {item.step_number}</span>
                        </div>
                        <p className="text-slate-600 break-words">{item.description}</p>
                        {item.critical_warning && (
                          <div className="text-amber-800 font-semibold text-[11px] flex items-center space-x-1 pt-0.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>{item.critical_warning}</span>
                          </div>
                        )}
                      </div>
                    </label>
                  ))}
                </div>
              )}

              {/* Sub-tab: Quiz */}
              {activeTrainingTab === 'quiz' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>All questions come directly from this approved procedure.</span>
                    <span className="font-bold text-amber-800">Passing score: 80%</span>
                  </div>

                  {quizResult && (
                    <div
                      className={`p-4 rounded-2xl border ${
                        quizResult.passed
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      } space-y-1`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm">
                          {quizResult.passed ? 'Quiz Passed!' : 'Keep Practicing — Try Again'}
                        </span>
                        <span className="text-2xl font-black font-mono tabular-nums">
                          {quizResult.score_pct}%
                        </span>
                      </div>
                      <p className="text-xs">
                        You answered {quizResult.correct_count} out of {quizResult.total_questions} questions correctly.
                      </p>
                    </div>
                  )}

                  {trainingData.questions.length === 0 ? (
                    <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                      Quiz questions are temporarily unavailable for this procedure. Please try again later.
                    </div>
                  ) : (
                    <>
                      <div className="space-y-4">
                        {trainingData.questions.map((q, qIdx) => {
                          const selectedOpt = quizAnswers[q.id];
                          return (
                            <div
                              key={q.id}
                              className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-bold text-xs sm:text-[13px] text-slate-900 break-words">
                                  Q{qIdx + 1}. {q.question}
                                </span>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                                  Step {q.source_step_number}
                                </span>
                              </div>

                              <div className="space-y-1.5">
                                {q.options.map((opt, optIdx) => {
                                  let optStyle = 'bg-white border-slate-200 hover:border-amber-400 text-slate-700';
                                  if (selectedOpt === optIdx) {
                                    optStyle = 'bg-amber-50 border-amber-500 font-semibold text-amber-950 ring-1 ring-amber-400/30';
                                  }
                                  if (quizSubmitted) {
                                    if (optIdx === q.correct_option_index) {
                                      optStyle = 'bg-emerald-50 border-emerald-500 font-bold text-emerald-900';
                                    } else if (selectedOpt === optIdx && optIdx !== q.correct_option_index) {
                                      optStyle = 'bg-rose-50 border-rose-400 text-rose-900';
                                    }
                                  }
                                  return (
                                    <label
                                      key={optIdx}
                                      onClick={() => handleSelectQuizAnswer(q.id, optIdx)}
                                      className={`p-2.5 rounded-xl border text-xs flex items-center space-x-2.5 cursor-pointer transition-all ${optStyle}`}
                                    >
                                      <input
                                        type="radio"
                                        name={q.id}
                                        checked={selectedOpt === optIdx}
                                        onChange={() => {}}
                                        disabled={quizSubmitted}
                                        className="text-amber-600 focus:ring-amber-500"
                                      />
                                      <span className="flex-1 break-words">{opt}</span>
                                    </label>
                                  );
                                })}
                              </div>

                              {quizSubmitted && (
                                <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 space-y-1">
                                  <div>
                                    <strong>Why:</strong> {q.explanation}
                                  </div>
                                  {q.grounded_source_quote && (
                                    <div className="text-[11px] text-slate-500 italic">
                                      &ldquo;{q.grounded_source_quote}&rdquo;
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-end gap-3">
                        {quizSubmitted ? (
                          <button
                            type="button"
                            onClick={() => {
                              setQuizSubmitted(false);
                              setQuizResult(null);
                              setQuizAnswers({});
                            }}
                            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                          >
                            Retake Quiz
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSubmitTrainingQuiz}
                            className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs cursor-pointer inline-flex items-center space-x-1.5"
                          >
                            <Check className="w-4 h-4" />
                            <span>Submit Quiz</span>
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Previous Training Attempts */}
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Your Previous Attempts
                  </h5>
                  {loadingTrainingHistory && <span className="text-[11px] text-slate-400">Loading...</span>}
                </div>
                {trainingHistory.length === 0 ? (
                  <p className="text-xs text-slate-400">No quiz attempts saved for this procedure yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {trainingHistory.map((attempt) => (
                      <div
                        key={attempt.id}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
                      >
                        <div className="flex items-center space-x-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              attempt.passed
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {attempt.passed ? 'PASS' : 'RETRY'}
                          </span>
                          <span className="font-mono font-bold text-slate-800 tabular-nums">
                            {attempt.score_pct}% ({attempt.correct_count}/{attempt.total_questions})
                          </span>
                          <span className="text-[11px] text-slate-500">v{attempt.procedure_version}</span>
                        </div>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {new Date(attempt.completed_at).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VERIFIED SOP VIEWER MODAL (opened from AI Mentor clickable citations) */}
      {(viewingSop || loadingSopId) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in"
          onClick={(e) => { if (e.target === e.currentTarget) setViewingSop(null); }}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full max-h-[88vh] overflow-y-auto shadow-2xl space-y-4 border border-gray-100">
            {loadingSopId && !viewingSop ? (
              <div className="py-10 text-center text-xs text-slate-500">Loading verified SOP...</div>
            ) : viewingSop && (
              <>
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                        VERIFIED · v{viewingSop.version || 1}
                      </span>
                      <span className="text-[10px] font-mono font-bold uppercase text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                        {viewingSop.machine_or_area}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-gray-900">{viewingSop.task}</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Author: {viewingSop.worker_name}
                      {viewingSop.verified_by ? ` · Approved by ${viewingSop.verified_by}` : ''}
                      {viewingSop.verified_at ? ` on ${new Date(viewingSop.verified_at).toLocaleDateString()}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingSop(null)}
                    className="text-slate-400 hover:text-gray-700 text-xs font-bold cursor-pointer p-1.5"
                  >
                    ✕ Close
                  </button>
                </div>

                {viewingSop.purpose && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <span className="font-bold text-slate-900">Purpose: </span>{viewingSop.purpose}
                  </div>
                )}

                {viewingSop.warnings && viewingSop.warnings.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                    <div className="font-bold flex items-center space-x-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Safety Warnings</span>
                    </div>
                    <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                      {viewingSop.warnings.map((w, idx) => <li key={idx}>{w}</li>)}
                    </ul>
                  </div>
                )}

                {viewingSop.ppe_required && viewingSop.ppe_required.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-bold text-slate-700">Required PPE:</span>
                    {viewingSop.ppe_required.map((p, idx) => (
                      <span key={idx} className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900">{p}</span>
                    ))}
                  </div>
                )}

                {viewingSop.prerequisites && viewingSop.prerequisites.length > 0 && (
                  <div className="text-xs text-slate-700 space-y-1">
                    <span className="font-bold text-slate-900">Prerequisites:</span>
                    <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                      {viewingSop.prerequisites.map((p, idx) => <li key={idx}>{p}</li>)}
                    </ul>
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">
                    Ordered Steps ({viewingSop.steps.length})
                  </h4>
                  {viewingSop.steps.map((st, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start space-x-2.5 text-xs text-gray-900">
                      <span className="w-5 h-5 rounded-full bg-amber-500 text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{st}</span>
                    </div>
                  ))}
                </div>

                {viewingSop.tools_required && viewingSop.tools_required.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-bold text-slate-700">Tools:</span>
                    {viewingSop.tools_required.map((t, idx) => (
                      <span key={idx} className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700">{t}</span>
                    ))}
                  </div>
                )}

                {viewingSop.troubleshooting && viewingSop.troubleshooting.length > 0 && (
                  <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-slate-700 space-y-1">
                    <div className="font-bold text-sky-900">Troubleshooting Guidance</div>
                    <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                      {viewingSop.troubleshooting.map((tr, idx) => <li key={idx}>{tr}</li>)}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* SENIOR OVERSIGHT: READ-ONLY OPERATOR TRAINING RESULTS MODAL      */}
      {/* ================================================================ */}
      {trainingModalOpen && currentRole === 'senior' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in"
          onClick={(e) => { if (e.target === e.currentTarget) setTrainingModalOpen(false); }}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl p-6 sm:p-7 max-w-xl w-full max-h-[85vh] overflow-y-auto shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                  Training Oversight (Read-Only)
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1.5 break-words">
                  {trainingHistoryGuide?.task || 'Procedure Training Results'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {trainingHistoryGuide?.machine_or_area} · Version {trainingHistoryGuide?.version || 1}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrainingModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer p-1.5"
              >
                ✕ Close
              </button>
            </div>

            {loadingTrainingHistory ? (
              <div className="py-8 text-center text-xs text-slate-500">Loading operator quiz attempts...</div>
            ) : trainingHistory.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                No operators have completed a quiz for this procedure yet.
              </div>
            ) : (
              <div className="space-y-2">
                {trainingHistory.map((attempt) => (
                  <div
                    key={attempt.id}
                    className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
                  >
                    <div className="flex items-center space-x-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          attempt.passed
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {attempt.passed ? 'PASS' : 'RETRY'}
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {attempt.score_pct}% ({attempt.correct_count}/{attempt.total_questions})
                      </span>
                      <span className="text-[11px] text-slate-500">v{attempt.procedure_version}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {new Date(attempt.completed_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
};

