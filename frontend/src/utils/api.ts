import {
  StructuredGuide,
  TrainingPackage,
  QuizSubmissionResult,
  TrainingAttemptRecord,
  AcousticBaseline,
  AcousticFeatures,
  SoundDiagnoseResponse,
  SoundInspectionRecord,
} from '../types';

const API_BASE = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:3001/api');

// In-memory auth tokens only — never persisted in localStorage/sessionStorage
let accessToken: string | null = null;
let csrfToken: string | null = null;
let refreshPromise: Promise<AuthSessionResponse | null> | null = null;
let onAuthLostCallback: (() => void) | null = null;

export class ApiError extends Error {
  status: number;
  details?: Record<string, string[] | undefined>;
  phaseRequired?: string;

  constructor(message: string, status: number, details?: Record<string, string[] | undefined>, phaseRequired?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.phaseRequired = phaseRequired;
  }
}

export type FactoryRole = 'SENIOR' | 'OPERATOR';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  createdAt: string;
}

export interface AuthFactory {
  id: string;
  name: string;
  industry: string;
  location: string;
  state: string | null;
  employeeCount: number | null;
  turnoverBand: string | null;
  exportsToEu: boolean;
  monthlyKwh: number | null;
  udyamNumber: string | null;
  udyamFormatValid: boolean;
  udyamVerificationStatus: 'format_only_not_gov_verified' | 'not_provided';
  createdAt: string;
  updatedAt: string;
}

export interface AuthMembership {
  id: string;
  role: FactoryRole;
  joinedAt?: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  csrfToken: string;
  user: AuthUser;
  factory: AuthFactory;
  membership: AuthMembership;
  message?: string;
}

export interface InvitationItem {
  id: string;
  email: string;
  role: FactoryRole;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface MembershipItem {
  id: string;
  role: FactoryRole;
  isActive: boolean;
  joinedAt: string;
  user: AuthUser;
}

export function setAuthTokens(nextAccessToken: string | null, nextCsrfToken?: string | null) {
  accessToken = nextAccessToken;
  if (nextCsrfToken !== undefined) {
    csrfToken = nextCsrfToken;
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)suvidha_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getEffectiveCsrfToken(): string | null {
  return csrfToken || readCsrfCookie();
}

export function setOnAuthLost(cb: (() => void) | null) {
  onAuthLostCallback = cb;
}

async function parseErrorResponse(res: Response, fallbackMsg: string): Promise<ApiError> {
  const body = await res.json().catch(() => ({}));
  return new ApiError(
    body?.error || fallbackMsg,
    res.status,
    body?.details,
    body?.phaseRequired
  );
}

/**
 * Single-flight refresh using HttpOnly refresh cookie + double-submit CSRF header
 */
export async function refreshSession(): Promise<AuthSessionResponse | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const token = getEffectiveCsrfToken();
    if (!token) {
      return null;
    }

    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'x-csrf-token': token,
      },
    });

    if (!res.ok) {
      setAuthTokens(null, null);
      return null;
    }

    const data = (await res.json()) as AuthSessionResponse;
    setAuthTokens(data.accessToken, data.csrfToken);
    return data;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function apiFetch(
  path: string,
  options: RequestInit = {},
  retryOnAuthFailure = true
): Promise<Response> {
  const headers = new Headers(options.headers || {});
  if (accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  const method = (options.method || 'GET').toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrf = getEffectiveCsrfToken();
    if (csrf && !headers.has('x-csrf-token')) {
      headers.set('x-csrf-token', csrf);
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOnAuthFailure && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh') && !path.startsWith('/auth/register-factory') && !path.startsWith('/auth/accept-invitation')) {
    const refreshed = await refreshSession();
    if (refreshed?.accessToken) {
      const retryHeaders = new Headers(options.headers || {});
      retryHeaders.set('Authorization', `Bearer ${refreshed.accessToken}`);
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && refreshed.csrfToken) {
        retryHeaders.set('x-csrf-token', refreshed.csrfToken);
      }
      return fetch(`${API_BASE}${path}`, {
        ...options,
        headers: retryHeaders,
        credentials: 'include',
      });
    }
    setAuthTokens(null, null);
    if (onAuthLostCallback) onAuthLostCallback();
  }

  return res;
}

// ─────────────────────────────────────────────────────────────────────────────
// Health Check (Public)
// ─────────────────────────────────────────────────────────────────────────────

export async function checkBackendHealth() {
  const res = await fetch(`${API_BASE}/health`, { credentials: 'include' });
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 2.1 / 2.2 Auth, Onboarding, Invitations & Membership APIs
// ─────────────────────────────────────────────────────────────────────────────

export interface RegisterFactoryPayload {
  factoryName: string;
  industry: string;
  location: string;
  state?: string;
  employeeCount?: number;
  turnoverBand?: string;
  exportsToEu?: boolean;
  monthlyKwh?: number;
  udyamNumber?: string;
  seniorFullName: string;
  seniorEmail: string;
  seniorPassword: string;
}

export async function registerFactory(payload: RegisterFactoryPayload): Promise<AuthSessionResponse> {
  const res = await fetch(`${API_BASE}/auth/register-factory`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Factory registration failed.');
  const data = (await res.json()) as AuthSessionResponse;
  setAuthTokens(data.accessToken, data.csrfToken);
  return data;
}

export async function loginUser(payload: { email: string; password: string }): Promise<AuthSessionResponse> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Invalid email or password.');
  const data = (await res.json()) as AuthSessionResponse;
  setAuthTokens(data.accessToken, data.csrfToken);
  return data;
}

export async function acceptInvitation(payload: {
  token: string;
  fullName: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const res = await fetch(`${API_BASE}/auth/accept-invitation`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Could not accept invitation.');
  const data = (await res.json()) as AuthSessionResponse;
  setAuthTokens(data.accessToken, data.csrfToken);
  return data;
}

export async function logoutUser(): Promise<void> {
  const token = getEffectiveCsrfToken();
  try {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: token ? { 'x-csrf-token': token } : {},
    });
  } finally {
    setAuthTokens(null, null);
  }
}

export async function getMe(): Promise<{ user: AuthUser; factory: AuthFactory; membership: AuthMembership }> {
  const res = await apiFetch('/auth/me');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch authenticated profile.');
  return res.json();
}

export async function createInvitation(payload: {
  email: string;
  expiresInHours?: number;
}): Promise<{ invitation: InvitationItem; invitationToken: string }> {
  const res = await apiFetch('/auth/invitations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: payload.email, role: 'OPERATOR', expiresInHours: payload.expiresInHours }),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to create invitation.');
  return res.json();
}

export async function listInvitations(): Promise<{ invitations: InvitationItem[] }> {
  const res = await apiFetch('/auth/invitations');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to load invitations.');
  return res.json();
}

export async function revokeInvitation(id: string): Promise<void> {
  const res = await apiFetch(`/auth/invitations/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to revoke invitation.');
}

export async function listMemberships(): Promise<{ memberships: MembershipItem[] }> {
  const res = await apiFetch('/auth/memberships');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to load factory members.');
  return res.json();
}

export async function updateMembership(
  id: string,
  payload: { role?: FactoryRole; isActive?: boolean }
): Promise<{ membership: MembershipItem }> {
  const res = await apiFetch(`/auth/memberships/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to update membership.');
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Factory Profile & CBAM (PostgreSQL-backed, authenticated)
// ─────────────────────────────────────────────────────────────────────────────

export async function getFactoryProfile(): Promise<{ profile: any }> {
  const res = await apiFetch('/factory/profile');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch factory profile.');
  return res.json();
}

export async function updateFactoryProfile(payload: {
  name?: string;
  industry?: string;
  location?: string;
  state?: string | null;
  employeeCount?: number | null;
  turnoverBand?: string | null;
  exportsToEu?: boolean;
  monthlyKwh?: number | null;
  udyamNumber?: string | null;
}): Promise<{ message: string; profile: any }> {
  const res = await apiFetch('/factory/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to update factory profile.');
  return res.json();
}

export async function getCbamStatus(): Promise<any> {
  const res = await apiFetch('/factory/cbam');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch CBAM exposure status.');
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Active Module Endpoints (Phase 2.3: PostgreSQL + pgvector, factory-scoped)
// ─────────────────────────────────────────────────────────────────────────────

export async function getGuides(status?: 'draft' | 'verified' | 'rejected'): Promise<{ guides: StructuredGuide[]; total: number }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  const res = await apiFetch(`/guides${qs}`);
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch guides');
  return res.json();
}

export async function getGuideById(id: string): Promise<{ guide: StructuredGuide; chunks: any[] }> {
  const res = await apiFetch(`/guides/${id}`);
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch guide');
  return res.json();
}

export async function getAllChunks(): Promise<{ totalChunks: number; chunks: any[] }> {
  const res = await apiFetch('/guides/chunks/all');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch chunks');
  return res.json();
}

export async function getStats() {
  const res = await apiFetch('/guides/stats');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch stats');
  return res.json();
}

export async function createGuide(guide: Partial<StructuredGuide>): Promise<any> {
  const res = await apiFetch('/guides', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(guide),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to create guide');
  return res.json();
}

export async function deleteGuide(id: string): Promise<any> {
  const res = await apiFetch(`/guides/${id}`, { method: 'DELETE' });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to delete guide');
  return res.json();
}

export async function getDraftGuides(): Promise<{ drafts: StructuredGuide[]; total: number }> {
  const res = await apiFetch('/guides/drafts');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch draft guides');
  return res.json();
}

export async function reviewGuide(
  id: string,
  action: 'approve' | 'reject',
  reviewerName?: string,
  reason?: string
): Promise<any> {
  const res = await apiFetch(`/guides/${id}/review`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, reviewer_name: reviewerName, reason }),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to review guide');
  return res.json();
}

export async function updateGuide(
  id: string,
  updates: Partial<StructuredGuide>,
  editorName?: string,
  changeSummary?: string
): Promise<any> {
  const res = await apiFetch(`/guides/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ updates, editor_name: editorName, change_summary: changeSummary }),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to update guide');
  return res.json();
}

export async function getGuideHistory(id: string): Promise<{ id: string; history: any[] }> {
  const res = await apiFetch(`/guides/${id}/history`);
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch guide history');
  return res.json();
}

export async function reembedGuide(id: string): Promise<{
  success: boolean;
  message: string;
  guide: StructuredGuide;
  embeddingStatus: 'pending' | 'indexed' | 'failed';
  embeddingError: string | null;
}> {
  const res = await apiFetch(`/guides/${encodeURIComponent(id)}/reembed`, { method: 'POST' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok && !body?.guide) {
    throw new ApiError(body?.error || body?.message || 'Failed to refresh embeddings', res.status);
  }
  return body;
}

export async function transcribeAudio(audioBlob: Blob, language: string = 'English'): Promise<{
  transcript: string;
  original_transcript: string;
  detected_language: string;
  detected_language_name: string;
  english_transcript: string;
  is_unclear?: boolean;
}> {
  const formData = new FormData();
  const filename = audioBlob instanceof File && audioBlob.name ? audioBlob.name : 'voice-recording.webm';
  formData.append('audio', audioBlob, filename);
  formData.append('language', language);

  const res = await apiFetch('/ai/transcribe', {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Transcription failed');
  return res.json();
}

export async function translateSourceText(transcript: string, language: string = 'English'): Promise<{
  transcript: string;
  original_transcript: string;
  detected_language: string;
  detected_language_name: string;
  english_transcript: string;
}> {
  const res = await apiFetch('/ai/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, language }),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Translation failed');
  return res.json();
}

export async function extractStructuredGuide(
  transcript: string,
  metadata: { worker_name: string; machine_or_area: string; language: string; english_transcript?: string }
): Promise<StructuredGuide> {
  const res = await apiFetch('/ai/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, ...metadata }),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Structured extraction failed');
  const data = await res.json();
  return data.guide;
}

export async function askMentor(
  question: string,
  history: { role: 'user' | 'assistant'; content: string }[] = [],
  threshold?: number,
  language?: string,
  topK?: number
): Promise<any> {
  const payload: Record<string, any> = { question, history };
  if (threshold !== undefined) payload.threshold = threshold;
  if (language) payload.language = language;
  if (topK !== undefined) payload.topK = topK;

  const res = await apiFetch('/ai/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to get answer from mentor');
  return res.json();
}

export async function troubleshootPhoto(
  payload: FormData | { image_base64: string; mime_type: string; text?: string; language?: string }
): Promise<any> {
  const options: RequestInit =
    payload instanceof FormData
      ? { method: 'POST', body: payload }
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        };

  const res = await apiFetch('/ai/photo-troubleshoot', options);
  if (!res.ok) throw await parseErrorResponse(res, 'Photo troubleshooting failed');
  return res.json();
}

export async function getJobsSummary(): Promise<any> {
  const res = await apiFetch('/jobs/summary');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch jobs summary');
  const data = await res.json();
  return data.summary;
}

export async function getAllJobs(): Promise<any> {
  const res = await apiFetch('/jobs');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch all jobs');
  return res.json();
}

export async function getMachineRates(): Promise<any> {
  const res = await apiFetch('/jobs/rates');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch machine rates');
  return res.json();
}

export async function createJob(jobData: any): Promise<any> {
  const res = await apiFetch('/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(jobData),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to create job record');
  return res.json();
}

export async function getSchemes(): Promise<any> {
  const res = await apiFetch('/schemes');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch schemes');
  return res.json();
}

export async function matchSchemes(profileOverride?: any, energyData?: any): Promise<any> {
  const res = await apiFetch('/schemes/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profileOverride, energyData }),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to match schemes');
  const data = await res.json();
  return data.result;
}

export async function estimateJobQuote(quoteParams: any): Promise<any> {
  const res = await apiFetch('/jobs/quote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(quoteParams),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to estimate quote');
  return res.json();
}

export async function updateJobStatus(jobId: string, status: string, note?: string): Promise<any> {
  const res = await apiFetch(`/jobs/${jobId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, note }),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to update job status');
  return res.json();
}

export async function payJobEscrow(jobId: string, upiVpa: string): Promise<any> {
  const res = await apiFetch(`/jobs/${jobId}/escrow/pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ upi_vpa: upiVpa }),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fund escrow');
  return res.json();
}

export async function releaseJobEscrow(jobId: string): Promise<any> {
  const res = await apiFetch(`/jobs/${jobId}/escrow/release`, { method: 'POST' });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to release escrow');
  return res.json();
}

export async function submitJobReview(jobId: string, review: any): Promise<any> {
  const res = await apiFetch(`/jobs/${jobId}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(review),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to submit job review');
  return res.json();
}

export async function getMachineTrustStats(machineId: string): Promise<any> {
  const res = await apiFetch(`/jobs/trust/${machineId}`);
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch machine trust stats');
  return res.json();
}

export async function getTraining(guideId: string): Promise<{ success: boolean; training: TrainingPackage }> {
  const res = await apiFetch(`/training/${encodeURIComponent(guideId)}`);
  if (!res.ok) throw await parseErrorResponse(res, `Failed to fetch training for procedure: ${guideId}`);
  return res.json();
}

export async function getTrainingHistory(guideId: string): Promise<{
  success: boolean;
  procedure_id: string;
  attempts: TrainingAttemptRecord[];
}> {
  const res = await apiFetch(`/training/${encodeURIComponent(guideId)}/history`);
  if (!res.ok) throw await parseErrorResponse(res, `Failed to fetch training history for procedure: ${guideId}`);
  return res.json();
}

export async function submitTrainingQuiz(payload: {
  guide_id: string;
  worker_id?: string;
  answers: Array<{ question_id: string; selected_option_index: number }>;
}): Promise<QuizSubmissionResult> {
  const res = await apiFetch('/training/submit-quiz', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to submit training quiz');
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 2.3: Machine Listings, Knowledge Requests, Sustainability & Events
// ─────────────────────────────────────────────────────────────────────────────

export async function getMachineListings(): Promise<{ success: boolean; total: number; listings: any[] }> {
  const res = await apiFetch('/jobs/listings');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch machine listings');
  return res.json();
}

export async function createMachineListing(payload: {
  machineType: string;
  model: string;
  location?: string;
  hourlyRateInr: number;
  powerRatingKw: number;
  operatorIncluded?: boolean;
  isPublished?: boolean;
}): Promise<{ success: boolean; listing: any }> {
  const res = await apiFetch('/jobs/listings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to create machine listing');
  return res.json();
}

export async function updateMachineListing(
  id: string,
  payload: {
    isPublished?: boolean;
    status?: 'available' | 'booked';
    hourlyRateInr?: number;
    powerRatingKw?: number;
    operatorIncluded?: boolean;
    location?: string;
    model?: string;
  }
): Promise<{ success: boolean; listing: any }> {
  const res = await apiFetch(`/jobs/listings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to update machine listing');
  return res.json();
}

export async function deleteMachineListing(id: string): Promise<{ success: boolean; message: string }> {
  const res = await apiFetch(`/jobs/listings/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to delete machine listing');
  return res.json();
}

export async function addMachineAvailability(
  listingId: string,
  payload: { slotStart: string; slotEnd: string }
): Promise<{ success: boolean; slot: { id: string; slotStart: string; slotEnd: string; isBooked: boolean } }> {
  const res = await apiFetch(`/jobs/listings/${encodeURIComponent(listingId)}/availability`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to add availability slot');
  return res.json();
}

export async function deleteMachineAvailability(
  listingId: string,
  slotId: string
): Promise<{ success: boolean; message: string }> {
  const res = await apiFetch(`/jobs/listings/${encodeURIComponent(listingId)}/availability/${encodeURIComponent(slotId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to delete availability slot');
  return res.json();
}

export async function getKnowledgeRequests(): Promise<{ total: number; requests: any[] }> {
  const res = await apiFetch('/guides/requests');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch knowledge requests');
  return res.json();
}

export async function createKnowledgeRequest(payload: {
  topic: string;
  machine_or_area?: string;
  priority?: string;
  details: string;
  requester_name?: string;
}): Promise<{ request: any }> {
  const res = await apiFetch('/guides/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to submit knowledge request');
  return res.json();
}

export async function updateKnowledgeRequest(
  id: string,
  payload: {
    status: 'open' | 'fulfilled' | 'closed';
    resolved_procedure_id?: string;
    note?: string;
  }
): Promise<{ request: any }> {
  const res = await apiFetch(`/guides/requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to update knowledge request');
  return res.json();
}

export async function getSustainabilityBills(): Promise<{ success: boolean; total: number; bills: any[] }> {
  const res = await apiFetch('/sustainability/bills');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch electricity bills');
  return res.json();
}

export async function parseElectricityBill(formData: FormData): Promise<{
  success: boolean;
  persisted: boolean;
  requiresSeniorReview: boolean;
  extracted: {
    isElectricityBill: boolean;
    billPeriod: string | null;
    discomName: string | null;
    consumerNumber: string | null;
    connectedLoadKw: number | null;
    billedDemandKva: number | null;
    totalKwh: number | null;
    powerFactor: number | null;
    pfPenaltyInr: number | null;
    tariffPerKwh: number | null;
    totalAmountInr: number | null;
    missingFields: string[];
    legibilityNote: string;
  };
  duplicateWarning: string | null;
}> {
  const res = await apiFetch('/sustainability/bills/parse', {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to parse electricity bill');
  return res.json();
}

export async function createSustainabilityBill(payload: {
  billPeriod: string;
  discomName?: string;
  consumerNumber?: string;
  connectedLoadKw?: number;
  billedDemandKva?: number;
  totalKwh: number;
  powerFactor?: number;
  pfPenaltyInr?: number;
  totalAmountInr: number;
  confirmNow?: boolean;
  source?: 'ocr_reviewed' | 'manual_entry';
}): Promise<{ success: boolean; bill: any; metric?: any }> {
  const res = await apiFetch('/sustainability/bills', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to save electricity bill');
  return res.json();
}

export async function confirmSustainabilityBill(id: string): Promise<{ success: boolean; bill: any; metric: any }> {
  const res = await apiFetch(`/sustainability/bills/${encodeURIComponent(id)}/confirm`, { method: 'POST' });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to confirm electricity bill');
  return res.json();
}

export async function deleteSustainabilityBill(id: string): Promise<{ success: boolean }> {
  const res = await apiFetch(`/sustainability/bills/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to delete electricity bill');
  return res.json();
}

export async function getSustainabilityMetrics(): Promise<{
  success: boolean;
  latestMetric: any | null;
  latestBill?: any | null;
  metrics: any[];
  latestAssessment: any | null;
  recommendations?: Array<{
    id: string;
    category: 'power_factor' | 'demand' | 'tariff' | 'data_completeness';
    title: string;
    basis: string;
    action: string;
  }>;
  jobTelemetry: {
    totalJobs: number;
    totalBookedHours: number;
    totalEnergyKwh: number;
    totalCo2Kg: number;
    totalCostSavedInr?: number;
  };
  gridEmissionFactor: number;
}> {
  const res = await apiFetch('/sustainability/metrics');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch utility metrics');
  return res.json();
}

export async function getSustainabilityAssessments(): Promise<{ success: boolean; total: number; assessments: any[] }> {
  const res = await apiFetch('/sustainability/assessments');
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch sustainability assessments');
  return res.json();
}

export async function createSustainabilityAssessment(payload?: {
  periodLabel?: string;
  notes?: string;
}): Promise<{ success: boolean; assessment: any }> {
  const res = await apiFetch('/sustainability/assessments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to save sustainability assessment');
  return res.json();
}

export async function getFactoryEvents(limit = 50): Promise<{ total: number; events: any[] }> {
  const res = await apiFetch(`/events?limit=${encodeURIComponent(String(limit))}`);
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch factory events');
  return res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 3.3: Factory-Scoped Sound Anomaly Detection APIs
// ─────────────────────────────────────────────────────────────────────────────

export async function getSoundBaselines(machineId?: string): Promise<{
  success: boolean;
  total: number;
  baselines: AcousticBaseline[];
}> {
  const qs = machineId?.trim() ? `?machine_id=${encodeURIComponent(machineId.trim())}` : '';
  const res = await apiFetch(`/sound-anomaly/baselines${qs}`);
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch acoustic baselines');
  return res.json();
}

export async function createSoundBaseline(payload: {
  machine_id: string;
  machine_type: string;
  features: AcousticFeatures;
  notes?: string;
}): Promise<{ success: boolean; baseline: AcousticBaseline }> {
  const res = await apiFetch('/sound-anomaly/baselines', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to save acoustic baseline');
  return res.json();
}

export async function diagnoseSoundAnomaly(payload: {
  machine_id: string;
  machine_type: string;
  baseline_id: string;
  current_features: AcousticFeatures;
  user_notes?: string;
}): Promise<SoundDiagnoseResponse> {
  const res = await apiFetch('/sound-anomaly/diagnose', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to run acoustic anomaly comparison');
  return res.json();
}

export async function getSoundHistory(machineId?: string): Promise<{
  success: boolean;
  total: number;
  history: SoundInspectionRecord[];
}> {
  const qs = machineId?.trim() ? `?machine_id=${encodeURIComponent(machineId.trim())}` : '';
  const res = await apiFetch(`/sound-anomaly/history${qs}`);
  if (!res.ok) throw await parseErrorResponse(res, 'Failed to fetch sound inspection history');
  return res.json();
}
