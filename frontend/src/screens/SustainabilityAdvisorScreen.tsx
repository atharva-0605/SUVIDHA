import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Leaf,
  Upload,
  FileText,
  Download,
  CheckCircle2,
  Sparkles,
  RotateCcw,
  Clock,
  Zap,
  Sliders,
  AlertTriangle,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  BarChart3,
  ExternalLink,
  ShieldAlert,
  Award,
  FileCheck2,
  CheckSquare,
  Square,
  X,
  Loader2,
  Trash2,
} from 'lucide-react';
import {
  JobsSummary,
  CBAMStatus,
  WhatIfScenario,
  Scheme,
  SchemeMatchResult,
} from '../types';
import {
  getJobsSummary,
  getCbamStatus,
  matchSchemes,
  getFactoryProfile,
  getSustainabilityBills,
  parseElectricityBill,
  createSustainabilityBill,
  confirmSustainabilityBill,
  deleteSustainabilityBill,
  getSustainabilityMetrics,
  createSustainabilityAssessment,
  ApiError,
} from '../utils/api';

const DEFAULT_CEA_GRID_FACTOR = 0.716;
const ASSUMED_DEMAND_RATE_INR_PER_KVA = 350;
const ASSUMED_TOD_DISCOUNT_INR_PER_KWH = 1.5;

interface SustainabilityAdvisorScreenProps {
  currentRole?: 'senior' | 'operator';
  onNavigate?: (screen: string) => void;
}

export const SustainabilityAdvisorScreen: React.FC<SustainabilityAdvisorScreenProps> = ({
  currentRole = 'senior',
  onNavigate,
}) => {
  const isSenior = currentRole === 'senior';
  const [showFormulaModal, setShowFormulaModal] = useState(false);
  const [showCbamDetails, setShowCbamDetails] = useState(true);

  // Live Backend Data
  const [jobsSummary, setJobsSummary] = useState<JobsSummary | null>(null);
  const [cbamData, setCbamData] = useState<CBAMStatus | null>(null);
  const [factoryProfile, setFactoryProfile] = useState<any>(null);
  const [schemeData, setSchemeData] = useState<SchemeMatchResult | null>(null);
  const [bills, setBills] = useState<any[]>([]);
  const [latestMetric, setLatestMetric] = useState<any | null>(null);
  const [latestBill, setLatestBill] = useState<any | null>(null);
  const [latestAssessment, setLatestAssessment] = useState<any | null>(null);
  const [recommendations, setRecommendations] = useState<
    Array<{ id: string; category: string; title: string; basis: string; action: string }>
  >([]);
  const [gridFactor, setGridFactor] = useState<number>(DEFAULT_CEA_GRID_FACTOR);

  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isLoadingSchemes, setIsLoadingSchemes] = useState(false);
  const [isParsingBill, setIsParsingBill] = useState(false);
  const [isSavingBill, setIsSavingBill] = useState(false);
  const [busyBillId, setBusyBillId] = useState<string | null>(null);
  const [isSavingAssessment, setIsSavingAssessment] = useState(false);
  const [billSuccessMsg, setBillSuccessMsg] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const [ocrReviewMeta, setOcrReviewMeta] = useState<{
    missingFields: string[];
    legibilityNote: string;
    duplicateWarning: string | null;
    tariffPerKwh: number | null;
  } | null>(null);
  const [showLockedSchemes, setShowLockedSchemes] = useState(false);
  const [selectedSchemeDocs, setSelectedSchemeDocs] = useState<Scheme | null>(null);
  const [schemeFilter, setSchemeFilter] = useState<string>('all');
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});

  const [billForm, setBillForm] = useState({
    billPeriod: new Date().toISOString().slice(0, 7),
    discomName: '',
    consumerNumber: '',
    connectedLoadKw: '',
    totalKwh: '',
    powerFactor: '',
    billedDemandKva: '',
    pfPenaltyInr: '',
    totalAmountInr: '',
    confirmNow: true,
    source: 'manual_entry' as 'manual_entry' | 'ocr_reviewed',
  });

  // Interactive What-If Sandbox State (strictly illustrative, disabled without baseline)
  const [whatIf, setWhatIf] = useState<WhatIfScenario>({
    peakDemandReductionPct: 10,
    powerFactorTarget: 0.96,
    nightShiftTransferPct: 20,
  });

  const fetchSustainabilityData = async () => {
    if (!isSenior) return;
    try {
      const [billsRes, metricsRes] = await Promise.all([
        getSustainabilityBills(),
        getSustainabilityMetrics(),
      ]);
      setBills(billsRes?.bills || []);
      setLatestMetric(metricsRes?.latestMetric || null);
      setLatestBill(metricsRes?.latestBill || null);
      setLatestAssessment(metricsRes?.latestAssessment || null);
      setRecommendations(Array.isArray(metricsRes?.recommendations) ? metricsRes.recommendations : []);
      if (Number.isFinite(Number(metricsRes?.gridEmissionFactor))) {
        setGridFactor(Number(metricsRes.gridEmissionFactor));
      }
    } catch (err: any) {
      if (!(err instanceof ApiError && err.status === 403)) {
        setApiError(`Could not load electricity data: ${err.message}`);
      }
    }
  };

  const fetchSchemes = () => {
    if (!isSenior) return;
    setIsLoadingSchemes(true);
    matchSchemes()
      .then((data) => setSchemeData(data))
      .catch((err) => {
        if (!(err instanceof ApiError && err.status === 403)) {
          setApiError(`Scheme matching unavailable: ${err.message}`);
        }
      })
      .finally(() => setIsLoadingSchemes(false));
  };

  useEffect(() => {
    let active = true;
    setIsLoadingData(true);
    setApiError(null);

    const common = Promise.allSettled([
      getFactoryProfile().then((data) => active && setFactoryProfile(data?.profile || null)),
      getCbamStatus().then((data) => active && setCbamData(data)),
    ]);

    if (!isSenior) {
      common.finally(() => active && setIsLoadingData(false));
      return () => {
        active = false;
      };
    }

    Promise.allSettled([
      common,
      getJobsSummary()
        .then((data) => active && setJobsSummary(data))
        .catch((err) => {
          if (active && !(err instanceof ApiError && err.status === 403)) {
            setApiError(`Jobs summary unavailable: ${err.message}`);
          }
        }),
      fetchSustainabilityData(),
    ]).finally(() => {
      if (active) setIsLoadingData(false);
    });

    fetchSchemes();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSenior]);

  const handleBillFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isSenior) return;
    setApiError(null);
    setBillSuccessMsg(null);
    setOcrReviewMeta(null);
    setIsParsingBill(true);
    try {
      const fd = new FormData();
      fd.append('bill', file);
      const res = await parseElectricityBill(fd);
      const ext = res.extracted;
      setBillForm({
        billPeriod: ext.billPeriod || '',
        discomName: ext.discomName || '',
        consumerNumber: ext.consumerNumber || '',
        connectedLoadKw: ext.connectedLoadKw !== null ? String(ext.connectedLoadKw) : '',
        totalKwh: ext.totalKwh !== null ? String(ext.totalKwh) : '',
        powerFactor: ext.powerFactor !== null ? String(ext.powerFactor) : '',
        billedDemandKva: ext.billedDemandKva !== null ? String(ext.billedDemandKva) : '',
        pfPenaltyInr: ext.pfPenaltyInr !== null ? String(ext.pfPenaltyInr) : '',
        totalAmountInr: ext.totalAmountInr !== null ? String(ext.totalAmountInr) : '',
        confirmNow: false,
        source: 'ocr_reviewed',
      });
      setOcrReviewMeta({
        missingFields: ext.missingFields || [],
        legibilityNote: ext.legibilityNote,
        duplicateWarning: res.duplicateWarning,
        tariffPerKwh: ext.tariffPerKwh,
      });
      setBillSuccessMsg('Bill details extracted for review. Nothing is saved until you click Save Electricity Bill.');
    } catch (err: any) {
      setApiError(`Could not scan bill: ${err.message || 'Please check image clarity or enter details manually.'}`);
    } finally {
      setIsParsingBill(false);
    }
  };

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSenior || isSavingBill) return;
    setApiError(null);
    setBillSuccessMsg(null);
    setIsSavingBill(true);
    try {
      await createSustainabilityBill({
        billPeriod: billForm.billPeriod.trim(),
        discomName: billForm.discomName.trim() || undefined,
        consumerNumber: billForm.consumerNumber.trim() || undefined,
        connectedLoadKw: billForm.connectedLoadKw ? Number(billForm.connectedLoadKw) : undefined,
        totalKwh: Number(billForm.totalKwh),
        powerFactor: billForm.powerFactor ? Number(billForm.powerFactor) : undefined,
        billedDemandKva: billForm.billedDemandKva ? Number(billForm.billedDemandKva) : undefined,
        pfPenaltyInr: billForm.pfPenaltyInr ? Number(billForm.pfPenaltyInr) : undefined,
        totalAmountInr: Number(billForm.totalAmountInr),
        confirmNow: billForm.confirmNow,
        source: billForm.source,
      });
      setBillSuccessMsg('Electricity bill record saved.');
      setOcrReviewMeta(null);
      setBillForm({
        billPeriod: new Date().toISOString().slice(0, 7),
        discomName: '',
        consumerNumber: '',
        connectedLoadKw: '',
        totalKwh: '',
        powerFactor: '',
        billedDemandKva: '',
        pfPenaltyInr: '',
        totalAmountInr: '',
        confirmNow: true,
        source: 'manual_entry',
      });
      await fetchSustainabilityData();
      fetchSchemes();
    } catch (err: any) {
      setApiError(`Could not save bill: ${err.message}`);
    } finally {
      setIsSavingBill(false);
    }
  };

  const handleConfirmBill = async (id: string) => {
    if (!isSenior || busyBillId) return;
    setApiError(null);
    setBusyBillId(id);
    try {
      await confirmSustainabilityBill(id);
      setBillSuccessMsg('Utility bill confirmed and linked to metrics.');
      await fetchSustainabilityData();
      fetchSchemes();
    } catch (err: any) {
      setApiError(`Could not confirm bill: ${err.message}`);
    } finally {
      setBusyBillId(null);
    }
  };

  const handleDeleteBill = async (id: string) => {
    if (!isSenior || busyBillId) return;
    if (!window.confirm('Delete this electricity bill record?')) return;
    setApiError(null);
    setBusyBillId(id);
    try {
      await deleteSustainabilityBill(id);
      setBillSuccessMsg('Electricity bill deleted.');
      await fetchSustainabilityData();
    } catch (err: any) {
      setApiError(`Could not delete bill: ${err.message}`);
    } finally {
      setBusyBillId(null);
    }
  };

  const handleSaveAssessment = async () => {
    if (!isSenior || isSavingAssessment) return;
    setApiError(null);
    setIsSavingAssessment(true);
    try {
      const res = await createSustainabilityAssessment();
      setLatestAssessment(res.assessment);
      setBillSuccessMsg('Sustainability assessment snapshot computed and saved.');
    } catch (err: any) {
      setApiError(`Could not save assessment: ${err.message}`);
    } finally {
      setIsSavingAssessment(false);
    }
  };

  // Real recorded job aggregates (cancelled jobs excluded server-side)
  const hasJobs = Boolean(jobsSummary && jobsSummary.totals.totalJobs > 0);
  const totalJobsCount = jobsSummary?.totals.totalJobs ?? 0;
  const totalBookedHours = jobsSummary?.totals.totalBookedHours ?? 0;
  const totalEnergyKwh = jobsSummary?.totals.totalEnergyKwh ?? 0;
  const totalEnergyCostInr = jobsSummary?.totals.totalEnergyCostInr ?? 0;
  const totalCostInr = jobsSummary?.totals.totalCostInr ?? 0;
  const totalKwhSaved = jobsSummary?.totals.totalKwhSaved ?? 0;
  const totalCostSavedInr = jobsSummary?.totals.totalCostSavedInr ?? 0;

  // Scope 2 Emissions — clearly distinguish Measured Bill vs Estimated Job Energy
  const hasConfirmedBill = Boolean(latestMetric && latestMetric.kwhConsumed > 0);
  const scope2SourceKwh = hasConfirmedBill
    ? Number(latestMetric.kwhConsumed)
    : hasJobs
    ? totalEnergyKwh
    : null;
  const scope2SourceType: 'measured_bill' | 'estimated_jobs' | 'unavailable' = hasConfirmedBill
    ? 'measured_bill'
    : hasJobs
    ? 'estimated_jobs'
    : 'unavailable';
  const scope2SourceLabel = hasConfirmedBill
    ? `Monthly electricity bill (${latestMetric.periodLabel})`
    : hasJobs
    ? `Estimated from ${totalJobsCount} active machine job${totalJobsCount === 1 ? '' : 's'} (not from an electricity bill)`
    : 'No electricity bill or machine jobs saved yet';
  const scope2MonthlyTons =
    scope2SourceKwh !== null ? Number(((scope2SourceKwh * gridFactor) / 1000).toFixed(2)) : null;
  // Only annualize when backed by a monthly electricity bill — never blindly multiply job totals by 12
  const scope2AnnualProjectionTons =
    hasConfirmedBill && scope2MonthlyTons !== null ? Number((scope2MonthlyTons * 12).toFixed(1)) : null;
  const avgJobEmissionsKg = hasJobs && jobsSummary ? jobsSummary.averages.avgCo2PerJob : null;
  const avgHourlyEmissionsKg =
    hasJobs && jobsSummary ? Number((jobsSummary.averages.avgKwhPerHour * gridFactor).toFixed(2)) : null;

  // Actual Estimated Avoided CO₂ (STRICTLY from procedure-linked saved kWh — NEVER annualized emissions!)
  const hasLinkedSavings = totalKwhSaved > 0;
  const estimatedCo2AvoidedKg = hasLinkedSavings
    ? Number((totalKwhSaved * gridFactor).toFixed(2))
    : null;

  // Persisted ESG Assessment Snapshot
  const activeScore = (latestAssessment?.overallScore ?? null) as number | null;
  const activeEnergy = (latestAssessment?.energyEfficiency ?? null) as number | null;
  const activeUtil = (latestAssessment?.machineUtilization ?? null) as number | null;
  const activeWaste = (latestAssessment?.wasteAndEmissions ?? null) as number | null;
  const activeSavings = (latestAssessment?.estimatedSavingsInr ?? null) as number | null;

  // Energy Savings Calculator — disabled per input whenever required baseline record is missing
  const hasDemandBaseline = Boolean(latestMetric?.peakDemandKva && latestMetric.peakDemandKva > 0);
  const hasPenaltyBaseline = Boolean(latestBill?.pfPenaltyInr && Number(latestBill.pfPenaltyInr) > 0);
  const hasKwhBaseline = Boolean((hasConfirmedBill ? latestMetric.kwhConsumed : totalEnergyKwh) > 0);
  const kwhBaselineIsMonthlyBill = hasConfirmedBill;
  const hasAnySimBaseline = hasDemandBaseline || hasPenaltyBaseline || hasKwhBaseline;

  const baselineKva = hasDemandBaseline ? Number(latestMetric.peakDemandKva) : null;
  const baselineKwh = hasConfirmedBill
    ? Number(latestMetric.kwhConsumed)
    : hasJobs
    ? totalEnergyKwh
    : null;

  const savedKva = baselineKva !== null ? Number((baselineKva * (whatIf.peakDemandReductionPct / 100)).toFixed(1)) : null;
  const peakDemandMonthlySavingsInr = savedKva !== null ? Math.round(savedKva * ASSUMED_DEMAND_RATE_INR_PER_KVA) : null;

  const pfPenaltyBase = hasPenaltyBaseline ? Math.round(Number(latestBill.pfPenaltyInr)) : null;
  const pfMonthlySavingsInr =
    pfPenaltyBase !== null ? (whatIf.powerFactorTarget >= 0.95 ? pfPenaltyBase : 0) : null;

  const transferredKwh = baselineKwh !== null ? Math.round(baselineKwh * (whatIf.nightShiftTransferPct / 100)) : null;
  const todMonthlySavingsInr =
    transferredKwh !== null ? Math.round(transferredKwh * ASSUMED_TOD_DISCOUNT_INR_PER_KWH) : null;

  const totalSimulatedMonthlySavingsInr = hasAnySimBaseline
    ? (peakDemandMonthlySavingsInr ?? 0) + (pfMonthlySavingsInr ?? 0) + (todMonthlySavingsInr ?? 0)
    : null;

  const handleDownloadJsonReport = () => {
    if (!isSenior) return;
    const payload = {
      generatedAt: new Date().toISOString(),
      disclaimer:
        'Indicative sustainability summary derived strictly from persisted factory records. Not a certified ESG audit, financing approval, or CBAM compliance certificate.',
      factory: factoryProfile
        ? {
            name: factoryProfile.name,
            industry: factoryProfile.industry,
            location: factoryProfile.location,
            state: factoryProfile.state,
            exportsToEu: factoryProfile.exports_to_eu,
            udyamFormatStatus: factoryProfile.udyam_verification_status,
          }
        : null,
      calculationAssumptions: {
        gridEmissionFactorKgPerKwh: gridFactor,
        gridEmissionFactorSource: 'Configured CEA reference baseline factor (verify latest publication)',
        esgFormula: '0.40 × Energy Efficiency (from confirmed PF) + 0.35 × Job-to-Bill Utilization + 0.25 × Emissions Index',
        avoidedEmissionsFormula: 'Estimated procedure-linked kWh saved × grid emission factor',
        sandboxAssumptions: {
          demandRateInrPerKva: ASSUMED_DEMAND_RATE_INR_PER_KVA,
          todDiscountInrPerKwh: ASSUMED_TOD_DISCOUNT_INR_PER_KWH,
          note: 'Illustrative sandbox assumptions — verify against actual DISCOM tariff schedule.',
        },
        valueClassification: {
          measured: ['bill.totalKwh', 'bill.totalAmountInr', 'bill.powerFactor', 'bill.billedDemandKva', 'bill.pfPenaltyInr'],
          calculated: ['effectiveTariffInr', 'scope2MonthlyTons', 'overallScore'],
          estimated: ['job.energyKwh', 'job.co2Kg', 'job.kwhSaved', 'estimatedCo2AvoidedKg', 'scope2AnnualProjectionTons'],
          simulated: ['whatIfScenarioSavings'],
        },
      },
      confirmedUtilityMetric: latestMetric,
      confirmedBill: latestBill,
      latestAssessment,
      emissionsSummary: {
        sourceType: scope2SourceType,
        scope2MonthlyTons,
        scope2AnnualProjectionTons,
        estimatedCo2AvoidedKg,
      },
      jobEstimates: jobsSummary?.totals || null,
      recommendations,
      cbam: cbamData
        ? {
            status: cbamData.status,
            badge: cbamData.badge,
            sector: cbamData.sector,
            exportsToEu: cbamData.exports_to_eu,
            disclaimer: cbamData.disclaimer,
            checklist: cbamData.checklist,
          }
        : null,
      schemes: schemeData
        ? {
            disclaimer: schemeData.verifiedDisclaimer,
            matchedIndicativeCount: schemeData.eligibleSchemesCount,
            matched: schemeData.matchedSchemes.map((s) => ({
              id: s.id,
              name: s.name,
              agency: s.agency,
              indicativeRuleMatchPct: s.matchScore,
              whyItFits: s.whyItFits,
              officialUrl: s.official_url,
              verificationNote: s.verification_note,
            })),
            missingCriteria: schemeData.lockedSchemes.map((s) => ({
              id: s.id,
              name: s.name,
              missingRequirements: s.missingRequirements,
              officialUrl: s.official_url,
            })),
          }
        : null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suvidha-sustainability-summary-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleDocCheck = (doc: string) => {
    setCheckedDocs((prev) => ({ ...prev, [doc]: !prev[doc] }));
  };

  const allSchemes = schemeData?.matchedSchemes || [];
  const filteredSchemes = allSchemes.filter((s) => {
    if (schemeFilter === 'all') return true;
    if (schemeFilter === 'energy') return s.category === 'energy_efficiency';
    if (schemeFilter === 'certification') return s.category === 'certification';
    if (schemeFilter === 'credit') return s.category === 'credit' || s.category === 'technology_upgrade';
    return true;
  });

  // Reusable EU Export & Carbon Reporting Guidance (shown cleanly to both Seniors and Operators)
  const renderCbamSection = () => (
    <section className="p-5 sm:p-6 rounded-2xl bg-white border border-amber-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2 text-amber-800 text-[11px] font-bold uppercase tracking-wider">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>EU Export &amp; Carbon Reporting Guidance</span>
          </div>
          <h3 className="text-base font-bold text-slate-900 mt-1">
            Understanding CBAM for Factories &amp; Workers
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
            CBAM (Carbon Border Adjustment Mechanism) is an EU rule requiring European buyers of certain industrial goods to ask suppliers how much electricity and fuel was used to make them.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-xs font-semibold shrink-0 self-start">
          {cbamData?.badge || (isLoadingData ? 'Loading...' : 'Unavailable')}
        </span>
      </div>

      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold">
            Industry: {cbamData?.sector || 'Not added yet'}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold">
            Exports to EU:{' '}
            {cbamData?.exports_to_eu === true
              ? 'Yes'
              : cbamData?.exports_to_eu === false
              ? 'No'
              : 'Not specified'}
          </span>
        </div>
        <p className="leading-relaxed text-slate-600">
          {cbamData?.buyerRequirementsSummary ||
            'EU importers of covered goods under Regulation (EU) 2023/956 may request electricity (Scope 2) and fuel (Scope 1) usage data. Always confirm what is required directly with your buyer.'}
        </p>
      </div>

      <div>
        <button
          type="button"
          onClick={() => setShowCbamDetails((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-bold text-slate-700 py-1 cursor-pointer hover:text-slate-900"
        >
          <span>What Data SUVIDHA Tracks (Records vs. Features)</span>
          {showCbamDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showCbamDetails && (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
            {(cbamData?.checklist || []).map((item) => {
              const implemented = item.capabilityImplemented ?? item.captured;
              const recorded = item.recordAvailable ?? item.captured;
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 flex items-start space-x-2.5 text-xs"
                >
                  {recorded ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <div
                      className={`w-4 h-4 rounded-full border-2 shrink-0 mt-0.5 ${
                        implemented ? 'border-amber-400' : 'border-slate-300'
                      }`}
                    />
                  )}
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-900">{item.title}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                          recorded
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : implemented
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {recorded
                          ? 'Available'
                          : implemented
                          ? 'Ready · No Data Yet'
                          : 'Not Available Yet'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-950">
        <strong>Note:</strong>{' '}
        {cbamData?.disclaimer ||
          'Guidance only — not legal advice or official compliance certification. Confirm Regulation (EU) 2023/956 requirements with EU buyers or advisors.'}
      </div>
    </section>
  );

  return (
    <div className="max-w-7xl mx-auto pb-10 space-y-6 animate-fade-in print:p-0">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] print:hidden">
        <div>
          <div className="flex items-center space-x-2 text-teal-700 font-mono text-[11px] uppercase tracking-wider font-bold">
            <Leaf className="w-4 h-4 text-teal-600" />
            <span>Sustainability Advisor</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
            {isSenior
              ? 'Electricity, Emissions & Government Schemes'
              : 'EU Export & Carbon Reporting Guidance'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            {isSenior
              ? 'Scan electricity bills, understand energy emissions, explore potential savings, and find government schemes that may suit your factory.'
              : 'Simple overview of EU carbon reporting expectations for your factory. Electricity bills and financial figures are visible only to Senior accounts.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSenior && (
            <>
              <button
                type="button"
                onClick={handleSaveAssessment}
                disabled={isSavingAssessment}
                className="px-4 py-2 rounded-xl font-semibold text-xs bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 transition-all flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSavingAssessment ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                )}
                <span>{isSavingAssessment ? 'Computing...' : 'Save Snapshot'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJsonReport}
                className="px-4 py-2 rounded-xl font-semibold text-xs bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-all flex items-center space-x-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl font-bold text-xs bg-teal-600 hover:bg-teal-700 text-white shadow-sm shadow-teal-600/20 transition-all flex items-center space-x-1.5 cursor-pointer btn-scale"
          >
            <Download className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Notices */}
      {billSuccessMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{billSuccessMsg}</span>
          </div>
          <button type="button" onClick={() => setBillSuccessMsg(null)} className="cursor-pointer p-0.5">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {apiError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{apiError}</span>
          </div>
          <button type="button" onClick={() => setApiError(null)} className="cursor-pointer p-0.5">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* OPERATOR-SIMPLIFIED VIEW (No confidential bills, jobs, financial simulation, or schemes) */}
      {!isSenior ? (
        <div className="space-y-5 print:hidden">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-slate-700 text-xs flex items-start space-x-3">
            <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <strong className="text-slate-900">Operator Read-Only Scope</strong>
              <p className="text-slate-600">
                Electricity bills, financial simulations, ESG snapshots, confidential job costing, and scheme eligibility evaluations are restricted to Senior accounts. Below is the permitted regulatory overview for your factory.
              </p>
            </div>
          </div>
          {renderCbamSection()}
        </div>
      ) : (
        /* SENIOR BALANCED FULL-WIDTH ROWS (eliminates uneven two-column whitespace) */
        <div className="space-y-6 print:hidden">
          {/* ROW 1: ESG Assessment Snapshot + Scope 2 Emissions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* ESG Snapshot Card */}
            <section className="lg:col-span-6 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono font-bold text-slate-500 uppercase tracking-wider">
                    Indicative ESG Index
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">
                    Composite Snapshot {latestAssessment?.periodLabel ? `· ${latestAssessment.periodLabel}` : ''}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFormulaModal((v) => !v)}
                  className="text-[11px] text-teal-700 hover:text-teal-900 font-semibold flex items-center space-x-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Formula</span>
                </button>
              </div>

              {showFormulaModal && (
                <div className="p-3.5 rounded-xl bg-teal-50/80 border border-teal-200 text-xs text-teal-950 space-y-1.5 animate-fade-in">
                  <div className="font-mono text-[11px] bg-white p-2 rounded-lg border border-teal-200">
                    Index = (Efficiency × 0.40) + (Job/Bill Ratio × 0.35) + (Emissions × 0.25)
                  </div>
                  <p className="text-[11px] text-teal-900">
                    Internal weighted indicator derived from confirmed utility PF, booked job energy vs. billed kWh, and Scope 2 emissions. Not an external certification score.
                  </p>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#f1f5f9" strokeWidth="9" />
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke="url(#tealEmeraldGradient)"
                      strokeWidth="9"
                      strokeDasharray="251.2"
                      strokeDashoffset={251.2 * (1 - (activeScore ?? 0) / 100)}
                      strokeLinecap="round"
                      className="transition-all duration-700"
                    />
                    <defs>
                      <linearGradient id="tealEmeraldGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#0d9488" />
                        <stop offset="100%" stopColor="#059669" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute flex flex-col items-center text-center">
                    <span className="text-2xl font-black text-slate-900 tabular-nums">
                      {activeScore !== null ? activeScore : 'N/A'}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {activeScore !== null ? '/ 100' : 'Needs data'}
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-600">Energy Efficiency (40%)</span>
                      <span className="font-mono font-bold text-teal-700 tabular-nums">
                        {activeEnergy !== null ? `${activeEnergy}%` : 'N/A'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-teal-600 rounded-full" style={{ width: `${activeEnergy ?? 0}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-600">Job-to-Bill Ratio (35%)</span>
                      <span className="font-mono font-bold text-sky-700 tabular-nums">
                        {activeUtil !== null ? `${activeUtil}%` : 'N/A'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-sky-600 rounded-full" style={{ width: `${activeUtil ?? 0}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-600">Emissions Sub-Index (25%)</span>
                      <span className="font-mono font-bold text-emerald-700 tabular-nums">
                        {activeWaste !== null ? `${activeWaste}%` : 'N/A'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${activeWaste ?? 0}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] font-mono uppercase text-slate-500 block">
                    Est. Linked Savings
                  </span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {activeSavings !== null ? `₹${activeSavings.toLocaleString()}` : 'Not available'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] font-mono uppercase text-slate-500 block">
                    Est. CO₂ Avoided
                  </span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {estimatedCo2AvoidedKg !== null
                      ? `${estimatedCo2AvoidedKg.toLocaleString()} kg`
                      : 'Not available'}
                  </span>
                  <span className="text-[10px] text-slate-400 block">
                    {hasLinkedSavings ? 'From linked SOP savings' : 'No linked kWh saved'}
                  </span>
                </div>
              </div>
            </section>

            {/* Scope 2 Emissions Accounting Card */}
            <section className="lg:col-span-6 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center space-x-1.5 text-emerald-700 text-[11px] font-bold uppercase tracking-wider">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Electricity Emissions (Scope 2)</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {scope2SourceType === 'measured_bill'
                      ? 'Based on Confirmed Electricity Bill'
                      : scope2SourceType === 'estimated_jobs'
                      ? 'Estimated from Machine Jobs'
                      : 'Waiting for Electricity Data'}
                  </h3>
                </div>
                <span className="text-[10px] font-mono text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 font-semibold">
                  Factor: {gridFactor} kg/kWh
                </span>
              </div>

              {scope2SourceType === 'estimated_jobs' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 leading-relaxed">
                  <strong>Why you see an estimate:</strong> No electricity bill has been confirmed yet, so SUVIDHA shows an estimate calculated from your active marketplace machine jobs. Upload and confirm a monthly bill to replace this with bill-based figures.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] font-semibold uppercase text-slate-500 block">
                    {scope2SourceType === 'measured_bill'
                      ? 'Bill-Based Emissions'
                      : scope2SourceType === 'estimated_jobs'
                      ? 'Estimated Job Emissions'
                      : 'Total Emissions'}
                  </span>
                  <div className="text-2xl font-black text-emerald-800 tabular-nums mt-0.5">
                    {scope2MonthlyTons !== null ? (
                      <>
                        {scope2MonthlyTons}{' '}
                        <span className="text-xs font-normal text-slate-500">tCO₂e</span>
                      </>
                    ) : (
                      <span className="text-base font-bold text-slate-400">N/A</span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 block mt-1">
                    {scope2SourceKwh !== null
                      ? `${scope2SourceKwh.toLocaleString()} kWh · ${scope2SourceLabel}`
                      : scope2SourceLabel}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] font-semibold uppercase text-slate-500 block">
                    Yearly Projection
                  </span>
                  <div className="text-2xl font-black text-slate-900 tabular-nums mt-0.5">
                    {scope2AnnualProjectionTons !== null ? (
                      <>
                        {scope2AnnualProjectionTons}{' '}
                        <span className="text-xs font-normal text-slate-500">tCO₂e/yr</span>
                      </>
                    ) : (
                      <span className="text-base font-bold text-slate-400">N/A</span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 block mt-1">
                    {scope2SourceType === 'measured_bill'
                      ? `Based on ${latestMetric.periodLabel} bill × 12 months`
                      : scope2SourceType === 'estimated_jobs'
                      ? 'Needs a monthly bill before projecting a year'
                      : 'Requires a confirmed monthly bill'}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-1.5 text-xs text-emerald-950">
                <div className="flex justify-between gap-2">
                  <span>Average per Machine Job (Estimated):</span>
                  <span className="font-mono font-bold tabular-nums">
                    {avgJobEmissionsKg !== null ? `${avgJobEmissionsKg} kg CO₂e` : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Average per Machine Hour (Estimated):</span>
                  <span className="font-mono font-bold tabular-nums">
                    {avgHourlyEmissionsKg !== null ? `${avgHourlyEmissionsKg} kg CO₂e/hr` : 'N/A'}
                  </span>
                </div>
              </div>

              <p className="text-[10px] text-slate-500 leading-relaxed">
                Uses the configured Indian grid emission factor ({gridFactor} kg CO₂/kWh, CEA baseline reference). Check the latest official CEA publication for formal reporting.
              </p>
            </section>
          </div>

          {/* ROW 2: Electricity Bills (OCR + Manual) & Saved History + Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Upload & Entry Form */}
            <section className="lg:col-span-7 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                  <FileText className="w-4 h-4 text-teal-600" />
                  <span>Add Electricity Bill</span>
                </h3>
                <span className="text-[10px] text-teal-800 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200 font-semibold">
                  From Actual Bill
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-teal-50/60 border border-dashed border-teal-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="text-teal-950">
                  <div className="font-bold">Scan Electricity Bill (Image or PDF)</div>
                  <div className="text-[11px] text-teal-800">
                    Reads clear values into the form below. Nothing is saved until you review and confirm.
                  </div>
                </div>
                <label
                  className={`px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center justify-center space-x-1.5 cursor-pointer shrink-0 ${
                    isParsingBill ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  {isParsingBill ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>{isParsingBill ? 'Scanning...' : 'Scan Electricity Bill'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleBillFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {ocrReviewMeta && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 space-y-1">
                  <div className="font-bold">Bill Details Extracted — Please Check Against Your Original Bill</div>
                  <p>{ocrReviewMeta.legibilityNote}</p>
                  {ocrReviewMeta.tariffPerKwh !== null && (
                    <div>
                      Extracted tariff: <strong className="font-mono">₹{ocrReviewMeta.tariffPerKwh}/kWh</strong>
                    </div>
                  )}
                  {ocrReviewMeta.missingFields.length > 0 && (
                    <div>
                      Not extracted (fill manually if on bill):{' '}
                      <span className="font-mono font-bold">{ocrReviewMeta.missingFields.join(', ')}</span>
                    </div>
                  )}
                  {ocrReviewMeta.duplicateWarning && (
                    <div className="text-rose-700 font-bold">Warning: {ocrReviewMeta.duplicateWarning}</div>
                  )}
                </div>
              )}

              <form onSubmit={handleSaveBill} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1">Bill Period (YYYY-MM) *</label>
                    <input
                      type="text"
                      required
                      value={billForm.billPeriod}
                      onChange={(e) => setBillForm({ ...billForm, billPeriod: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 font-mono outline-none"
                      placeholder="2026-11"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1">DISCOM (optional)</label>
                    <input
                      type="text"
                      value={billForm.discomName}
                      onChange={(e) => setBillForm({ ...billForm, discomName: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 outline-none"
                      placeholder="MSEDCL / BESCOM"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1">Consumer No. (optional)</label>
                    <input
                      type="text"
                      value={billForm.consumerNumber}
                      onChange={(e) => setBillForm({ ...billForm, consumerNumber: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 font-mono outline-none"
                      placeholder="Duplicate check"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1">Total kWh *</label>
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      required
                      value={billForm.totalKwh}
                      onChange={(e) => setBillForm({ ...billForm, totalKwh: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 font-mono outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1">Total Amount (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={billForm.totalAmountInr}
                      onChange={(e) => setBillForm({ ...billForm, totalAmountInr: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 font-mono outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1">Power Factor (0–1)</label>
                    <input
                      type="number"
                      min="0.01"
                      max="1"
                      step="0.01"
                      value={billForm.powerFactor}
                      onChange={(e) => setBillForm({ ...billForm, powerFactor: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 font-mono outline-none"
                      placeholder="e.g. 0.92"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1">Peak Demand (kVA)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={billForm.billedDemandKva}
                      onChange={(e) => setBillForm({ ...billForm, billedDemandKva: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 font-mono outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1">Connected Load (kW)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={billForm.connectedLoadKw}
                      onChange={(e) => setBillForm({ ...billForm, connectedLoadKw: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 font-mono outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1">PF Penalty (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={billForm.pfPenaltyInr}
                      onChange={(e) => setBillForm({ ...billForm, pfPenaltyInr: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 font-mono outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <label className="flex items-center space-x-2 text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={billForm.confirmNow}
                      onChange={(e) => setBillForm({ ...billForm, confirmNow: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>Confirm immediately as verified utility record</span>
                  </label>
                  <button
                    type="submit"
                    disabled={isSavingBill}
                    className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer transition-all"
                  >
                    {isSavingBill ? 'Saving...' : 'Save Electricity Bill'}
                  </button>
                </div>
              </form>
            </section>

            {/* Saved Bills & Rule-Based Recommendations */}
            <section className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] flex flex-col gap-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">Saved Bills ({bills.length})</h3>
                {latestMetric && (
                  <span className="text-[10px] font-mono text-emerald-700 font-semibold">
                    Latest: {latestMetric.periodLabel}
                  </span>
                )}
              </div>

              {isLoadingData ? (
                <div className="py-4 text-xs text-slate-500 flex items-center space-x-2">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                  <span>Loading utility records...</span>
                </div>
              ) : bills.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                  No electricity bills recorded yet. Scan a bill image/PDF or enter details manually.
                </div>
              ) : (
                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {bills.map((b) => (
                    <div
                      key={b.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 font-mono truncate">
                          {b.billPeriod} · {Number(b.totalKwh).toLocaleString()} kWh · ₹{Number(b.totalAmountInr).toLocaleString()}
                        </div>
                        <div className="text-slate-500">
                          {b.confirmed ? 'Confirmed' : 'Unconfirmed Draft'}
                          {b.powerFactor !== null && b.powerFactor !== undefined ? ` · PF ${b.powerFactor}` : ''}
                          {b.source === 'ocr_reviewed' ? ' · Scanned' : ' · Manual'}
                        </div>
                      </div>
                      <div className="flex items-center space-x-2 shrink-0">
                        {!b.confirmed && (
                          <button
                            type="button"
                            disabled={busyBillId === b.id}
                            onClick={() => handleConfirmBill(b.id)}
                            className="text-teal-700 hover:text-teal-900 font-bold cursor-pointer disabled:opacity-50"
                          >
                            Confirm
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyBillId === b.id}
                          onClick={() => handleDeleteBill(b.id)}
                          aria-label="Delete bill"
                          className="text-rose-600 hover:text-rose-800 cursor-pointer disabled:opacity-50 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 space-y-2.5 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center space-x-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                    <span>Suggested Energy Improvements</span>
                  </span>
                </div>
                {!latestMetric || recommendations.length === 0 ? (
                  <p className="text-[11px] text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-3">
                    Recommendations unlock once at least one electricity bill is confirmed.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {recommendations.map((rec) => (
                      <div key={rec.id} className="p-3 rounded-xl bg-teal-50/40 border border-teal-200/70 text-[11px] space-y-0.5">
                        <div className="font-bold text-slate-900">{rec.title}</div>
                        <p className="text-slate-600">{rec.basis}</p>
                        <p className="text-teal-900 font-medium">{rec.action}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* ROW 3: Job Energy Estimates + What-If Simulation Sandbox */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Marketplace Job Energy Estimates */}
            <section className="lg:col-span-6 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center space-x-1.5 text-sky-700 font-mono text-[11px] font-bold uppercase tracking-wider">
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Marketplace Job Linkage</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Booked Hours &amp; Estimated Job Energy
                  </h3>
                </div>
                <span className="text-[10px] font-mono bg-sky-50 text-sky-800 border border-sky-200 px-2.5 py-0.5 rounded-full font-bold tabular-nums">
                  {totalJobsCount} Active Job{totalJobsCount === 1 ? '' : 's'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] text-slate-500 uppercase font-mono block">Booked Hrs</span>
                  <span className="text-lg font-bold text-slate-900 tabular-nums">
                    {hasJobs ? totalBookedHours : 0}
                  </span>
                  <span className="text-[10px] text-slate-400 block">Recorded shifts</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] text-slate-500 uppercase font-mono block">Est. Energy</span>
                  <span className="text-lg font-bold text-amber-700 tabular-nums">
                    {hasJobs ? `${totalEnergyKwh.toLocaleString()}` : '0'}
                    <span className="text-[10px] font-normal text-slate-500"> kWh</span>
                  </span>
                  <span className="text-[10px] text-slate-400 block">Not metered</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] text-slate-500 uppercase font-mono block">Job Cost</span>
                  <span className="text-lg font-bold text-sky-900 tabular-nums">
                    ₹{totalCostInr.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-slate-400 block">Est. energy ₹{totalEnergyCostInr.toLocaleString()}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-emerald-950">Procedure-Linked Savings (Estimated)</div>
                  <p className="text-[11px] text-emerald-800">
                    {hasLinkedSavings
                      ? 'Estimated from non-cancelled jobs linked to verified SOPs.'
                      : 'No SOP-linked savings recorded yet.'}
                  </p>
                </div>
                <div className="text-right shrink-0 font-mono">
                  <div className="font-bold text-emerald-800 tabular-nums">
                    {hasLinkedSavings ? `${totalKwhSaved} kWh` : 'N/A'}
                  </div>
                  <div className="text-[11px] text-emerald-700 tabular-nums">
                    {hasLinkedSavings ? `₹${totalCostSavedInr.toLocaleString()}` : '—'}
                  </div>
                </div>
              </div>

              {jobsSummary && jobsSummary.weeklyTrend.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {jobsSummary.weeklyTrend.slice(-4).map((w) => (
                    <div key={w.week} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                      <span className="text-[10px] font-mono font-bold text-slate-500 block uppercase">{w.week}</span>
                      <span className="text-[11px] font-bold text-slate-900 tabular-nums block">
                        {w.bookedHours}h · {w.energyKwh} kWh
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                  {isLoadingData ? 'Loading job records...' : 'No active (non-cancelled) job records yet.'}
                </div>
              )}
            </section>

            {/* Energy Savings Calculator */}
            <section className="lg:col-span-6 p-5 sm:p-6 rounded-2xl bg-white border border-sky-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center space-x-1.5 text-sky-700 text-[11px] font-bold uppercase tracking-wider">
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Estimate Tool</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Energy Savings Calculator
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {kwhBaselineIsMonthlyBill
                      ? `Based on your confirmed ${latestMetric.periodLabel} electricity bill.`
                      : hasJobs
                      ? 'Based on estimated machine job energy (upload a monthly bill for monthly projections).'
                      : 'Add an electricity bill or machine jobs to unlock estimates.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!hasAnySimBaseline}
                  onClick={() =>
                    setWhatIf({ peakDemandReductionPct: 10, powerFactorTarget: 0.96, nightShiftTransferPct: 20 })
                  }
                  className="text-[11px] text-slate-500 hover:text-slate-800 disabled:opacity-40 flex items-center space-x-1 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              {!hasAnySimBaseline ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500 space-y-1.5">
                  <Clock className="w-6 h-6 text-slate-300" />
                  <p className="font-semibold text-slate-700">Calculator Waiting for Data</p>
                  <p>Confirm an electricity bill (or save machine jobs) to explore potential savings.</p>
                </div>
              ) : (
                <>
                  <div className="space-y-4 text-xs">
                    <div className={!hasDemandBaseline ? 'opacity-50' : ''}>
                      <div className="flex flex-wrap justify-between gap-1 font-semibold mb-0.5">
                        <span className="text-slate-800">Reduce Peak Electricity Demand</span>
                        <span className="font-mono text-sky-800 tabular-nums">
                          {hasDemandBaseline
                            ? `${whatIf.peakDemandReductionPct}% (${savedKva} kVA · Est. ₹${peakDemandMonthlySavingsInr?.toLocaleString()}/mo)`
                            : 'Needs peak demand (kVA)'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mb-1.5">
                        Lower the highest power spike recorded on your monthly bill to reduce demand charges.
                      </p>
                      <input
                        type="range"
                        min="0"
                        max="30"
                        step="5"
                        disabled={!hasDemandBaseline}
                        value={whatIf.peakDemandReductionPct}
                        onChange={(e) => setWhatIf({ ...whatIf, peakDemandReductionPct: Number(e.target.value) })}
                        className="w-full accent-sky-600 cursor-pointer disabled:cursor-not-allowed"
                      />
                    </div>

                    <div className={!hasPenaltyBaseline ? 'opacity-50' : ''}>
                      <div className="flex flex-wrap justify-between gap-1 font-semibold mb-0.5">
                        <span className="text-slate-800">Improve Power Factor</span>
                        <span className="font-mono text-teal-800 tabular-nums">
                          {hasPenaltyBaseline
                            ? `${whatIf.powerFactorTarget.toFixed(2)} PF (Est. ₹${pfMonthlySavingsInr?.toLocaleString()}/mo)`
                            : 'No PF penalty on bill'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mb-1.5">
                        Raising power factor to 0.95 or higher can help avoid penalty charges on your bill.
                      </p>
                      <input
                        type="range"
                        min="0.85"
                        max="0.99"
                        step="0.01"
                        disabled={!hasPenaltyBaseline}
                        value={whatIf.powerFactorTarget}
                        onChange={(e) => setWhatIf({ ...whatIf, powerFactorTarget: Number(e.target.value) })}
                        className="w-full accent-teal-600 cursor-pointer disabled:cursor-not-allowed"
                      />
                    </div>

                    <div className={!hasKwhBaseline ? 'opacity-50' : ''}>
                      <div className="flex flex-wrap justify-between gap-1 font-semibold mb-0.5">
                        <span className="text-slate-800">Shift Usage to Off-Peak Hours</span>
                        <span className="font-mono text-amber-800 tabular-nums">
                          {hasKwhBaseline
                            ? `${whatIf.nightShiftTransferPct}% (${transferredKwh?.toLocaleString()} kWh · Est. ₹${todMonthlySavingsInr?.toLocaleString()}${kwhBaselineIsMonthlyBill ? '/mo' : ''})`
                            : 'Needs kWh baseline'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mb-1.5">
                        Moving heavy runs to night/off-peak windows can qualify for lower electricity rates.
                      </p>
                      <input
                        type="range"
                        min="0"
                        max="40"
                        step="5"
                        disabled={!hasKwhBaseline}
                        value={whatIf.nightShiftTransferPct}
                        onChange={(e) => setWhatIf({ ...whatIf, nightShiftTransferPct: Number(e.target.value) })}
                        className="w-full accent-amber-600 cursor-pointer disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] text-teal-300 uppercase font-semibold block">
                        Estimated Potential Savings
                      </span>
                      <span className="text-xl font-black font-mono text-emerald-300 tabular-nums">
                        {totalSimulatedMonthlySavingsInr !== null
                          ? kwhBaselineIsMonthlyBill || hasDemandBaseline || hasPenaltyBaseline
                            ? `₹${totalSimulatedMonthlySavingsInr.toLocaleString()} / mo`
                            : `₹${totalSimulatedMonthlySavingsInr.toLocaleString()} (est.)`
                          : 'N/A'}
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-[10px] font-bold">
                      Estimate Only
                    </span>
                  </div>

                  <p className="text-[10px] text-slate-500">
                    Assumes ₹{ASSUMED_DEMAND_RATE_INR_PER_KVA}/kVA demand charge and ₹{ASSUMED_TOD_DISCOUNT_INR_PER_KWH.toFixed(2)}/kWh off-peak discount. Actual savings depend on your electricity provider&apos;s tariff.
                  </p>
                </>
              )}
            </section>
          </div>

          {/* ROW 4: Government Schemes & Benefits */}
          <section className="p-5 sm:p-6 rounded-2xl bg-white border border-emerald-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center space-x-1.5 text-emerald-800 text-[11px] font-bold uppercase tracking-wider">
                  <Award className="w-4 h-4 text-emerald-600" />
                  <span>Government Schemes &amp; Benefits</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  Potentially Relevant MSME Schemes
                </h3>
                <p className="text-xs text-slate-500">
                  SUVIDHA suggests schemes that may fit your Factory Profile. Always confirm final eligibility and benefits on the official government portals.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                  {schemeData ? `${schemeData.eligibleSchemesCount} Possible Match${schemeData.eligibleSchemesCount === 1 ? '' : 'es'}` : 'Not checked'}
                </span>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('factory')}
                    className="px-3 py-1 rounded-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Update Factory Profile →
                  </button>
                )}
              </div>
            </div>

            {schemeData && schemeData.missingEligibilityHints.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start space-x-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{schemeData.missingEligibilityHints[0]}</span>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('factory')}
                    className="text-xs font-bold text-amber-900 underline hover:text-amber-700 cursor-pointer shrink-0"
                  >
                    Complete Factory Profile →
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'all', label: 'All Matched' },
                { key: 'energy', label: 'Energy Efficiency' },
                { key: 'certification', label: 'Certification' },
                { key: 'credit', label: 'Credit & Tech Upgrade' },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setSchemeFilter(pill.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    schemeFilter === pill.key
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {filteredSchemes.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                {isLoadingSchemes
                  ? 'Evaluating indicative scheme rules...'
                  : 'No schemes matched the current filter. Complete your Factory Profile to refine matches.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                {filteredSchemes.map((scheme) => (
                  <div
                    key={scheme.id}
                    className="p-4 sm:p-5 rounded-2xl bg-slate-50/50 border border-slate-200/80 hover:border-emerald-300 transition-all flex flex-col justify-between gap-3 h-full"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono uppercase font-semibold text-emerald-700">
                            {scheme.category.replace('_', ' ')} · {scheme.agency}
                          </span>
                          <h4 className="text-sm font-bold text-slate-900 mt-0.5">{scheme.name}</h4>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-white text-emerald-800 border border-emerald-200 text-[10px] font-mono font-bold shrink-0">
                          {scheme.matchScore}% rules
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 leading-relaxed">{scheme.whyItFits}</p>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        <strong className="text-slate-700">Overview:</strong> {scheme.what_it_gives}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedSchemeDocs(scheme)}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px] flex items-center space-x-1 cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5 text-slate-500" />
                        <span>Checklist ({scheme.documents_needed.length})</span>
                      </button>
                      <a
                        href={scheme.official_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] flex items-center space-x-1"
                      >
                        <span>Official Portal</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {schemeData && schemeData.lockedSchemes && schemeData.lockedSchemes.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowLockedSchemes((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer py-1"
                >
                  <span>Schemes Missing Profile Criteria ({schemeData.lockedSchemes.length})</span>
                  {showLockedSchemes ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showLockedSchemes && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 mt-2 text-xs">
                    {schemeData.lockedSchemes.map((s) => (
                      <div key={s.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800">{s.name}</span>
                          <a href={s.official_url} target="_blank" rel="noreferrer" className="text-[10px] text-sky-700 font-semibold hover:underline shrink-0">
                            Source ↗
                          </a>
                        </div>
                        <ul className="list-disc pl-4 text-[11px] text-slate-600">
                          {s.missingRequirements.map((req, idx) => (
                            <li key={idx}>{req}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <p className="text-[10px] text-slate-500 border-t border-slate-100 pt-2">
              {schemeData?.verifiedDisclaimer ||
                'Indicative rule-based screening only. Confirm current eligibility criteria, documents, and rates directly on official portals.'}
            </p>
          </section>

          {/* ROW 5: CBAM Regulatory Guidance */}
          {renderCbamSection()}
        </div>
      )}

      {/* Documents Checklist Modal */}
      {selectedSchemeDocs &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs animate-fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedSchemeDocs(null);
            }}
            role="dialog"
            aria-modal="true"
          >
            <div className="relative w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 space-y-4">
              <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[10px] font-mono font-bold text-emerald-700 uppercase">
                    Indicative Documents Checklist
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">{selectedSchemeDocs.name}</h3>
                  <p className="text-xs text-slate-500">{selectedSchemeDocs.agency}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSchemeDocs(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {selectedSchemeDocs.documents_needed.map((doc, idx) => {
                  const isChecked = Boolean(checkedDocs[`${selectedSchemeDocs.id}-${idx}`]);
                  return (
                    <div
                      key={idx}
                      onClick={() => toggleDocCheck(`${selectedSchemeDocs.id}-${idx}`)}
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start space-x-2.5 text-xs ${
                        isChecked
                          ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <span className={isChecked ? 'line-through text-slate-500' : 'font-medium'}>{doc}</span>
                    </div>
                  );
                })}
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400">Confirm latest annexures on the official portal.</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSchemeDocs(null)}
                    className="px-3.5 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer"
                  >
                    Close
                  </button>
                  <a
                    href={selectedSchemeDocs.official_url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs inline-flex items-center space-x-1"
                  >
                    <span>Official Portal</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* PRINT / PDF REPORT — Role-Aware (Operators export ONLY authorized CBAM guidance) */}
      <div className="hidden print:block space-y-5 text-black bg-white p-6">
        <div className="border-b-2 border-black pb-3 flex justify-between items-end">
          <div>
            <h1 className="text-xl font-black uppercase tracking-wide">
              {isSenior
                ? 'SUVIDHA Sustainability & Emissions Summary'
                : 'SUVIDHA EU Export & Carbon Reporting Guidance'}
            </h1>
            <p className="text-xs text-gray-700 mt-1">
              {factoryProfile?.name || 'Factory workspace'}
              {isSenior && factoryProfile?.udyam_number
                ? ` · UDYAM: ${factoryProfile.udyam_number} (format validated only)`
                : ''}
            </p>
            <p className="text-[11px] text-gray-600">
              Generated {new Date().toLocaleDateString('en-IN')} · Indicative summary, not certified compliance.
            </p>
          </div>
          {isSenior && (
            <div className="text-right font-mono">
              <div className="text-2xl font-black">{activeScore !== null ? `${activeScore} / 100` : 'N/A'}</div>
              <div className="text-[10px] uppercase font-bold">Indicative ESG Index</div>
            </div>
          )}
        </div>

        {isSenior && (
          <>
            <div className="grid grid-cols-4 gap-3 border border-black p-3 text-xs font-mono">
              <div>
                <strong>Scope 2 ({scope2SourceType === 'measured_bill' ? 'Bill' : 'Est.'}):</strong>{' '}
                {scope2MonthlyTons !== null ? `${scope2MonthlyTons} tCO₂e` : 'N/A'}
              </div>
              <div>
                <strong>Annualized Proj.:</strong>{' '}
                {scope2AnnualProjectionTons !== null ? `${scope2AnnualProjectionTons} tCO₂e/yr` : 'N/A'}
              </div>
              <div>
                <strong>Est. CO₂ Avoided:</strong>{' '}
                {estimatedCo2AvoidedKg !== null ? `${estimatedCo2AvoidedKg} kg` : 'N/A'}
              </div>
              <div>
                <strong>Grid Factor:</strong> {gridFactor} kg/kWh
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <h3 className="font-bold uppercase text-sm border-b border-gray-400 pb-1">
                1. Utility &amp; Job Energy Summary
              </h3>
              <p>
                Confirmed Utility Bill (Measured):{' '}
                {latestMetric
                  ? `${latestMetric.periodLabel} · ${Number(latestMetric.kwhConsumed).toLocaleString()} kWh · Effective tariff ₹${latestMetric.effectiveTariffInr ?? 'N/A'}/kWh · PF ${latestMetric.powerFactor ?? 'N/A'} · Peak Demand ${latestMetric.peakDemandKva ?? 'N/A'} kVA`
                  : 'Not available (no confirmed utility bill)'}
              </p>
              <p>
                Marketplace Job Records (Estimated Energy — not sub-metered): {totalJobsCount} active jobs ·{' '}
                {totalBookedHours} booked hrs · {totalEnergyKwh.toLocaleString()} kWh (est.) · Linked savings (est.):{' '}
                {hasLinkedSavings ? `${totalKwhSaved} kWh (₹${totalCostSavedInr.toLocaleString()})` : 'N/A'}.
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <h3 className="font-bold uppercase text-sm border-b border-gray-400 pb-1">
                2. Rule-Based Recommendations
              </h3>
              {recommendations.length > 0 ? (
                <ul className="list-disc pl-5 space-y-1">
                  {recommendations.map((rec) => (
                    <li key={rec.id}>
                      <strong>{rec.title}:</strong> {rec.basis} — {rec.action}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Not available until at least one electricity bill is confirmed.</p>
              )}
            </div>

            <div className="space-y-1.5 text-xs">
              <h3 className="font-bold uppercase text-sm border-b border-gray-400 pb-1">
                3. Indicative Scheme References (Verify on Official Portals)
              </h3>
              {(schemeData?.matchedSchemes || []).length === 0 ? (
                <p>No indicative scheme matches available.</p>
              ) : (
                <div className="space-y-2">
                  {(schemeData?.matchedSchemes || []).map((s) => (
                    <div key={s.id} className="border border-gray-300 p-2 rounded text-[11px] space-y-0.5">
                      <div className="flex justify-between font-bold">
                        <span>{s.name} ({s.agency})</span>
                        <span>{s.matchScore}% rules</span>
                      </div>
                      <p>{s.whyItFits}</p>
                      <p className="text-[10px] text-gray-600">Official portal: {s.official_url}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        <div className="space-y-1.5 text-xs pt-2 border-t border-gray-400">
          <h3 className="font-bold uppercase text-sm">
            {isSenior ? '4. EU Export & Carbon Reporting Guidance' : '1. EU Export & Carbon Reporting Guidance'}
          </h3>
          <p>
            <strong>Status:</strong> {cbamData?.badge || 'Unavailable'} | <strong>Sector:</strong>{' '}
            {cbamData?.sector || 'Not configured'} | <strong>EU Exports Flag:</strong>{' '}
            {cbamData?.exports_to_eu === true ? 'Yes' : cbamData?.exports_to_eu === false ? 'No' : 'Not configured'}
          </p>
          <p>{cbamData?.buyerRequirementsSummary || ''}</p>
          <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
            {(cbamData?.checklist || []).map((item) => (
              <li key={item.id}>
                <strong>{item.title}:</strong>{' '}
                {item.recordAvailable
                  ? 'Records available'
                  : item.capabilityImplemented
                  ? 'Supported (no factory records yet)'
                  : 'Not implemented'}
              </li>
            ))}
          </ul>
          <p className="text-[10px] text-gray-600 pt-1">
            {cbamData?.disclaimer ||
              'Indicative guidance only, not legal advice. Verify current Regulation (EU) 2023/956 requirements.'}
          </p>
        </div>
      </div>
    </div>
  );
};
