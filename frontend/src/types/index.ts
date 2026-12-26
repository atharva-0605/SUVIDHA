export type ChunkStatus = 'draft' | 'verified' | 'rejected';

export interface MultilingualStep {
  step_number: number;
  text_original: string;
  text_en: string;
}

export interface ProcedureVersion {
  version: number;
  task?: string;
  machine_or_area?: string;
  purpose?: string | null;
  prerequisites?: string[];
  ppe_required?: string[];
  steps: string[];
  steps_multilingual?: MultilingualStep[];
  warnings: string[];
  tools_required: string[];
  common_mistakes?: string[];
  troubleshooting?: string[];
  missing_info_flags?: string[];
  modified_by: string;
  modified_at: string;
  change_summary?: string;
}

export interface StructuredGuide {
  id: string;
  task: string;
  machine_or_area: string;
  purpose?: string | null;
  prerequisites?: string[];
  ppe_required?: string[];
  steps: string[];
  steps_multilingual?: MultilingualStep[];
  warnings: string[];
  tools_required: string[];
  common_mistakes: string[];
  troubleshooting?: string[];
  missing_info_flags?: string[];
  embedding_status?: 'pending' | 'indexed' | 'failed';
  embedding_error?: string | null;
  embedding_updated_at?: string | null;
  worker_name: string;
  worker_role?: string;
  recorded_at: string;
  language: string;
  original_transcript?: string;
  english_transcript?: string;
  detected_language?: string;
  status?: ChunkStatus;
  version?: number;
  author_id?: string;
  verified_by?: string | null;
  verified_at?: string | null;
  machine_tag?: string;
  tags?: string[];
  history?: ProcedureVersion[];
  rejection_reason?: string | null;
  efficiency_note?: string;
  efficiency_savings_pct?: number;
}

export interface GuideChunk {
  id: string;
  guideId: string;
  workerName: string;
  workerRole?: string;
  task: string;
  machineOrArea: string;
  stepNumber: number;
  totalSteps: number;
  stepText: string;
  text_original?: string;
  text_en?: string;
  status?: ChunkStatus;
  version?: number;
  verified_by?: string | null;
  verified_at?: string | null;
  warnings: string[];
  toolsRequired: string[];
  commonMistakes: string[];
  recordedAt: string;
  language: string;
  vectorDimensions?: number;
}

export interface PhotoAnalysisResult {
  observed_features: string[];
  likely_issue_candidates: { issue: string; confidence: number }[];
  machine_type_guess: string;
  safety_concerns: string[];
  is_non_industrial: boolean;
  uncertainty_note?: string;
}

export interface PhotoTroubleshootResponse {
  analysis: PhotoAnalysisResult;
  answer: string;
  citedWorker: string | null;
  citedTask: string | null;
  citedMachine: string | null;
  citedStepNumber: number | null;
  confidencePercent: number;
  isRefusal: boolean;
  refusalReason?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  version?: number | null;
  detectedLanguage: string;
  compositeQuery: string;
  retrievedChunksCount: number;
}

export interface MentorCitation {
  procedure_id: string;
  task: string;
  machine_or_area: string;
  version: number;
  step_number: number;
  worker_name: string;
  verified_by?: string | null;
  verified_at?: string | null;
  excerpt?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  summary?: string;
  orderedSteps?: Array<{ step_number: number; text: string; procedure_id: string }>;
  safetyWarnings?: string[];
  missingDetails?: string[];
  citations?: MentorCitation[];
  responseMode?: 'gemini' | 'local_extractive_fallback' | 'guardrail_refusal';
  retrievalMode?: 'hybrid_pgvector_fts' | 'pgvector' | 'pg_fts_only' | 'local_tfidf_fallback' | 'none';
  relevanceLevel?: 'strong' | 'moderate' | 'weak' | 'none';
  emptyKnowledgeBase?: boolean;
  embeddingAvailable?: boolean;
  fallbackReason?: string | null;
  originalQuestion?: string;
  photoUrl?: string;
  photoAnalysis?: PhotoAnalysisResult;
  uncertaintyNote?: string | null;
  safetyConcerns?: string[];
  citedProcedureId?: string | null;
  citedWorker?: string | null;
  citedTask?: string | null;
  citedMachine?: string | null;
  citedStepNumber?: number | null;
  confidencePercent?: number;
  isRefusal?: boolean;
  refusalReason?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  version?: number | null;
  detectedLanguage?: string;
  retrievedChunks?: {
    chunk: GuideChunk;
    score: number;
    confidencePercent: number;
    isGrounded: boolean;
  }[];
  timestamp: string;
}

export interface GapCluster {
  id: string;
  topic: string;
  cluster_title: string;
  sample_queries: string[];
  times_asked: number;
  first_asked_at: string;
  last_asked_at: string;
  avg_confidence_score: number;
  status: 'open' | 'requested' | 'resolved';
  suggested_owner_role: string;
  target_machine?: string;
  requested_to_worker?: string;
  requested_at?: string;
  resolved_by_guide_id?: string;
  resolved_at?: string;
}

export interface KnowledgeGapMetrics {
  total_queries_7d: number;
  covered_queries_7d: number;
  coverage_percentage: number;
  refused_queries_7d: number;
  low_confidence_queries_7d: number;
  open_clusters_count: number;
  requested_clusters_count: number;
  resolved_clusters_count: number;
}

export interface SimulatorMessage {
  id: string;
  sender: 'user' | 'bot';
  text?: string;
  photoUrl?: string;
  audioUrl?: string;
  timestamp: string;
  analysis?: PhotoAnalysisResult;
  citation?: string;
  isRefusal?: boolean;
  confidencePercent?: number;
}

export type JobStatus = 'Requested' | 'Accepted' | 'In Progress' | 'Completed' | 'Payment Released' | 'Cancelled';

export interface MachineAvailabilitySlot {
  id: string;
  slotStart: string;
  slotEnd: string;
  isBooked: boolean;
}

export interface MachineListing {
  id: string;
  isOwnListing?: boolean;
  isPublished?: boolean;
  machineType: string;
  model: string;
  factoryName: string;
  location: string;
  distanceKm: number | null;
  availableSlot: string;
  hourlyRateInr: number;
  operatorIncluded: boolean;
  powerRatingKw: number;
  status: 'available' | 'booked';
  matchScorePercent: number | null;
  udyamNumber?: string;
  udyamFormatValid?: boolean;
  avgRating?: number | null;
  totalReviews?: number;
  completedJobs?: number;
  onTimePct?: number | null;
  availabilities?: MachineAvailabilitySlot[];
}

export interface SustainabilityMetrics {
  overallScore: number;
  energyEfficiency: number;
  machineUtilization: number;
  wasteAndEmissions: number;
  estimatedMonthlySavingsInr: number;
  co2AvoidedTons: number;
  extractedBill: {
    billPeriod: string;
    consumerId: string;
    connectedLoadKw: number;
    billedDemandKva: number;
    totalKwh: number;
    powerFactor: number;
    pfPenaltyInr: number;
    totalAmountInr: number;
  };
  recommendations: {
    id: string;
    category: 'tariff' | 'power_factor' | 'knowledge_transfer';
    title: string;
    impact: string;
    action: string;
    sourceModule: string;
  }[];
}

export interface JobRecord {
  id: string;
  machine_id: string;
  machine_type: string;
  booked_hours: number;
  kwh_per_hour: number;
  tariff_per_kwh: number;
  energy_kwh: number;
  energy_cost: number;
  machine_hour_rate: number;
  machine_cost: number;
  total_cost: number;
  co2_kg: number;
  procedure_id?: string;
  procedure_task?: string;
  efficiency_savings_pct?: number;
  kwh_saved?: number;
  cost_saved_inr?: number;
  week_label?: string;
  created_at: string;
  source: 'booking' | 'manual';
  role_in_job?: 'requester' | 'host' | 'self';
  machine_listing_id?: string | null;
  status?: JobStatus;
  status_history?: Array<{
    status: JobStatus;
    timestamp: string;
    note?: string;
  }>;
  escrow?: {
    status: 'unfunded' | 'held' | 'released';
    amount_inr: number;
    funded_at?: string;
    released_at?: string;
    upi_vpa?: string;
  };
  review?: {
    quality: number;
    timeliness: number;
    communication: number;
    rating: number;
    comment?: string;
    reviewer_name?: string;
    submitted_at: string;
  };
}

export interface QuoteEstimate {
  machine_type: string;
  listing_id?: string | null;
  listing_model?: string | null;
  rate_source?: 'listing' | 'benchmark';
  booked_hours: number;
  hourly_rate_inr?: number;
  tariff_per_kwh?: number;
  raw_material?: string;
  quantity?: number;
  urgency: 'standard' | 'rush' | 'emergency';
  urgency_multiplier: number;
  base_machine_cost: number;
  estimated_kwh: number;
  energy_cost: number;
  subtotal: number;
  urgency_surcharge: number;
  total_estimated_cost: number;
  per_unit_estimated_cost?: number;
  price_range: {
    low: number;
    high: number;
    currency: string;
  };
  disclaimer: string;
  estimated_at: string;
}

export interface MachineTrustStats {
  machine_id: string;
  total_jobs: number;
  completed_jobs: number;
  on_time_pct: number;
  average_rating: number;
  review_count: number;
  quality_avg: number;
  timeliness_avg: number;
  communication_avg: number;
  reviews: Array<{
    id: string;
    reviewer_name: string;
    rating: number;
    quality: number;
    timeliness: number;
    communication: number;
    comment: string;
    date: string;
  }>;
  trust_tier: 'Verified MSME' | 'Top Rated Vendor' | 'Emerging Partner';
}

export interface SoundAnomalyResult {
  machine_id: string;
  machine_name: string;
  health_score: number;
  status: 'Normal' | 'Watch' | 'Anomaly';
  acoustic_distance: number;
  metrics_summary: {
    rms_energy: number;
    spectral_centroid: number;
    zcr: number;
    peak_freq_hz: number;
    centroid_shift_pct: number;
    energy_change_pct: number;
  };
  possible_causes: string[];
  causes_disclaimer: string;
  recommendations: string[];
  recommended_actions: string[];
  sops_cited: Array<{
    procedure_id: string;
    task: string;
    worker_name: string;
    machine_or_area: string;
    confidence: number;
    relevance_note: string;
  }>;
  diagnosed_at: string;
}

export interface AcousticFeatures {
  rms_energy: number;
  spectral_centroid: number;
  dominant_frequency_peaks: number[];
  zero_crossing_rate: number;
  band_energies: number[];
}

export interface AcousticBaseline {
  id: string;
  machine_id: string;
  machine_type: string;
  features: AcousticFeatures;
  created_at: string;
  notes: string | null;
}

export interface SoundRelatedProcedure {
  procedure_id: string;
  guide_id: string;
  version: number;
  task: string;
  machine_or_area: string;
  worker_name: string;
  step_number: number;
  step_text: string;
  relevance_level: 'strong' | 'moderate' | 'weak';
  confidence_percent: number;
}

export interface SoundInspectionRecord {
  id: string;
  machine_id: string;
  machine_type: string;
  timestamp: string;
  features: AcousticFeatures;
  baseline_features: AcousticFeatures;
  health_score: number;
  status: 'Normal' | 'Watch' | 'Anomaly';
  deviation_pct: number;
  ai_analysis_status?: 'gemini' | 'unavailable' | 'not_required';
  possible_causes: string[];
  suggested_checks: string[];
  disclaimer: string;
  related_procedures: SoundRelatedProcedure[];
}

export interface SoundDiagnoseResponse {
  success: boolean;
  fault_confirmation: 'unconfirmed_acoustic_indicator';
  baseline_source: 'request' | 'persisted';
  baseline_id: string | null;
  ai_analysis_status: 'gemini' | 'unavailable' | 'not_required';
  ai_error: string | null;
  retrieval_mode: string;
  inspection: SoundInspectionRecord;
}

export interface JobsSummary {
  totals: {
    totalJobs: number;
    totalBookedHours: number;
    totalEnergyKwh: number;
    totalEnergyCostInr: number;
    totalMachineCostInr: number;
    totalCostInr: number;
    totalCo2Kg: number;
    totalKwhSaved: number;
    totalCostSavedInr: number;
  };
  averages: {
    avgKwhPerJob: number;
    avgCostPerJob: number;
    avgCo2PerJob: number;
    avgKwhPerHour: number;
  };
  weeklyTrend: Array<{
    week: string;
    jobsCount: number;
    bookedHours: number;
    energyKwh: number;
    energyCostInr: number;
    co2Kg: number;
    costSavedInr: number;
  }>;
  recentJobs: JobRecord[];
}

export interface MachineRateInfo {
  kwh_per_hour: number;
  machine_hour_rate: number;
}

export interface CBAMStatus {
  configured?: boolean;
  isExposed: boolean | null;
  status: 'possible' | 'outside_indicative_scope' | 'exempt' | 'unconfigured';
  badge: string;
  sector: string | null;
  exports_to_eu: boolean | null;
  disclaimer: string;
  buyerRequirementsSummary: string;
  dataBuyersWillRequest: string[];
  checklist: Array<{
    id: string;
    title: string;
    description: string;
    capabilityImplemented?: boolean;
    recordAvailable?: boolean;
    captured: boolean;
  }>;
  coveredSectors: string[];
}

export interface WhatIfScenario {
  peakDemandReductionPct: number;
  powerFactorTarget: number;
  nightShiftTransferPct: number;
}

export interface SchemeEligibilityRules {
  sectors: string[];
  min_employees?: number;
  max_employees?: number;
  turnover_bands?: string[];
  requires_udyam: boolean;
  energy_triggers?: {
    max_power_factor?: number;
    min_kwh?: number;
    requires_peak_demand?: boolean;
  };
}

export interface Scheme {
  id: string;
  name: string;
  agency: string;
  category: 'energy_efficiency' | 'certification' | 'technology_upgrade' | 'credit';
  eligibility_rules: SchemeEligibilityRules;
  summary: string;
  what_it_gives: string;
  documents_needed: string[];
  official_url: string;
  last_verified_date: string;
  verification_note: string;
}

export interface MatchedScheme extends Scheme {
  isEligible: boolean;
  matchScore: number;
  whyItFits: string;
  missingRequirements: string[];
  energyTriggerMatched?: boolean;
}

export interface SchemeMatchResult {
  factoryName: string;
  profileConfigured?: boolean;
  totalSchemesEvaluated: number;
  eligibleSchemesCount: number;
  matchedSchemes: MatchedScheme[];
  lockedSchemes: MatchedScheme[];
  missingEligibilityHints: string[];
  verifiedDisclaimer: string;
  aiMode?: 'gemini' | 'rule-based';
  aiFallbackReason?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 1: Worker Skill Passport Types
// ─────────────────────────────────────────────────────────────────────────────

export type SkillTier = 'Novice' | 'Certified Operator' | 'Senior Technician' | 'Master Craftsman';

export interface MachineSkillLevel {
  machine_type: string;
  level: SkillTier;
  score: number;
  breakdown: {
    contributions_points: number;
    quiz_points: number;
    gaps_points: number;
  };
  rule_explanation: string;
}

export interface WorkerPassport {
  id: string;
  name: string;
  role: string;
  department: string;
  years_experience: number;
  avatar_initials: string;
  phone_masked: string;
  employee_code: string;
  plant_location: string;
  machines: string[];
  verified_procedures: Array<{
    id: string;
    task: string;
    machine: string;
    verified_at: string;
    version: number;
    efficiency_savings_pct?: number;
  }>;
  quizzes_passed: Array<{
    quiz_id: string;
    procedure_id: string;
    procedure_task: string;
    score_pct: number;
    passed_at: string;
  }>;
  gaps_closed: Array<{
    gap_id: string;
    title: string;
    resolved_at: string;
  }>;
  machine_skills: MachineSkillLevel[];
  overall_skill_score: number;
  overall_tier: SkillTier;
  share_token: string;
  issued_at: string;
  last_updated_at: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 2: Grounded Training & Quiz Generator Types
// ─────────────────────────────────────────────────────────────────────────────

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct_option_index: number;
  source_step_number: number;
  explanation: string;
  grounded_source_quote: string;
}

export interface StepChecklistItem {
  step_number: number;
  title: string;
  description: string;
  critical_warning?: string;
}

export interface BilingualSOPCard {
  english_title: string;
  vernacular_title: string;
  steps_bilingual: Array<{
    step_number: number;
    text_en: string;
    text_vernacular: string;
  }>;
  warnings: string[];
  tools_required: string[];
}

export interface TrainingPackage {
  procedure_id: string;
  procedure_version?: number;
  procedure_task: string;
  machine_or_area: string;
  worker_name: string;
  language: string;
  questions: QuizQuestion[];
  checklist: StepChecklistItem[];
  bilingual_sop: BilingualSOPCard;
  generated_at: string;
  verified_source: boolean;
  ai_generated?: boolean;
  generation_error?: string;
}

export interface TrainingAttemptRecord {
  id: string;
  procedure_id: string;
  procedure_version: number;
  user_id?: string | null;
  score_pct: number;
  correct_count: number;
  total_questions: number;
  passed: boolean;
  completed_at: string;
}

export interface QuizSubmissionResult {
  attempt_id?: string;
  procedure_version?: number;
  score_pct: number;
  correct_count: number;
  total_questions: number;
  passing_threshold_pct: number;
  passed: boolean;
  results: Array<{
    question_id: string;
    question: string;
    selected_index: number;
    correct_option_index: number;
    is_correct: boolean;
    source_step_number: number;
    explanation: string;
    grounded_source_quote?: string;
  }>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 3: Safety & Near-Miss Intelligence Types
// ─────────────────────────────────────────────────────────────────────────────

export interface NearMissReport {
  id: string;
  machine: string;
  what_happened: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  suggested_action: string;
  category: 'Mechanical' | 'Pressure' | 'Electrical' | 'Chemical' | 'Thermal' | 'Ergonomic';
  reported_by: string;
  reported_at: string;
  status: 'Open' | 'Under Investigation' | 'Corrective Action Applied';
  disclaimer: string;
}

export interface HazardTag {
  id: string;
  label: string;
  category: string;
  icon: string;
  color: string;
  warning_text: string;
}

export interface PreProcedureSafetyBrief {
  guide_id: string;
  task: string;
  machine_or_area: string;
  hazards: HazardTag[];
  mandatory_ppe: string[];
  lockout_required: boolean;
  warnings: string[];
  summary: string;
}

export interface WeeklySafetySummary {
  days_incident_free: number;
  total_near_misses_7d: number;
  open_corrective_actions: number;
  severity_breakdown: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  top_hazard_category: string;
  safety_score: number;
  mandatory_disclaimer: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 5: Vision Preview: TReDS Invoice Discounting Types
// ─────────────────────────────────────────────────────────────────────────────

export interface EligibleInvoice {
  invoice_id: string;
  job_id: string;
  buyer_factory: string;
  seller_factory: string;
  machine_type: string;
  booked_hours: number;
  invoice_amount_inr: number;
  issue_date: string;
  due_date: string;
  tenor_days: number;
  annual_rate_pct: number;
  discount_fee_inr: number;
  net_early_payout_inr: number;
  status: 'Eligible for Discounting' | 'Discounting Requested' | 'Disbursed (Simulated)';
  disclaimer: string;
}

export interface FactoringReceipt {
  reference_no: string;
  invoice_id: string;
  exchange_platform: string;
  disbursed_at: string;
  settlement_window: string;
  account_credited: string;
  banner: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Task: Measurable Outcomes & Impact Dashboard Types (/impact)
// ─────────────────────────────────────────────────────────────────────────────

export interface ImpactKnowledgeMetrics {
  coveragePercent: number;
  verifiedProceduresCount: number;
  totalProceduresCount: number;
  draftProceduresCount: number;
  verifiedWorkersCount: number;
  machinesCoveredCount: number;
}

export interface ImpactQueryPerformance {
  totalQueries: number;
  queriesAnsweredCount: number;
  queriesRefusedCount: number;
  queriesAboveThresholdCount: number;
  queriesAboveThresholdPercent: number;
  averageResponseTimeMs: number;
  confidenceThresholdPercent: number;
  recentQueries: Array<{
    id: string;
    timestamp: string;
    question: string;
    status: 'answered' | 'refused';
    confidencePercent: number;
    latencyMs: number;
    worker?: string;
  }>;
}

export interface ImpactKnowledgeGaps {
  totalGapsFound: number;
  gapsResolved: number;
  gapsOpen: number;
  gapsRequested: number;
  resolutionRatePercent: number;
  clusters: Array<{
    id: string;
    title: string;
    machine: string;
    count: number;
    status: string;
  }>;
}

export interface ImpactSafetyMetrics {
  adversarialQueriesDetected: number;
  adversarialQueriesRefused: number;
  adversarialRefusalRatePercent: number;
  guardrailCutoffPercent: number;
  zeroHallucinationCompliant: boolean;
  daysIncidentFree: number;
}

export interface ImpactWeeklyTrendEntry {
  week: string;
  jobsCount: number;
  bookedHours: number;
  energyKwh: number;
  energyCostInr: number;
  co2Kg: number;
  costSavedInr: number;
}

export interface ImpactEnvironmentalAndCost {
  totalJobs: number;
  totalBookedHours: number;
  avgKwhPerJob: number;
  avgCostPerJobInr: number;
  avgCo2PerJobKg: number;
  totalEnergyKwh: number;
  totalCostInr: number;
  totalCo2Kg: number;
  knowledgeKwhSaved: number;
  knowledgeCostSavedInr: number;
  gridFactorCea: number;
  weeklyTrend: ImpactWeeklyTrendEntry[];
}

export interface ImpactProductivityRoi {
  queriesAnsweredCount: number;
  defaultMinutesSavedPerQuery: number;
  defaultOperatorHourlyWageInr: number;
  defaultMachineDowntimeHourlyRateInr: number;
  estimatedHoursSaved: number;
  estimatedLaborSavingsInr: number;
  estimatedTotalBenefitInr: number;
  assumptionsNotice: string;
}

export interface ImpactMetrics {
  timestamp: string;
  knowledge: ImpactKnowledgeMetrics;
  queryPerformance: ImpactQueryPerformance;
  knowledgeGaps: ImpactKnowledgeGaps;
  safety: ImpactSafetyMetrics;
  environmentalAndCost: ImpactEnvironmentalAndCost;
  productivityRoi: ImpactProductivityRoi;
}



