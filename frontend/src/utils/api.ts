import {
  StructuredGuide,
  WorkerPassport,
  TrainingPackage,
  QuizSubmissionResult,
  NearMissReport,
  WeeklySafetySummary,
  PreProcedureSafetyBrief,
  EligibleInvoice,
  FactoringReceipt,
  ImpactMetrics,
} from '../types';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

export async function checkBackendHealth() {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error('Backend health check failed');
  return res.json();
}

export async function getGuides(): Promise<{ guides: StructuredGuide[]; total: number }> {
  const res = await fetch(`${API_BASE}/guides`);
  if (!res.ok) throw new Error('Failed to fetch guides');
  return res.json();
}

export async function getGuideById(id: string): Promise<{ guide: StructuredGuide; chunks: any[] }> {
  const res = await fetch(`${API_BASE}/guides/${id}`);
  if (!res.ok) throw new Error('Failed to fetch guide');
  return res.json();
}

export async function getAllChunks(): Promise<{ totalChunks: number; chunks: any[] }> {
  const res = await fetch(`${API_BASE}/guides/chunks/all`);
  if (!res.ok) throw new Error('Failed to fetch chunks');
  return res.json();
}

export async function getStats() {
  const res = await fetch(`${API_BASE}/guides/stats`);
  if (!res.ok) throw new Error('Failed to fetch stats');
  return res.json();
}

export async function createGuide(guide: Partial<StructuredGuide>): Promise<any> {
  const res = await fetch(`${API_BASE}/guides`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(guide),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to create guide');
  }
  return res.json();
}

export async function deleteGuide(id: string): Promise<any> {
  const res = await fetch(`${API_BASE}/guides/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete guide');
  return res.json();
}

export async function resetGuides(): Promise<any> {
  const res = await fetch(`${API_BASE}/guides/reset`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to reset guides');
  return res.json();
}

export async function resetJobs(): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs/reset`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to reset jobs');
  return res.json();
}

export async function seedGuides(): Promise<any> {
  const res = await fetch(`${API_BASE}/guides/seed`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to seed guides');
  return res.json();
}

export async function getDraftGuides(): Promise<{ drafts: StructuredGuide[]; total: number }> {
  const res = await fetch(`${API_BASE}/guides/drafts`);
  if (!res.ok) throw new Error('Failed to fetch draft guides');
  return res.json();
}

export async function reviewGuide(
  id: string,
  action: 'approve' | 'reject',
  reviewerName: string = 'Senior Plant Superintendent',
  reason?: string
): Promise<any> {
  const res = await fetch(`${API_BASE}/guides/${id}/review`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, reviewer_name: reviewerName, reason }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to review guide');
  }
  return res.json();
}

export async function updateGuide(
  id: string,
  updates: Partial<StructuredGuide>,
  editorName: string = 'Senior Plant Superintendent',
  changeSummary?: string
): Promise<any> {
  const res = await fetch(`${API_BASE}/guides/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ updates, editor_name: editorName, change_summary: changeSummary }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update guide');
  }
  return res.json();
}

export async function getGuideHistory(id: string): Promise<{ id: string; history: any[] }> {
  const res = await fetch(`${API_BASE}/guides/${id}/history`);
  if (!res.ok) throw new Error('Failed to fetch guide history');
  return res.json();
}

export async function transcribeAudio(audioBlob: Blob, language: string = 'English'): Promise<{
  transcript: string;
  original_transcript: string;
  detected_language: string;
  detected_language_name: string;
  english_transcript: string;
}> {
  const formData = new FormData();
  formData.append('audio', audioBlob, 'voice-recording.webm');
  formData.append('language', language);

  const res = await fetch(`${API_BASE}/ai/transcribe`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Transcription failed');
  }
  return res.json();
}

export async function extractStructuredGuide(
  transcript: string,
  metadata: { worker_name: string; machine_or_area: string; language: string; english_transcript?: string }
): Promise<StructuredGuide> {
  const res = await fetch(`${API_BASE}/ai/extract`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transcript,
      ...metadata,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Structured extraction failed');
  }
  const data = await res.json();
  return data.guide;
}

export async function askMentor(
  question: string,
  history: { role: 'user' | 'assistant'; content: string }[] = [],
  threshold?: number,
  language?: string
): Promise<any> {
  const res = await fetch(`${API_BASE}/ai/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      history,
      threshold,
      language,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to get answer from mentor');
  }
  return res.json();
}

export async function troubleshootPhoto(
  payload: FormData | { image_base64: string; mime_type: string; text?: string; language?: string }
): Promise<any> {
  let options: RequestInit;
  if (payload instanceof FormData) {
    options = {
      method: 'POST',
      body: payload,
    };
  } else {
    options = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    };
  }

  const res = await fetch(`${API_BASE}/ai/photo-troubleshoot`, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Photo troubleshooting failed');
  }
  return res.json();
}

export async function getKnowledgeGaps(): Promise<{
  success: boolean;
  metrics: any;
  clusters: any[];
}> {
  const res = await fetch(`${API_BASE}/gaps`);
  if (!res.ok) throw new Error('Failed to fetch knowledge gaps');
  return res.json();
}

export async function getGapRequests(): Promise<{
  success: boolean;
  count: number;
  requests: any[];
}> {
  const res = await fetch(`${API_BASE}/gaps/requests`);
  if (!res.ok) throw new Error('Failed to fetch gap requests');
  return res.json();
}

export async function requestGapRecording(clusterId: string, workerName?: string): Promise<any> {
  const res = await fetch(`${API_BASE}/gaps/${clusterId}/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ worker_name: workerName }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to request gap recording');
  }
  return res.json();
}

export async function resolveGap(clusterId: string, guideId?: string): Promise<any> {
  const res = await fetch(`${API_BASE}/gaps/${clusterId}/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ guide_id: guideId }),
  });
  if (!res.ok) throw new Error('Failed to resolve gap');
  return res.json();
}

export async function seedKnowledgeGaps(): Promise<any> {
  const res = await fetch(`${API_BASE}/gaps/seed`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to seed knowledge gap demo events');
  return res.json();
}

export async function sendSimulatorChat(payload: {
  message?: string;
  audio_base64?: string;
  photo_base64?: string;
  language?: string;
  session_id?: string;
}): Promise<any> {
  const res = await fetch(`${API_BASE}/simulator/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Simulator chat failed');
  }
  return res.json();
}

export async function resetSimulatorChat(sessionId: string = 'web-simulator-default'): Promise<any> {
  const res = await fetch(`${API_BASE}/simulator/reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId }),
  });
  if (!res.ok) throw new Error('Failed to reset simulator');
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 6 & Task 7: Job Costing, Energy Linkage & CBAM Exposure API Helpers
// ─────────────────────────────────────────────────────────────────────────────

export async function getJobsSummary(): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs/summary`);
  if (!res.ok) throw new Error('Failed to fetch jobs summary');
  const data = await res.json();
  return data.summary;
}

export async function getAllJobs(): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs`);
  if (!res.ok) throw new Error('Failed to fetch all jobs');
  return res.json();
}

export async function getMachineRates(): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs/rates`);
  if (!res.ok) throw new Error('Failed to fetch machine rates');
  return res.json();
}

export async function createJob(jobData: any): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(jobData),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to create job record');
  }
  return res.json();
}

export async function getCbamStatus(): Promise<any> {
  const res = await fetch(`${API_BASE}/factory/cbam`);
  if (!res.ok) throw new Error('Failed to fetch CBAM exposure status');
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 8: Scheme Finder API Helpers
// ─────────────────────────────────────────────────────────────────────────────

export async function getSchemes(): Promise<any> {
  const res = await fetch(`${API_BASE}/schemes`);
  if (!res.ok) throw new Error('Failed to fetch schemes');
  return res.json();
}

export async function matchSchemes(profileOverride?: any, energyData?: any): Promise<any> {
  const res = await fetch(`${API_BASE}/schemes/match`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profileOverride, energyData }),
  });
  if (!res.ok) throw new Error('Failed to match schemes');
  const data = await res.json();
  return data.result;
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 9: Capacity Marketplace Trust Layer API Helpers
// ─────────────────────────────────────────────────────────────────────────────

export async function estimateJobQuote(quoteParams: any): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(quoteParams),
  });
  if (!res.ok) throw new Error('Failed to estimate quote');
  return res.json();
}

export async function updateJobStatus(jobId: string, status: string, note?: string): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs/${jobId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, note }),
  });
  if (!res.ok) throw new Error('Failed to update job status');
  return res.json();
}

export async function payJobEscrow(jobId: string, upiVpa: string = 'demo.msme@oksbi'): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs/${jobId}/escrow/pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ upi_vpa: upiVpa }),
  });
  if (!res.ok) throw new Error('Failed to fund escrow');
  return res.json();
}

export async function releaseJobEscrow(jobId: string): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs/${jobId}/escrow/release`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to release escrow');
  return res.json();
}

export async function submitJobReview(jobId: string, review: any): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs/${jobId}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(review),
  });
  if (!res.ok) throw new Error('Failed to submit job review');
  return res.json();
}

export async function getMachineTrustStats(machineId: string): Promise<any> {
  const res = await fetch(`${API_BASE}/jobs/trust/${machineId}`);
  if (!res.ok) throw new Error('Failed to fetch machine trust stats');
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 10: Machine Sound Anomaly Detector API Helpers
// ─────────────────────────────────────────────────────────────────────────────

export async function diagnoseSoundAnomaly(payload: any): Promise<any> {
  const res = await fetch(`${API_BASE}/sound-anomaly/diagnose`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to diagnose sound anomaly');
  }
  return res.json();
}

export async function getSoundAnomalyHistory(): Promise<any> {
  const res = await fetch(`${API_BASE}/sound-anomaly/history`);
  if (!res.ok) throw new Error('Failed to fetch sound anomaly history');
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 1: Worker Skill Passport API Helpers
// ─────────────────────────────────────────────────────────────────────────────

export async function getPassports(): Promise<{ success: boolean; count: number; workers: WorkerPassport[] }> {
  const res = await fetch(`${API_BASE}/passport`);
  if (!res.ok) throw new Error('Failed to fetch worker skill passports');
  return res.json();
}

export async function getPassport(id: string): Promise<{ success: boolean; worker: WorkerPassport }> {
  const res = await fetch(`${API_BASE}/passport/${id}`);
  if (!res.ok) throw new Error(`Failed to fetch worker passport: ${id}`);
  return res.json();
}

export async function getSharedPassport(token: string): Promise<{ success: boolean; worker: WorkerPassport }> {
  const res = await fetch(`${API_BASE}/passport/share/${token}`);
  if (!res.ok) throw new Error('Failed to fetch shared worker passport');
  return res.json();
}

export async function submitWorkerQuizResult(
  workerId: string,
  payload: { machine: string; score: number; guide_id?: string; closed_gap?: boolean }
): Promise<{ success: boolean; worker: WorkerPassport; eventId: string }> {
  const res = await fetch(`${API_BASE}/passport/${workerId}/quiz-result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to submit worker quiz result');
  }
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 2: Grounded Training & Quiz Generator API Helpers
// ─────────────────────────────────────────────────────────────────────────────

export async function getTraining(guideId: string): Promise<{ success: boolean; training: TrainingPackage }> {
  const res = await fetch(`${API_BASE}/training/${guideId}`);
  if (!res.ok) throw new Error(`Failed to fetch training for procedure: ${guideId}`);
  return res.json();
}

export async function submitTrainingQuiz(payload: {
  procedure_id: string;
  worker_id?: string;
  answers: Array<{ question_id: string; selected_option_index: number }>;
}): Promise<QuizSubmissionResult> {
  const res = await fetch(`${API_BASE}/training/submit-quiz`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to submit training quiz');
  }
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 3: Safety & Near-Miss Intelligence API Helpers
// ─────────────────────────────────────────────────────────────────────────────

export async function getSafetyReports(
  severity?: string
): Promise<{ success: boolean; count: number; reports: NearMissReport[] }> {
  const url = severity && severity !== 'all' ? `${API_BASE}/safety/reports?severity=${encodeURIComponent(severity)}` : `${API_BASE}/safety/reports`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch safety reports');
  return res.json();
}

export async function submitSafetyReport(payload: {
  raw_text?: string;
  audio_base64?: string;
  reported_by?: string;
  shift?: string;
}): Promise<{ success: boolean; report: NearMissReport }> {
  const res = await fetch(`${API_BASE}/safety/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to submit safety near-miss report');
  }
  return res.json();
}

export async function getSafetySummary(): Promise<{ success: boolean; summary: WeeklySafetySummary }> {
  const res = await fetch(`${API_BASE}/safety/summary`);
  if (!res.ok) throw new Error('Failed to fetch weekly safety summary');
  return res.json();
}

export async function getSafetyBrief(
  guideId: string
): Promise<{ success: boolean; brief: PreProcedureSafetyBrief }> {
  const res = await fetch(`${API_BASE}/safety/brief/${guideId}`);
  if (!res.ok) throw new Error(`Failed to fetch safety brief for guide ${guideId}`);
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 5: Vision Preview: TReDS Invoice Discounting API Helpers
// ─────────────────────────────────────────────────────────────────────────────

export async function getTredsInvoices(): Promise<{
  success: boolean;
  count: number;
  platform_banner: string;
  annual_rate_benchmark: number;
  supported_exchanges: string[];
  invoices: EligibleInvoice[];
}> {
  const res = await fetch(`${API_BASE}/treds/invoices`);
  if (!res.ok) throw new Error('Failed to fetch TReDS invoices');
  return res.json();
}

export async function requestTredsDiscount(payload: {
  invoice_id: string;
  platform?: string;
  bank_account_masked?: string;
}): Promise<{
  success: boolean;
  message: string;
  disbursement_receipt: FactoringReceipt;
}> {
  const res = await fetch(`${API_BASE}/treds/discount`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to process TReDS discount');
  }
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Task: Measurable Outcomes & Impact Dashboard API Helper (/impact)
// ─────────────────────────────────────────────────────────────────────────────

export async function getImpactMetrics(threshold?: number): Promise<ImpactMetrics> {
  const url = threshold !== undefined 
    ? `${API_BASE}/impact?threshold=${threshold}` 
    : `${API_BASE}/impact`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch impact metrics');
  return res.json();
}



