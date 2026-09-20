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
  Inbox
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  StructuredGuide,
  ChatMessage,
  TrainingPackage,
  QuizSubmissionResult,
  PreProcedureSafetyBrief,
} from '../types';
import { 
  getGuides, 
  createGuide, 
  deleteGuide, 
  transcribeAudio, 
  extractStructuredGuide, 
  askMentor,
  getDraftGuides,
  troubleshootPhoto,
  getTraining,
  submitTrainingQuiz,
  getSafetyBrief,
  submitWorkerQuizResult,
  getAllChunks,
} from '../utils/api';
import {
  isSimulatedOffline,
  searchOfflineMentor,
  syncChunksToIndexedDB,
} from '../utils/offlineStore';
import { ReviewQueue } from '../components/ReviewQueue';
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
  // Senior Mode: 'record_guide' (Data Ingest & Schema) | 'review_queue' (Draft Verification & Approval)
  // Operator Mode: 'ask_mentor' (Ask AI Mentor) | 'request_info' (Request Information / Knowledge Need)
  const [activeTab, setActiveTab] = useState<'record_guide' | 'review_queue' | 'ask_mentor' | 'request_info'>(
    currentRole === 'senior' ? 'record_guide' : 'ask_mentor'
  );

  useEffect(() => {
    if (currentRole === 'senior') {
      if (activeTab === 'ask_mentor' || activeTab === 'request_info') {
        setActiveTab('record_guide');
      }
    } else {
      if (activeTab === 'record_guide' || activeTab === 'review_queue') {
        setActiveTab('ask_mentor');
      }
    }
  }, [currentRole]);

  const [pendingDraftCount, setPendingDraftCount] = useState(0);
  const [detectedLanguageChip, setDetectedLanguageChip] = useState<string | null>(null);
  const [draftSavedBanner, setDraftSavedBanner] = useState<string | null>(null);

  // --- OPERATOR KNOWLEDGE NEED / REQUEST INFO STATE ---
  const [requestTopic, setRequestTopic] = useState('');
  const [requestMachine, setRequestMachine] = useState('CNC Turning Center DX-200');
  const [requestPriority, setRequestPriority] = useState<'routine' | 'high' | 'urgent'>('routine');
  const [requestDetails, setRequestDetails] = useState('');
  const [requesterName, setRequesterName] = useState('Shop Floor Operator');
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [requestSuccessBanner, setRequestSuccessBanner] = useState<string | null>(null);
  const [recentRequests, setRecentRequests] = useState<StructuredGuide[]>([]);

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
  const [chatPhotoFile, setChatPhotoFile] = useState<File | null>(null);
  const [chatPhotoPreview, setChatPhotoPreview] = useState<string | null>(null);
  const [expandedInspections, setExpandedInspections] = useState<Record<string, boolean>>({});
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const chatFileInputRef = useRef<HTMLInputElement>(null);

  // --- TRAINING & SAFETY STATE ---
  const [trainingModalOpen, setTrainingModalOpen] = useState(false);
  const [trainingData, setTrainingData] = useState<TrainingPackage | null>(null);
  const [isLoadingTraining, setIsLoadingTraining] = useState(false);
  const [safetyBrief, setSafetyBrief] = useState<PreProcedureSafetyBrief | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizResult, setQuizResult] = useState<QuizSubmissionResult | null>(null);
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
      try {
        const draftRes = await getDraftGuides();
        setPendingDraftCount(draftRes.drafts?.length || 0);
        const opRequests = (draftRes.drafts || []).filter(
          (d: StructuredGuide) => d.tags?.includes('knowledge_request') || d.worker_role?.includes('Knowledge Need')
        );
        setRecentRequests(opRequests);
      } catch {
        // ignore draft fetch failure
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
      alert('Please enter the procedure topic or information needed.');
      return;
    }

    setIsSubmittingRequest(true);
    try {
      const draftPayload: StructuredGuide = {
        id: `req-${Date.now()}`,
        task: `[Operator Request]: ${requestTopic.trim()}`,
        machine_or_area: requestMachine.trim() || 'General Shop Floor Machinery',
        machine_tag: requestMachine.trim() || 'General Machinery',
        steps: [
          `[OPERATOR REQUEST DETAIL]: ${requestDetails.trim() || 'Standard operating procedure or safety steps requested by shift operator.'}`,
          'Pending Senior Plant Superintendent to record voice dictation or enter verified technical instructions.',
        ],
        warnings: requestPriority === 'urgent'
          ? ['[URGENT: Machine / Shift Stoppage Risk — Senior SOP needed immediately]']
          : requestPriority === 'high'
          ? ['[HIGH PRIORITY: Recurring defect or quality risk observed on shop floor]']
          : ['[ROUTINE: Standard procedure documentation requested by shop floor operator]'],
        tools_required: ['Senior SME Review & Verification Required'],
        common_mistakes: [],
        worker_name: requesterName.trim() || 'Shop Floor Operator',
        worker_role: 'Shop Floor Operator (Knowledge Need)',
        language: 'English',
        status: 'draft',
        recorded_at: new Date().toISOString(),
        tags: ['knowledge_request', requestPriority],
      };

      await createGuide(draftPayload);
      await loadStoredGuides();

      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.6 },
      });

      setRequestSuccessBanner(`Request "${requestTopic.trim()}" logged and added to Senior Draft Verification Queue!`);
      setRecentRequests((prev) => [draftPayload, ...prev]);

      // Reset form fields
      setRequestTopic('');
      setRequestDetails('');
      setRequestPriority('routine');

      setTimeout(() => {
        setRequestSuccessBanner(null);
      }, 7000);
    } catch (err: any) {
      alert(`Failed to log knowledge request: ${err.message}`);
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
    if (selectedGuide?.id) {
      getSafetyBrief(selectedGuide.id)
        .then((data) => {
          if (data?.brief) setSafetyBrief(data.brief);
        })
        .catch(() => setSafetyBrief(null));
    } else {
      setSafetyBrief(null);
    }
  }, [selectedGuide?.id]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  // --- TRAINING HANDLERS ---
  const handleOpenTraining = async (guideId: string) => {
    setIsLoadingTraining(true);
    setTrainingModalOpen(true);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizResult(null);
    setActiveTrainingTab('quiz');

    try {
      const data = await getTraining(guideId);
      if (data?.training) {
        setTrainingData(data.training);
      }
    } catch (e: any) {
      console.error('Failed to load training:', e);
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
    const answers = trainingData.questions.map((q) => ({
      question_id: q.id,
      selected_option_index: quizAnswers[q.id] ?? -1,
    }));

    try {
      const res = await submitTrainingQuiz({
        procedure_id: trainingData.procedure_id,
        answers,
      });
      setQuizResult(res);
      setQuizSubmitted(true);

      // Log quiz result to worker's skill passport
      try {
        await submitWorkerQuizResult('worker-ramesh-kumar', {
          machine: trainingData.machine_or_area,
          score: res.score,
          guide_id: trainingData.procedure_id,
        });
      } catch {
        // non-blocking
      }

      if (res.passed) {
        confetti({ particleCount: 60, spread: 70 });
      }
    } catch (err: any) {
      console.error('Failed to submit training quiz:', err);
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
      alert('Microphone access unavailable. You can use the 1-Click Demo Voice Notes buttons or paste/edit text below!');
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
    if (file) {
      setAudioBlob(file);
      setAudioUrl(URL.createObjectURL(file));
      if (!workerName) setWorkerName('Senior Factory Specialist');
      if (!machineTag) setMachineTag('Shop Floor Machinery');
    }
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

  // 1-Click Factory Demo Voice Notes (Multilingual & Diverse Indian Factory Scenarios)
  const loadDemoVoiceNote = (type: 'ramesh' | 'sunita' | 'arjun' | 'priya' | 'suresh_hi' | 'sunita_mr' | 'vikram_hinglish') => {
    setDetectedLanguageChip(null);
    if (type === 'ramesh') {
      setWorkerName('Ramesh Kumar');
      setWorkerRole('Senior CNC Machinist (22 yrs factory experience)');
      setMachineTag('CNC Turning Center (Lathe DX-200, Bay 3)');
      setLanguage('English');
      setManualTranscript("Listen carefully, especially the junior operators on Bay 3 DX-200. When you calibrate the lathe turret after a crash or tool jam, do NOT just tighten the bolts and restart. First kill the spindle and lock out hydraulic pressure. Wipe the curvic seating surface spotless. Put your magnetic dial indicator right on the spindle chuck and sweep across station one. If radial deflection is more than 15 microns, back off the four M10 taper bolts just a quarter turn — no more. Use only the brass drift hammer to nudge the alignment dowel until your needle settles within 5 microns TIR. And remember: torque diagonally in two steps, 35 Nm then 70 Nm. If you tighten in a circle, the turret twists under load and your parts will taper by 20 microns all shift.");
    } else if (type === 'sunita') {
      setWorkerName('Sunita Deshmukh');
      setWorkerRole('Master Molding Technician (16 yrs factory experience)');
      setMachineTag('150T Injection Molding Machine (Battenfeld Line 2)');
      setLanguage('English');
      setManualTranscript("On Line 2 Battenfeld, if your cycle time is creeping up by 4 seconds or parts are showing sink marks, your mold cooling channels are clogged with hard water scale. Don't touch the injection pressure. First hook up the chemical pump to the manifold. Run 10% citric acid solution for 20 minutes at 3.5 bar. Never use muriatic acid, it eats our copper inserts! Then reverse the flow for 5 minutes. Most operators forget to blow out the lines with shop air — you must blow dry air at 6 bar until zero moisture comes out. Then heat soak nozzle at 240°C and purge with 500 grams purging compound at 15 bar backpressure. Always wear your Kevlar face shield because hot purge pops like grease.");
    } else if (type === 'arjun') {
      setWorkerName('Arjun Patel');
      setWorkerRole('Plant Maintenance Lead (19 yrs factory experience)');
      setMachineTag('Hydraulic Stamping Press (100T H-Frame, Heavy Press Shop)');
      setLanguage('English');
      setManualTranscript("Listen up team, whenever the 100-ton press ram shudders or fails to hold tonnage at bottom dead center, nine times out of ten it is either trapped air or the relief valve setting has drifted loose. Safety first: drop the ram onto bolster blocks and open dump valve V-03. Check the dial is at zero bar. On the Rexroth block, crack the locknut with 19mm spanner, turn spindle counter-clockwise 3 turns to unload. Fire the pump, then watch your calibrated master gauge while turning clockwise until it hits exactly 180 bar. Hold the hex key dead still while locking the nut so it doesn't drift up to 200 bar. Finally, bleed the top cylinder nipple into a bottle until pure oil comes with zero air bubbles.");
    } else if (type === 'priya') {
      setWorkerName('Priya Sharma');
      setWorkerRole('Industrial Energy & Safety Engineer (14 yrs factory experience)');
      setMachineTag('Steam Generation Utility (Thermax 2.5 TPH Boiler, Boiler Room)');
      setLanguage('English');
      setManualTranscript("For all shift boiler operators: to keep boiler efficiency high and prevent tube scale buildup that ruins our coal and electricity bills, you must control TDS strictly. Sample every 4 hours. If TDS goes above 3,200 ppm, do bottom blowdown. But follow safety rule number one: drop burner to low flame first. Open the quick-acting valve wide open first, then gently open the throttling valve. Count 8 to 10 seconds only, watching the water sight glass drop by no more than 20 millimeters. Close the throttling valve first, then the quick valve — if you reverse this order, boiler steam pressure will chew through the valve seat in two weeks. Then check your oxygen scavenger dosing pump is at 45% stroke.");
    } else if (type === 'suresh_hi') {
      setWorkerName('सुरेश वर्मा (Suresh Verma)');
      setWorkerRole('वरिष्ठ सीएनसी खराद ऑपरेटर (Senior Lathe Operator)');
      setMachineTag('सीएनसी खराद केंद्र DX-200 (CNC Lathe Bay 3)');
      setLanguage('Hindi');
      setDetectedLanguageChip('Hindi / हिन्दी');
      setManualTranscript("सीएनसी खराद बुर्ज (Lathe Turret) के अलाइनमेंट के लिए सबसे पहले स्पिंडल बंद करें और हाइड्रोलिक प्रेशर को लॉक करें। डायलक इंडिकेटर को स्पिंडल चक पर माउंट करें और स्टेशन एक पर 5 माइक्रोन टीआईआर के अंदर सेट करें। चार M10 बोल्ट्स को केवल एक चौथाई ढीला करें और पीतल के हथौड़े (brass hammer) से हल्का टैप करें। बोल्ट्स को तिरछे क्रम (diagonal order) में पहले 35 Nm और फिर 70 Nm पर कसें ताकि लोड के दौरान बुर्ज मुड़े नहीं।");
    } else if (type === 'sunita_mr') {
      setWorkerName('सुनीता देशमुख (Sunita Deshmukh)');
      setWorkerRole('मास्टर मोल्डिंग तंत्रज्ञ (Master Molding Technician)');
      setMachineTag('150T इंजेक्शन मोल्डिंग मशीन (Battenfeld Line 2)');
      setLanguage('Marathi');
      setDetectedLanguageChip('Marathi / मराठी');
      setManualTranscript("बॅटनफेल्ड लाईन 2 मोल्ड कुलिंग चॅनल्स साफ करण्यासाठी रासायनिक पंप मॅनिफोल्डला जोडा. 10% सायट्रिक अॅसिड सोल्युशन 20 मिनिटे 3.5 बार दाबावर चालवा. कॉपर इन्सर्ट्स खराब होऊ नये म्हणून म्युरियाटिक अॅसिड कधीही वापरू नका. प्रवाह 5 मिनिटे उलटा करा आणि नंतर 6 बार ड्राय एअरने संपूर्ण ओलावा बाहेर काढा. नोजल 240 अंश सेल्सिअसवर गरम करा आणि 500 ग्रॅम कम्पाउंडसह पर्ज करा.");
    } else if (type === 'vikram_hinglish') {
      setWorkerName('Vikram Singh');
      setWorkerRole('Plant Maintenance Lead (Hinglish)');
      setMachineTag('Hydraulic Stamping Press (100T H-Frame)');
      setLanguage('Hinglish / Mixed');
      setDetectedLanguageChip('Hinglish / मिश्रित');
      setManualTranscript("Jab bhi 100-ton hydraulic press ka ram shudder kare ya pressure hold na kare, sabse pehle dump valve V-03 open karke dial zero bar par lao. Rexroth block par 19mm spanner se locknut kholo aur spindle counter-clockwise ghuma kar unload karo. Pump start karo aur master gauge dekhte hue clockwise ghuma kar exactly 180 bar set karo. Hex key dead still pakad kar locknut tight karo taaki setting drift na kare. Top cylinder nipple se tab tak oil bleed karo jab tak pure oil bina bubbles ke na nikal aaye.");
    }
  };

  // Is data ready to be processed into a new card?
  const hasIngestedData = !!audioBlob || manualTranscript.trim().length > 0;

  // Execute Pipeline to Generate Training Card
  const handleGenerateTrainingCard = async () => {
    if (!hasIngestedData) return;

    setIsProcessing(true);
    setDraftSavedBanner(null);
    setPipelineStep(1); // Transcribing

    try {
      let rawText = manualTranscript;
      let detectedLang = language;
      let englishTranscript = '';

      // Step 1: Transcribe audio if needed
      if (audioBlob && (!rawText || rawText.trim() === '')) {
        const transcribeRes = await transcribeAudio(audioBlob, language);
        rawText = transcribeRes.original_transcript || transcribeRes.transcript;
        englishTranscript = transcribeRes.english_transcript || '';
        detectedLang = transcribeRes.detected_language_name || transcribeRes.detected_language || language;
        setManualTranscript(rawText);
        setDetectedLanguageChip(detectedLang);
      }

      await new Promise((r) => setTimeout(r, 600));
      setPipelineStep(2); // Extracting Strict Schema

      // Step 2: Extract Strict Schema via Gemini
      const structured = await extractStructuredGuide(rawText, {
        worker_name: workerName || 'Senior Factory Technician',
        machine_or_area: machineTag || 'Shop Floor Machinery',
        language: detectedLang || language,
        english_transcript: englishTranscript,
      });

      if (workerRole) {
        structured.worker_role = workerRole;
      }
      // Set to draft for Senior Verification Workflow
      structured.status = 'draft';

      await new Promise((r) => setTimeout(r, 600));
      setPipelineStep(3); // Step Chunking & Vector Indexing

      // Step 3: Save and Index into In-Memory Vector Store (as draft)
      await createGuide(structured);

      await new Promise((r) => setTimeout(r, 500));
      setPipelineStep(4); // Complete

      // Celebrate generation
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.65 },
      });

      // Reload guides and select newly created card
      await loadStoredGuides();
      setSelectedGuide(structured);
      setDraftSavedBanner(`Procedure "${structured.task}" successfully captured as a Draft and submitted to the Senior Review Queue!`);
      setIsProcessing(false);
      setPipelineStep(0);
    } catch (err: any) {
      alert(`Card generation failed: ${err.message}`);
      setIsProcessing(false);
      setPipelineStep(0);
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

      if (fileToUpload) {
        const formData = new FormData();
        formData.append('photo', fileToUpload);
        if (q) formData.append('text', q);
        formData.append('language', currentLanguage);
        res = await troubleshootPhoto(formData);
      } else if (presetPhoto) {
        res = await troubleshootPhoto({
          image_base64: presetPhoto.name,
          mime_type: 'image/png',
          text: q,
          language: currentLanguage,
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
        res = await askMentor(q, history, undefined, currentLanguage);
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: res.answer,
        photoAnalysis: res.analysis,
        safetyConcerns: res.safety_concerns || res.analysis?.safety_concerns,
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
        content: `Error connecting to AI Mentor: ${err.message}`,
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8 animate-fade-in">
      
      {/* Module Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-b from-white via-white to-slate-50/70 border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)]">
        <div>
          <div className="flex items-center space-x-2 text-amber-700 font-mono text-xs uppercase tracking-wider font-bold">
            <Mic className="w-4 h-4 text-amber-600" />
            <span>Screen 2 · {currentRole === 'senior' ? 'Senior Supervisory Console' : 'Operator Guidance & Knowledge Desk'}</span>
            <span className="px-3 py-1 rounded-full badge-fully-built text-[10px] font-bold">
              {currentRole === 'senior' ? 'Senior Mode' : 'Operator Mode'}
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight mt-1">
            {currentRole === 'senior' ? 'Factory Knowledge Structuring' : 'Shop Floor AI Mentor & Knowledge Desk'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl">
            {currentRole === 'senior'
              ? 'Ingest senior worker voice notes into structured procedural guides with strict schemas, and review pending draft cues before verifying into the Factory Brain.'
              : 'Ask the grounded AI Mentor for real-time shop-floor answers with traceable source citations, or submit a knowledge request to alert senior supervisors of missing procedures.'}
          </p>
        </div>

        {/* View Switcher Tabs with Contemporary Rounded-Full Aesthetic */}
        {currentRole === 'senior' ? (
          <div className="flex items-center space-x-2 bg-slate-100/80 p-1.5 rounded-full border border-slate-200/80 shrink-0">
            <button
              onClick={() => setActiveTab('record_guide')}
              className={`px-4 sm:px-5 py-2 rounded-full text-xs font-bold transition-all duration-300 ease-in-out flex items-center space-x-2 cursor-pointer btn-scale ${
                activeTab === 'record_guide'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>1. Data Ingest & Schema</span>
            </button>

            <button
              onClick={() => setActiveTab('review_queue')}
              className={`px-4 sm:px-5 py-2 rounded-full text-xs font-bold transition-all duration-300 ease-in-out flex items-center space-x-2 cursor-pointer btn-scale ${
                activeTab === 'review_queue'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>2. Draft Verification & Approval</span>
              {pendingDraftCount > 0 && (
                <span className="ml-1 px-2 py-0.5 rounded-full bg-rose-500 text-white font-mono text-[10px] font-extrabold shadow-xs">
                  {pendingDraftCount}
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center space-x-2 bg-slate-100/80 p-1.5 rounded-full border border-slate-200/80 shrink-0">
            <button
              onClick={() => setActiveTab('ask_mentor')}
              className={`px-4 sm:px-5 py-2 rounded-full text-xs font-bold transition-all duration-300 ease-in-out flex items-center space-x-2 cursor-pointer btn-scale ${
                activeTab === 'ask_mentor'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <Bot className="w-4 h-4" />
              <span>1. Ask AI Mentor</span>
            </button>

            <button
              onClick={() => setActiveTab('request_info')}
              className={`px-4 sm:px-5 py-2 rounded-full text-xs font-bold transition-all duration-300 ease-in-out flex items-center space-x-2 cursor-pointer btn-scale ${
                activeTab === 'request_info'
                  ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>2. Request Information / Knowledge Need</span>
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

              {/* 1-Click Demo Voice Notes Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-700">
                    1-Click Factory Demo Voice Notes (Multilingual):
                  </label>
                  <span className="text-[10px] font-mono text-slate-400">EN • HI • MR • Hinglish</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => loadDemoVoiceNote('ramesh')}
                    className="p-2.5 text-left rounded-2xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 hover:border-amber-400 transition-all duration-300 group cursor-pointer btn-scale"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-900 group-hover:text-amber-700">Ramesh Kumar</span>
                      <span className="text-[9px] font-mono bg-slate-200/80 px-1.5 py-0.5 rounded text-slate-600 font-semibold">EN</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">Lathe Turret Alignment</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadDemoVoiceNote('sunita')}
                    className="p-2.5 text-left rounded-2xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 hover:border-amber-400 transition-all duration-300 group cursor-pointer btn-scale"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-900 group-hover:text-amber-700">Sunita Deshmukh</span>
                      <span className="text-[9px] font-mono bg-slate-200/80 px-1.5 py-0.5 rounded text-slate-600 font-semibold">EN</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">Mold Descaling & Purge</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadDemoVoiceNote('suresh_hi')}
                    className="p-2.5 text-left rounded-2xl bg-amber-50/40 hover:bg-amber-50 border border-amber-200/70 hover:border-amber-400 transition-all duration-300 group cursor-pointer btn-scale"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-950 group-hover:text-amber-800">सुरेश वर्मा</span>
                      <span className="text-[9px] font-mono bg-amber-200/80 text-amber-900 px-1.5 py-0.5 rounded font-bold">HI हिन्दी</span>
                    </div>
                    <div className="text-[11px] text-amber-800/80 truncate mt-0.5">सीएनसी खराद बुर्ज अलाइनमेंट</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadDemoVoiceNote('sunita_mr')}
                    className="p-2.5 text-left rounded-2xl bg-amber-50/40 hover:bg-amber-50 border border-amber-200/70 hover:border-amber-400 transition-all duration-300 group cursor-pointer btn-scale"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-950 group-hover:text-amber-800">सुनीता देशमुख</span>
                      <span className="text-[9px] font-mono bg-amber-200/80 text-amber-900 px-1.5 py-0.5 rounded font-bold">MR मराठी</span>
                    </div>
                    <div className="text-[11px] text-amber-800/80 truncate mt-0.5">मोल्ड कुलिंग चॅनल्स फ्लशिंग</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadDemoVoiceNote('vikram_hinglish')}
                    className="p-2.5 text-left rounded-2xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 hover:border-amber-400 transition-all duration-300 group cursor-pointer btn-scale"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-900 group-hover:text-amber-700">Vikram Singh</span>
                      <span className="text-[9px] font-mono bg-slate-200/80 px-1.5 py-0.5 rounded text-slate-600 font-semibold">Hinglish</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">Hydraulic Press Relief 180 bar</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadDemoVoiceNote('priya')}
                    className="p-2.5 text-left rounded-2xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 hover:border-amber-400 transition-all duration-300 group cursor-pointer btn-scale"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-900 group-hover:text-amber-700">Priya Sharma</span>
                      <span className="text-[9px] font-mono bg-slate-200/80 px-1.5 py-0.5 rounded text-slate-600 font-semibold">EN</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">Boiler TDS Blowdown</div>
                  </button>
                </div>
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
                  placeholder="Senior worker transcript appears here after audio ingestion, or select a 1-click demo note above..."
                  className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-2xl p-3 text-xs text-gray-900 placeholder-slate-400 focus:outline-none transition-all duration-300 leading-relaxed font-sans"
                />
              </div>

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
                    Ingest audio or select a 1-click factory demo note above to enable card generation.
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
                      <span>Strict Schema Extraction (Gemini 3.6 Flash)</span>
                      {pipelineStep > 2 && <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-fade-in ml-auto" />}
                    </div>

                    {/* Stage 3 */}
                    <div className={`flex items-center space-x-2.5 transition-all duration-300 ${pipelineStep >= 3 ? 'text-amber-900 font-bold' : 'text-slate-400'}`}>
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-all duration-300 ${pipelineStep > 3 ? 'bg-emerald-500 text-white animate-checkmark-pop shadow-xs' : pipelineStep === 3 ? 'bg-amber-500 text-white animate-pulse shadow-xs' : 'bg-slate-200 text-slate-500'}`}>
                        {pipelineStep > 3 ? '✓' : '3'}
                      </span>
                      <span>Granular Chunking & Vector Indexing</span>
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

                {/* Action Buttons: Training & Quiz + AI Mentor */}
                <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    onClick={() => handleOpenTraining(selectedGuide.id)}
                    className="py-3 px-4 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-md transition-all duration-300 ease-in-out flex items-center justify-center space-x-2 cursor-pointer btn-scale"
                  >
                    <GraduationCap className="w-4 h-4 text-amber-400" />
                    <span>Generate Training & Quiz</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('ask_mentor')}
                    className="py-3 px-4 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md shadow-amber-500/20 transition-all duration-300 ease-in-out flex items-center justify-center space-x-2 cursor-pointer btn-scale"
                  >
                    <span>Ask AI Mentor</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

              </div>
            ) : (
              /* Clean Empty State (Zero Ghost Data) */
              <div className="p-12 rounded-3xl bg-white border-2 border-dashed border-slate-200 text-center space-y-3 flex flex-col items-center justify-center min-h-[380px]">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
                  <FileAudio className="w-7 h-7" />
                </div>
                <h4 className="text-base font-bold text-gray-900">No Training Card Generated Yet</h4>
                <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                  Choose an authentic factory demo note or record live audio in the left panel, then click <strong>"+ Generate New Training Card"</strong>.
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
      {/* OPERATOR TAB 1: AI RAG MENTOR CHAT (SHOP FLOOR GROUNDED AI)      */}
      {/* ================================================================ */}
      {activeTab === 'ask_mentor' && currentRole === 'operator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Main AI Mentor Chat Interface (Cols 1-8) */}
          <div className="lg:col-span-8 flex flex-col h-[680px] rounded-3xl bg-gradient-to-b from-white via-white to-slate-50/60 border border-gray-100 overflow-hidden shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)]">
            
            {/* Chat Header */}
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-sm shadow-amber-500/25">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900 flex items-center space-x-2">
                    <span>AI Shop Floor Mentor</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Grounded strictly on {guides.length} active factory guides
                  </p>
                </div>
              </div>

              <span className="text-[11px] font-mono px-3 py-1 rounded-full bg-slate-100 border border-slate-200/80 text-slate-700 font-semibold">
                65% Safety Cutoff Active
              </span>
            </div>

            {/* Chat Messages Stream */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {chatMessages.length === 0 ? (
                /* Dynamic Clean Empty State for Chat */
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 p-8 space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                    <MessageSquare className="w-7 h-7" />
                  </div>
                  <h4 className="text-base font-bold text-gray-900">AI RAG Mentor Ready</h4>
                  {guides.length === 0 ? (
                    <>
                      <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                        No training guides indexed yet. Please ingest your first factory procedure in the 'Record & Structure' tab.
                      </p>
                      <button
                        onClick={() => setActiveTab('record_guide')}
                        className="mt-2 px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-md shadow-amber-500/20 transition-all duration-300 ease-in-out cursor-pointer btn-scale"
                      >
                        Ingest First Guide
                      </button>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                      Ask any question about your generated training cards, or click one of the quick test question pills below.
                    </p>
                  )}
                </div>
              ) : (
                chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} animate-fade-in`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl p-4 sm:p-5 shadow-xs transition-all duration-200 ${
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

                      {/* Assistant Metadata Badge (Provenance Citation & Confidence Score) */}
                      {msg.role === 'assistant' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200">
                          {msg.isRefusal ? (
                            <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-600">
                              <ShieldAlert className="w-4 h-4 text-slate-500" />
                              <span>Safety Guardrail Triggered — Low Confidence Refusal</span>
                            </div>
                          ) : (
                            <div className="flex flex-col space-y-1">
                              <div className="flex items-center space-x-2 text-xs font-bold text-amber-800">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Grounded Citation: {msg.citedWorker || 'Verified Senior Specialist'}</span>
                              </div>
                              {msg.verifiedBy && (
                                <div className="flex items-center space-x-1.5 text-[11px] text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 font-medium">
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>
                                    ✓ Verified by {msg.verifiedBy}
                                    {msg.verifiedAt ? ` on ${new Date(msg.verifiedAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                                    {msg.version ? ` • v${msg.version}` : ' • v1'}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex items-center space-x-2">
                            {msg.detectedLanguage && msg.detectedLanguage !== 'en' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                                {msg.detectedLanguage.toUpperCase()}
                              </span>
                            )}
                            {typeof msg.confidencePercent === 'number' && (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold uppercase ${
                                  msg.confidencePercent >= 65
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                                    : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {msg.confidencePercent}% Match
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Message Content */}
                      <div className="text-sm leading-relaxed whitespace-pre-line font-sans">
                        {msg.content}
                      </div>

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
                ))
              )}

              {/* Realistic Typing Indicator Animation */}
              {chatLoading && (
                <div className="flex items-center space-x-3 text-slate-700 text-xs p-3.5 px-4 rounded-2xl bg-white border border-gray-100 shadow-sm w-fit animate-fade-in">
                  <div className="w-7 h-7 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-semibold text-gray-900">AI RAG Mentor</span>
                    <div className="flex items-center space-x-1 pt-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-[typingDot_1.2s_infinite_ease-in-out]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-[typingDot_1.2s_infinite_ease-in-out_0.2s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-[typingDot_1.2s_infinite_ease-in-out_0.4s]" />
                      <span className="text-[11px] text-slate-500 ml-1 font-sans">Synthesizing grounded response...</span>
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
                <button
                  type="button"
                  onClick={() => chatFileInputRef.current?.click()}
                  className="p-3 rounded-full bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-700 border border-slate-200 transition-colors cursor-pointer shrink-0"
                  title="Upload Machinery Photo for Defect Troubleshooting"
                >
                  <Camera className="w-4 h-4" />
                </button>

                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask the AI RAG Mentor or describe a photo defect..."
                  className="flex-1 bg-slate-50 border border-slate-200/80 focus:border-amber-500 focus:bg-white rounded-full px-5 py-3 text-sm text-gray-900 placeholder-slate-400 focus:outline-none transition-all duration-300"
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

          {/* Right Panel: Active Knowledge Base (Cols 9-12) */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center space-x-2">
                <BookOpen className="w-4 h-4 text-amber-600" />
                <span>Active Knowledge Base</span>
              </h3>
              <span className="text-xs text-slate-500 font-mono">
                {guides.length} Indexed
              </span>
            </div>

            {guides.length === 0 ? (
              /* Clean Empty State (Zero Ghost Data) */
              <div className="p-8 rounded-3xl bg-white border-2 border-dashed border-slate-200 text-center space-y-3 flex flex-col items-center justify-center min-h-[300px]">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                  <Layers className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-gray-900">No Guides Indexed Yet</h4>
                <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
                  This panel will populate with cards once you ingest audio or text in the Record tab.
                </p>
                <button
                  onClick={() => setActiveTab('record_guide')}
                  className="mt-2 px-5 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-all duration-300 ease-in-out cursor-pointer shadow-xs btn-scale"
                >
                  Ingest First Guide
                </button>
              </div>
            ) : (
              /* List of Active Guides */
              <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                {guides.map((g) => (
                  <div
                    key={g.id}
                    onClick={() => setSelectedGuide(g)}
                    className={`p-4 rounded-2xl cursor-pointer transition-all duration-300 border hover:translate-x-1 ${
                      selectedGuide?.id === g.id
                        ? 'bg-amber-50/50 border-amber-500 shadow-sm ring-1 ring-amber-400/30'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono text-amber-800 uppercase font-bold">
                          {g.machine_or_area}
                        </span>
                        <h4 className="text-xs font-bold text-gray-900 mt-0.5 line-clamp-1">
                          {g.task}
                        </h4>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                        {g.steps.length} Steps
                      </span>
                    </div>

                    <div className="flex items-center space-x-1.5 mt-2.5 text-[11px] text-slate-600">
                      <User className="w-3.5 h-3.5 text-amber-600" />
                      <span className="font-medium">{g.worker_name}</span>
                    </div>
                  </div>
                ))}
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

          {/* Right Column (Cols 8-12): 1-Click Fast Templates & Shop Floor Queue */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* 1-Click Common Shop Floor Templates */}
            <div className="p-6 rounded-3xl bg-white border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)] space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>1-Click Sample Requests</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400">Instant Pre-fill</span>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => loadRequestTemplate(
                    'Lathe Turret Vibration & Coupler Alignment',
                    'CNC Turning Center DX-200',
                    'high',
                    'Observed 0.04mm runout on the turret face after rough turning cycle. Need exact torque sequence and indicator dial zeroing steps.'
                  )}
                  className="w-full text-left p-3.5 rounded-2xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 hover:border-amber-400 transition-all group cursor-pointer btn-scale"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-900 group-hover:text-amber-700">
                      Lathe Turret Vibration
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                      High Priority
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                    CNC Turning Center DX-200 · Coupler runout alignment SOP
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => loadRequestTemplate(
                    'Cooling Channel Descaling & Citric Flush SOP',
                    'Windsor SP-130 Molding',
                    'routine',
                    'Water flow rate dropped by 18% in core mold half. What acid dilution ratio and flush duration should we use safely without pitting the steel?'
                  )}
                  className="w-full text-left p-3.5 rounded-2xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 hover:border-amber-400 transition-all group cursor-pointer btn-scale"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-900 group-hover:text-amber-700">
                      Molding Descaling Chemical Ratio
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold">
                      Routine
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                    Windsor SP-130 Molding · Citric flush safety procedure
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => loadRequestTemplate(
                    '100T Hydraulic Forming Press Relief Valve Shudder',
                    '100T Hydraulic Forming Press',
                    'urgent',
                    'Ram shudders and makes knocking noise on return stroke when pressure exceeds 180 bar. Need emergency relief valve inspection SOP.'
                  )}
                  className="w-full text-left p-3.5 rounded-2xl bg-rose-50/40 hover:bg-rose-50 border border-rose-200/80 hover:border-rose-400 transition-all group cursor-pointer btn-scale"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-rose-950 group-hover:text-rose-700">
                      Hydraulic Relief Valve Shudder
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-200 text-rose-900 font-bold">
                      Urgent
                    </span>
                  </div>
                  <p className="text-[11px] text-rose-700/80 mt-1 line-clamp-1">
                    100T Hydraulic Forming Press · Stoppage risk on return stroke
                  </p>
                </button>
              </div>
            </div>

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
                  <p>No open operator requests yet.</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Submit the form to stage your first request for Senior Superintendent.</p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {recentRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-2xl bg-slate-50/70 border border-slate-200/80 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-gray-900 line-clamp-1">
                          {req.task.replace('[Operator Request]: ', '')}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-mono font-bold shrink-0">
                          Awaiting Senior Input
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{req.machine_or_area}</span>
                        <span>{new Date(req.recorded_at).toLocaleDateString()}</span>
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
      {/* TRAINING & QUIZ GENERATOR MODAL                                    */}
      {/* ================================================================ */}
      {trainingModalOpen && trainingData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-5 border border-gray-100 print:p-0 print:border-none print:shadow-none print:max-h-full">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 print:hidden">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-sm">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-amber-800 font-bold bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                    Grounded Training Package
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-gray-900 mt-0.5 line-clamp-1">
                    {trainingData.procedure_task}
                  </h3>
                </div>
              </div>

              <button
                onClick={() => setTrainingModalOpen(false)}
                className="text-slate-400 hover:text-gray-700 text-xs font-bold cursor-pointer p-2"
              >
                ✕ Close
              </button>
            </div>

            {/* Sub-tab Switcher */}
            <div className="flex items-center space-x-2 border-b border-gray-200 pb-2 print:hidden">
              <button
                onClick={() => setActiveTrainingTab('quiz')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                  activeTrainingTab === 'quiz'
                    ? 'bg-amber-100 text-amber-900 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>5 Grounded MCQs</span>
              </button>

              <button
                onClick={() => setActiveTrainingTab('checklist')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                  activeTrainingTab === 'checklist'
                    ? 'bg-amber-100 text-amber-900 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" />
                <span>Step Checklist</span>
              </button>

              <button
                onClick={() => setActiveTrainingTab('sop')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                  activeTrainingTab === 'sop'
                    ? 'bg-amber-100 text-amber-900 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileCheck className="w-3.5 h-3.5" />
                <span>Printable Bilingual SOP</span>
              </button>
            </div>

            {/* SUB-TAB 1: 5 GROUNDED MCQs */}
            {activeTrainingTab === 'quiz' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Questions are strictly grounded in verified procedure steps.</span>
                  <span className="font-mono text-amber-800 font-bold">Passing: 70%+</span>
                </div>

                {quizResult && (
                  <div className={`p-4 rounded-2xl border ${
                    quizResult.passed ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'
                  } space-y-1`}>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">
                        {quizResult.passed ? '🎉 Assessment Passed!' : 'Assessment Incomplete'}
                      </span>
                      <span className="text-xl font-black font-mono">
                        {quizResult.score}%
                      </span>
                    </div>
                    <p className="text-xs">
                      {quizResult.correctCount} of {quizResult.totalQuestions} questions answered correctly. 
                      {quizResult.passed && ' Result logged to Worker Skill Passport (+ points credited to Ramesh Kumar).'}
                    </p>
                  </div>
                )}

                <div className="space-y-5">
                  {trainingData.questions.map((q, qIdx) => {
                    const selectedOpt = quizAnswers[q.id];
                    const submissionInfo = quizResult?.results?.find((r) => r.question_id === q.id);

                    return (
                      <div
                        key={q.id}
                        className="p-4 rounded-2xl bg-slate-50/70 border border-gray-200 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-xs text-gray-900">
                            Q{qIdx + 1}. {q.question}
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold shrink-0">
                            Step {q.source_step_number}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {q.options.map((opt, optIdx) => {
                            let optStyle = 'bg-white border-gray-200 hover:border-amber-400 text-slate-700';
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
                                <span className="flex-1">{opt}</span>
                              </label>
                            );
                          })}
                        </div>

                        {quizSubmitted && (
                          <div className="p-3 rounded-xl bg-white border border-gray-100 text-[11px] text-slate-600 space-y-1 font-mono">
                            <div><strong>Explanation:</strong> {q.explanation}</div>
                            {q.grounded_source_quote && (
                              <div className="text-slate-500 italic">"{q.grounded_source_quote}"</div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 flex items-center justify-end space-x-3">
                  {quizSubmitted ? (
                    <button
                      onClick={() => {
                        setQuizSubmitted(false);
                        setQuizResult(null);
                        setQuizAnswers({});
                      }}
                      className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all cursor-pointer"
                    >
                      Retake Assessment
                    </button>
                  ) : (
                    <button
                      onClick={handleSubmitTrainingQuiz}
                      className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all shadow-sm shadow-amber-600/20 cursor-pointer flex items-center space-x-1.5"
                    >
                      <Check className="w-4 h-4" />
                      <span>Submit Assessment</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* SUB-TAB 2: STEP CHECKLIST */}
            {activeTrainingTab === 'checklist' && (
              <div className="space-y-4">
                <div className="text-xs text-slate-500">
                  Pre-operation verification checklist for machine operators.
                </div>
                <div className="space-y-2.5">
                  {trainingData.checklist.map((item) => (
                    <label
                      key={item.step_number}
                      className="p-3.5 rounded-2xl bg-white border border-gray-200 flex items-start space-x-3 text-xs text-gray-900 cursor-pointer hover:bg-slate-50 transition-all"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                      />
                      <div className="space-y-1 flex-1">
                        <div className="font-bold flex items-center justify-between">
                          <span>{item.title}</span>
                          <span className="font-mono text-[10px] text-slate-400">Step {item.step_number}</span>
                        </div>
                        <p className="text-slate-600">{item.description}</p>
                        {item.critical_warning && (
                          <div className="text-amber-800 font-semibold text-[11px] flex items-center space-x-1 pt-0.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>Warning: {item.critical_warning}</span>
                          </div>
                        )}
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* SUB-TAB 3: PRINTABLE BILINGUAL SOP */}
            {activeTrainingTab === 'sop' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between print:hidden">
                  <span className="text-xs text-slate-500">
                    Bilingual Standard Operating Procedure formatted for shop-floor display.
                  </span>
                  <button
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-400" />
                    <span>Print Bilingual Card</span>
                  </button>
                </div>

                <div className="p-6 rounded-2xl bg-slate-50 border border-gray-200 space-y-4 print:p-0 print:border-none">
                  <div className="border-b border-gray-200 pb-3">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-amber-800 font-bold">
                      SUVIDHA Standard Operating Procedure
                    </div>
                    <h2 className="text-lg font-black text-gray-900 mt-1">
                      {trainingData.bilingual_sop.english_title}
                    </h2>
                    <h3 className="text-sm font-semibold text-slate-700 mt-0.5">
                      {trainingData.bilingual_sop.vernacular_title}
                    </h3>
                    <div className="text-xs text-slate-500 font-mono mt-1">
                      Machine: {trainingData.machine_or_area} • Codified by: {trainingData.worker_name}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">
                      Step Sequence (Bilingual)
                    </h4>
                    <div className="space-y-2">
                      {trainingData.bilingual_sop.steps_bilingual.map((st) => (
                        <div
                          key={st.step_number}
                          className="p-3 rounded-xl bg-white border border-gray-200 flex items-start space-x-3 text-xs"
                        >
                          <span className="w-5 h-5 rounded-full bg-amber-500 text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {st.step_number}
                          </span>
                          <div className="flex-1 space-y-0.5">
                            <div className="font-semibold text-gray-900">{st.text_en}</div>
                            {st.text_vernacular !== st.text_en && (
                              <div className="text-slate-600 font-medium">{st.text_vernacular}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {trainingData.bilingual_sop.warnings.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                      <div className="font-bold flex items-center space-x-1 text-amber-900">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        <span>Safety Mandates:</span>
                      </div>
                      <ul className="pl-4 list-disc space-y-0.5 text-[11px]">
                        {trainingData.bilingual_sop.warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      )}

    </div>
  );
};

