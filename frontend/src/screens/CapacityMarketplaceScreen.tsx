import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Layers, 
  Sparkles, 
  MapPin, 
  Clock, 
  Zap, 
  CheckCircle2, 
  X, 
  Info, 
  Filter,
  Calculator,
  Leaf,
  ShieldCheck,
  ChevronRight,
  TrendingDown,
  BookOpen,
  Star,
  AlertTriangle,
  ArrowRight,
  DollarSign,
  RefreshCw,
  Check,
  MessageSquare,
  Award,
  CreditCard,
  Play,
  CheckCircle,
  ExternalLink
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { 
  MachineListing, 
  StructuredGuide, 
  JobRecord, 
  QuoteEstimate, 
  JobStatus 
} from '../types';
import { 
  getMachineRates, 
  getMachineListings,
  createMachineListing,
  updateMachineListing,
  deleteMachineListing,
  addMachineAvailability,
  deleteMachineAvailability,
  createJob, 
  getGuides, 
  getAllJobs, 
  estimateJobQuote, 
  updateJobStatus, 
  payJobEscrow, 
  releaseJobEscrow, 
  submitJobReview,
  ApiError,
} from '../utils/api';

interface CapacityMarketplaceScreenProps {
  onNavigate?: (screen: string) => void;
  currentRole?: 'senior' | 'operator';
}

const STAGES: { status: JobStatus; label: string; step: number }[] = [
  { status: 'Requested', label: '1. Requested', step: 1 },
  { status: 'Accepted', label: '2. Accepted', step: 2 },
  { status: 'In Progress', label: '3. In Progress', step: 3 },
  { status: 'Completed', label: '4. Completed', step: 4 },
  { status: 'Payment Released', label: '5. Payment Released', step: 5 },
];

export const CapacityMarketplaceScreen: React.FC<CapacityMarketplaceScreenProps> = ({ 
  onNavigate, 
  currentRole = 'senior' 
}) => {
  // Screen views: Catalog | Quote Estimator | Active Jobs Tracker
  const [activeTab, setActiveTab] = useState<'catalog' | 'quote' | 'jobs'>('catalog');

  useEffect(() => {
    if (currentRole === 'operator' && activeTab !== 'catalog') {
      setActiveTab('catalog');
    }
  }, [currentRole, activeTab]);

  // Booking Modal State
  const [selectedMachine, setSelectedMachine] = useState<MachineListing | null>(null);
  const [bookingHours, setBookingHours] = useState<number>(8);
  const [customKwhPerHour, setCustomKwhPerHour] = useState<number>(18.0);
  const [customHourlyRate, setCustomHourlyRate] = useState<number>(850);
  const [customTariff, setCustomTariff] = useState<number>(8.50);
  const [selectedGuideId, setSelectedGuideId] = useState<string>('');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [gridEmissionFactor, setGridEmissionFactor] = useState<number>(0.716);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [createdJobData, setCreatedJobData] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [guides, setGuides] = useState<StructuredGuide[]>([]);
  const [rateTable, setRateTable] = useState<Record<string, { kwh_per_hour: number; machine_hour_rate: number }>>({});

  // Active Jobs & Timeline State
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [isLoadingJobs, setIsLoadingJobs] = useState<boolean>(false);

  // Quote Estimator State
  const [quoteListingId, setQuoteListingId] = useState<string>('');
  const [quoteMachineType, setQuoteMachineType] = useState<string>('5-Axis VMC Milling');
  const [quoteHours, setQuoteHours] = useState<number>(12);
  const [quoteMaterial, setQuoteMaterial] = useState<string>('Aluminum 6061');
  const [quoteQuantity, setQuoteQuantity] = useState<number>(50);
  const [quoteUrgency, setQuoteUrgency] = useState<'standard' | 'rush' | 'emergency'>('standard');
  const [isEstimating, setIsEstimating] = useState<boolean>(false);
  const [quoteResult, setQuoteResult] = useState<QuoteEstimate | null>(null);

  // Escrow UPI Modal State
  const [escrowJob, setEscrowJob] = useState<JobRecord | null>(null);
  const [upiVpa, setUpiVpa] = useState<string>('');
  const [isEscrowPaying, setIsEscrowPaying] = useState<boolean>(false);
  const [escrowSuccessMsg, setEscrowSuccessMsg] = useState<string>('');
  const [actionErrorMsg, setActionErrorMsg] = useState<string>('');

  // Rating & Review Modal State
  const [reviewJob, setReviewJob] = useState<JobRecord | null>(null);
  const [reviewRating, setReviewRating] = useState({ quality: 5, timeliness: 5, communication: 5 });
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewerName, setReviewerName] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);

  // Machine listings come from PostgreSQL (own factory + other factories' explicitly published listings)
  const [machines, setMachines] = useState<any[]>([]);
  const [isLoadingMachines, setIsLoadingMachines] = useState<boolean>(false);
  const [showAddListingModal, setShowAddListingModal] = useState<boolean>(false);
  const [editingListing, setEditingListing] = useState<any | null>(null);
  const [availabilityListing, setAvailabilityListing] = useState<any | null>(null);
  const [newSlotStart, setNewSlotStart] = useState<string>('');
  const [newSlotEnd, setNewSlotEnd] = useState<string>('');
  const [isSavingSlot, setIsSavingSlot] = useState<boolean>(false);
  const [isSavingListing, setIsSavingListing] = useState<boolean>(false);
  const [newListing, setNewListing] = useState({
    machineType: 'CNC Turning Center',
    model: '',
    location: '',
    hourlyRateInr: 500,
    powerRatingKw: 12,
    operatorIncluded: false,
    isPublished: false,
  });

  const refreshListings = async () => {
    setIsLoadingMachines(true);
    try {
      const data = await getMachineListings();
      setMachines(Array.isArray(data?.listings) ? data.listings : []);
    } catch (err: any) {
      console.warn('Could not load machine listings:', err);
      setActionErrorMsg(`Could not load machine listings: ${err.message || 'API error'}`);
    } finally {
      setIsLoadingMachines(false);
    }
  };

  // Load machine benchmark rates, senior guides, and active jobs
  const refreshJobs = async () => {
    if (currentRole !== 'senior') {
      setJobs([]);
      return;
    }
    setIsLoadingJobs(true);
    try {
      const data = await getAllJobs();
      if (data?.jobs && Array.isArray(data.jobs)) {
        setJobs(data.jobs);
      }
    } catch (err: any) {
      if (!(err instanceof ApiError && err.status === 403)) {
        console.warn('Could not load jobs:', err);
      }
    } finally {
      setIsLoadingJobs(false);
    }
  };

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListing.model.trim()) {
      setActionErrorMsg('Machine model name is required.');
      return;
    }
    setIsSavingListing(true);
    setActionErrorMsg('');
    try {
      await createMachineListing({
        machineType: newListing.machineType,
        model: newListing.model.trim(),
        location: newListing.location.trim() || undefined,
        hourlyRateInr: Number(newListing.hourlyRateInr),
        powerRatingKw: Number(newListing.powerRatingKw),
        operatorIncluded: newListing.operatorIncluded,
        isPublished: newListing.isPublished,
      });
      setShowAddListingModal(false);
      setNewListing({
        machineType: 'CNC Turning Center',
        model: '',
        location: '',
        hourlyRateInr: 500,
        powerRatingKw: 12,
        operatorIncluded: false,
        isPublished: false,
      });
      await refreshListings();
    } catch (err: any) {
      setActionErrorMsg(`Failed to create listing: ${err.message || 'API error'}`);
    } finally {
      setIsSavingListing(false);
    }
  };

  const handleTogglePublish = async (m: any) => {
    setActionErrorMsg('');
    try {
      await updateMachineListing(m.id, { isPublished: !m.isPublished });
      await refreshListings();
    } catch (err: any) {
      setActionErrorMsg(`Failed to update listing visibility: ${err.message || 'API error'}`);
    }
  };

  const handleDeleteListing = async (id: string) => {
    setActionErrorMsg('');
    try {
      await deleteMachineListing(id);
      await refreshListings();
    } catch (err: any) {
      setActionErrorMsg(`Failed to delete listing: ${err.message || 'API error'}`);
    }
  };

  const handleToggleAvailabilityStatus = async (m: any) => {
    setActionErrorMsg('');
    try {
      const nextStatus = m.status === 'booked' ? 'available' : 'booked';
      await updateMachineListing(m.id, { status: nextStatus });
      await refreshListings();
    } catch (err: any) {
      setActionErrorMsg(`Failed to update availability status: ${err.message || 'API error'}`);
    }
  };

  const handleSaveEditedListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingListing) return;
    setIsSavingListing(true);
    setActionErrorMsg('');
    try {
      await updateMachineListing(editingListing.id, {
        model: editingListing.model,
        location: editingListing.location,
        hourlyRateInr: Number(editingListing.hourlyRateInr),
        powerRatingKw: Number(editingListing.powerRatingKw),
        operatorIncluded: Boolean(editingListing.operatorIncluded),
        isPublished: Boolean(editingListing.isPublished),
        status: editingListing.status === 'booked' ? 'booked' : 'available',
      });
      setEditingListing(null);
      await refreshListings();
    } catch (err: any) {
      setActionErrorMsg(`Failed to update listing: ${err.message || 'API error'}`);
    } finally {
      setIsSavingListing(false);
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!availabilityListing || !newSlotStart || !newSlotEnd) {
      setActionErrorMsg('Select both start and end times for the availability window.');
      return;
    }
    setIsSavingSlot(true);
    setActionErrorMsg('');
    try {
      await addMachineAvailability(availabilityListing.id, {
        slotStart: new Date(newSlotStart).toISOString(),
        slotEnd: new Date(newSlotEnd).toISOString(),
      });
      setNewSlotStart('');
      setNewSlotEnd('');
      await refreshListings();
      const refreshed = await getMachineListings();
      const updated = (refreshed.listings || []).find((l: any) => l.id === availabilityListing.id);
      setAvailabilityListing(updated || null);
    } catch (err: any) {
      setActionErrorMsg(`Failed to add slot: ${err.message || 'API error'}`);
    } finally {
      setIsSavingSlot(false);
    }
  };

  const handleDeleteSlot = async (listingId: string, slotId: string) => {
    setActionErrorMsg('');
    try {
      await deleteMachineAvailability(listingId, slotId);
      await refreshListings();
      const refreshed = await getMachineListings();
      const updated = (refreshed.listings || []).find((l: any) => l.id === listingId);
      setAvailabilityListing(updated || null);
    } catch (err: any) {
      setActionErrorMsg(`Failed to remove slot: ${err.message || 'API error'}`);
    }
  };

  useEffect(() => {
    getMachineRates()
      .then((data) => {
        if (data?.rates) setRateTable(data.rates);
        if (data?.defaultTariff) setCustomTariff(data.defaultTariff);
        if (Number.isFinite(Number(data?.gridEmissionFactor))) setGridEmissionFactor(Number(data.gridEmissionFactor));
      })
      .catch((err) => console.warn('Could not load rates:', err));

    getGuides()
      .then((data) => {
        const list = Array.isArray(data?.guides) ? data.guides : [];
        setGuides(list.filter((g) => g.status === 'verified'));
      })
      .catch((err) => console.warn('Could not load guides:', err));

    refreshListings();
    refreshJobs();
  }, [currentRole]);

  // When selectedMachine changes, initialize with actual listing rates
  useEffect(() => {
    if (selectedMachine) {
      const benchmark = rateTable[selectedMachine.machineType];
      setCustomKwhPerHour(selectedMachine.powerRatingKw || benchmark?.kwh_per_hour || 15.0);
      setCustomHourlyRate(selectedMachine.hourlyRateInr || benchmark?.machine_hour_rate || 500);
      setBookingHours(8);
      setSelectedGuideId('');
      setSelectedSlotId(selectedMachine.availabilities?.[0]?.id || '');
      setBookingConfirmed(false);
      setCreatedJobData(null);
    }
  }, [selectedMachine, rateTable]);

  const filteredMachines = machines.filter((m) => {
    if (activeFilter === 'cnc') return m.machineType.includes('CNC') || m.machineType.includes('VMC');
    if (activeFilter === 'press') return m.machineType.includes('Press');
    if (activeFilter === 'laser') return m.machineType.includes('Laser') || m.machineType.includes('EDM');
    if (activeFilter === 'molding') return m.machineType.includes('Injection');
    if (activeFilter === 'boiler') return m.machineType.includes('Boiler');
    return true;
  });

  // Calculate live Job Costing Step 0 values
  const energyKwh = Number((bookingHours * customKwhPerHour).toFixed(2));
  const energyCostInr = Number((energyKwh * customTariff).toFixed(2));
  const machineCostInr = Number((bookingHours * customHourlyRate).toFixed(2));
  const totalCostInr = Number((machineCostInr + energyCostInr).toFixed(2));
  const co2Kg = Number((energyKwh * gridEmissionFactor).toFixed(2));

  // Selected guide efficiency calculation
  const linkedGuide = guides.find((g) => g.id === selectedGuideId);
  const efficiencySavingsPct = linkedGuide?.efficiency_savings_pct || 0;
  const kwhSaved = efficiencySavingsPct > 0 ? Number((energyKwh * (efficiencySavingsPct / 100)).toFixed(2)) : 0;
  const costSavedInr = kwhSaved > 0 ? Number((kwhSaved * customTariff).toFixed(2)) : 0;

  const handleConfirmBooking = async () => {
    if (!selectedMachine) return;
    setIsSubmitting(true);

    try {
      const jobPayload = {
        machine_id: selectedMachine.id,
        machine_type: selectedMachine.machineType,
        booked_hours: bookingHours,
        kwh_per_hour: customKwhPerHour,
        tariff_per_kwh: customTariff,
        machine_hour_rate: customHourlyRate,
        availability_id: selectedSlotId || undefined,
        procedure_id: linkedGuide?.id,
        procedure_task: linkedGuide?.task,
        efficiency_savings_pct: efficiencySavingsPct > 0 ? efficiencySavingsPct : undefined,
        source: 'booking' as const,
      };

      const res = await createJob(jobPayload);
      const savedJob = res.job || jobPayload;
      setCreatedJobData(savedJob);
      setBookingConfirmed(true);
      await refreshJobs();

      confetti({
        particleCount: 70,
        spread: 80,
        origin: { y: 0.6 },
      });
    } catch (err: any) {
      console.error('Booking failed:', err);
      setActionErrorMsg(`Booking failed: ${err.message || 'Unable to reach backend API.'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Quote Calculation
  const handleCalculateQuote = async () => {
    setIsEstimating(true);
    setActionErrorMsg('');
    try {
      const res = await estimateJobQuote({
        machine_listing_id: quoteListingId || undefined,
        machine_type: quoteMachineType,
        booked_hours: quoteHours,
        material: quoteMaterial,
        quantity: quoteQuantity,
        urgency: quoteUrgency,
      });
      if (res?.quote) {
        setQuoteResult(res.quote);
      } else {
        throw new Error('Backend returned an empty quote estimate.');
      }
    } catch (err: any) {
      console.error('Estimate quote failed:', err);
      setQuoteResult(null);
      setActionErrorMsg(`Quote estimation failed: ${err.message || 'Unable to reach backend API.'}`);
    } finally {
      setIsEstimating(false);
    }
  };

  // Handle Status Update
  const handleTransitionStatus = async (jobId: string, nextStatus: JobStatus) => {
    setActionErrorMsg('');
    try {
      await updateJobStatus(jobId, nextStatus);
      await refreshJobs();
    } catch (err: any) {
      console.error('Failed to update status:', err);
      setActionErrorMsg(`Status update failed: ${err.message || 'Unable to reach backend API.'}`);
    }
  };

  // Handle Escrow Payment (Simulated UPI)
  const handlePayEscrow = async () => {
    if (!escrowJob) return;
    if (!upiVpa.trim()) {
      setActionErrorMsg('Please enter a valid UPI VPA before submitting simulated escrow.');
      return;
    }
    setIsEscrowPaying(true);
    setActionErrorMsg('');
    try {
      await payJobEscrow(escrowJob.id, upiVpa.trim());
      setEscrowSuccessMsg(`Payment of ₹${(escrowJob.escrow?.amount_inr || escrowJob.total_cost).toLocaleString()} held in simulated escrow.`);
      confetti({ particleCount: 50, spread: 60 });
      await refreshJobs();
      setTimeout(() => {
        setEscrowJob(null);
        setEscrowSuccessMsg('');
      }, 1400);
    } catch (err: any) {
      console.error('Escrow pay failed:', err);
      setActionErrorMsg(`Escrow payment failed: ${err.message || 'Unable to reach backend API.'}`);
    } finally {
      setIsEscrowPaying(false);
    }
  };

  // Handle Escrow Release
  const handleReleaseEscrow = async (jobId: string) => {
    setActionErrorMsg('');
    try {
      await releaseJobEscrow(jobId);
      await refreshJobs();
      confetti({ particleCount: 60, spread: 70 });
    } catch (err: any) {
      console.error('Escrow release failed:', err);
      setActionErrorMsg(`Escrow release failed: ${err.message || 'Unable to reach backend API.'}`);
    }
  };

  // Handle Review Submission
  const handleSubmitReview = async () => {
    if (!reviewJob) return;
    setIsSubmittingReview(true);
    setActionErrorMsg('');
    try {
      await submitJobReview(reviewJob.id, {
        quality: reviewRating.quality,
        timeliness: reviewRating.timeliness,
        communication: reviewRating.communication,
        comment: reviewComment.trim(),
        reviewer_name: reviewerName.trim() || undefined,
      });
      await refreshJobs();
      confetti({ particleCount: 50, spread: 60 });
      setReviewJob(null);
      setReviewComment('');
    } catch (err: any) {
      console.error('Review submission failed:', err);
      setActionErrorMsg(`Review submission failed: ${err.message || 'Unable to reach backend API.'}`);
    } finally {
      setIsSubmittingReview(false);
    }
  };

  // Lock scroll when modal is open
  useEffect(() => {
    if (selectedMachine || escrowJob || reviewJob) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setSelectedMachine(null);
          setEscrowJob(null);
          setReviewJob(null);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [selectedMachine, escrowJob, reviewJob]);

  // Helper to validate UDYAM regex
  const isUdyamValid = (udyam?: string) => /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(udyam || '');

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
      
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
        <div>
          <div className="flex items-center space-x-2 text-sky-700 font-mono text-[11px] uppercase tracking-wider font-bold">
            <Layers className="w-4 h-4 text-sky-600" />
            <span>Capacity Marketplace</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
            Shared Regional Machine Capacity
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Book idle CNC, VMC, press, and laser capacity across participating factories with real-rate quotes, availability scheduling, and simulated escrow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center space-x-2 text-xs text-sky-900 font-semibold tabular-nums">
            <Sparkles className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span>{machines.length} {machines.length === 1 ? 'Listing' : 'Listings'}</span>
          </div>
          {currentRole === 'senior' && (
            <button
              onClick={() => setShowAddListingModal(true)}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm shadow-sky-600/20 cursor-pointer transition-all btn-scale"
            >
              + List Machine
            </button>
          )}
        </div>
      </div>

      {/* Main Navigation Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('catalog')}
            className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
              activeTab === 'catalog'
                ? 'bg-white text-sky-700 shadow-sm'
                : 'text-slate-600 hover:text-gray-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Machine Catalog & Capacity</span>
          </button>

          {currentRole === 'senior' && (
            <>
              <button
                onClick={() => setActiveTab('quote')}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
                  activeTab === 'quote'
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-slate-600 hover:text-gray-900'
                }`}
              >
                <Calculator className="w-4 h-4 text-sky-600" />
                <span>Instant Quote Estimator</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('jobs');
                  refreshJobs();
                }}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
                  activeTab === 'jobs'
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-slate-600 hover:text-gray-900'
                }`}
              >
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Active Jobs & Status Tracker</span>
                <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-extrabold font-mono">
                  {jobs.length}
                </span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center space-x-3 text-xs text-slate-500 font-mono">
          <span className="inline-flex items-center space-x-1" title="UDYAM syntax validation only — not official government registration verification">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>UDYAM Format Check</span>
          </span>
          <span>•</span>
          <span className="inline-flex items-center space-x-1">
            <CreditCard className="w-3.5 h-3.5 text-sky-600" />
            <span>Simulated Escrow</span>
          </span>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: MACHINE CATALOG & BOOKING                                          */}
      {/* ========================================================================= */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 flex items-center space-x-1 mr-2">
                <Filter className="w-3.5 h-3.5" />
                <span>Category:</span>
              </span>
              {[
                { key: 'all', label: 'All Machines' },
                { key: 'cnc', label: 'CNC & 5-Axis VMC' },
                { key: 'press', label: 'Hydraulic Presses' },
                { key: 'laser', label: 'Fiber Laser & EDM' },
                { key: 'molding', label: 'Injection Molding' },
                { key: 'boiler', label: 'Steam Utilities' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveFilter(tab.key)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    activeFilter === tab.key
                      ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-gray-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className="text-xs text-slate-500 font-mono">
              Showing {filteredMachines.length} listings
            </span>
          </div>

          {actionErrorMsg && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{actionErrorMsg}</span>
              </div>
              <button onClick={() => setActionErrorMsg('')} className="text-rose-600 hover:text-rose-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Machine Listings Grid or Clean Empty State */}
          {isLoadingMachines ? (
            <div className="p-10 rounded-3xl bg-white border border-slate-200 text-center text-xs text-slate-500">
              Loading machine listings...
            </div>
          ) : filteredMachines.length === 0 ? (
            <div className="p-12 rounded-3xl bg-white border-2 border-dashed border-slate-200 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center mx-auto">
                <Layers className="w-7 h-7 text-sky-600" />
              </div>
              <h3 className="text-base font-bold text-gray-900">No Machine Listings Available</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                No listings are registered in your factory or published by peer factories yet.
                {currentRole === 'senior' ? ' Use "+ List Machine" above to add your idle machine capacity, or run benchmark estimates in the Instant Quote Estimator tab.' : ' Published listings from verified factories will appear here.'}
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
            {filteredMachines.map((m) => (
              <div
                key={m.id}
                className="card-lift p-5 rounded-2xl bg-white border border-slate-200/80 hover:border-sky-300 transition-all flex flex-col justify-between space-y-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] h-full"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
                        {m.machineType}
                      </span>
                      <h3 className="text-base font-bold text-gray-900 mt-1 line-clamp-1">
                        {m.model}
                      </h3>
                      <p className="text-xs text-slate-600 font-medium">{m.factoryName}</p>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${
                      m.isPublished
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}>
                      {m.isPublished ? 'Published' : 'Private Draft'}
                    </span>
                  </div>

                  {/* UDYAM Registration Format Check Badge */}
                  {m.udyamNumber && (
                    <div 
                      className="flex items-center justify-between text-[11px] text-emerald-800 bg-emerald-50/90 px-3 py-1.5 rounded-xl border border-emerald-200 my-2"
                      title="Format check only — verify on udyamregistration.gov.in"
                    >
                      <div className="flex items-center space-x-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="font-mono font-bold">{m.udyamNumber}</span>
                      </div>
                      <span className="text-[9px] text-emerald-700 font-semibold uppercase tracking-wider">
                        {isUdyamValid(m.udyamNumber) ? 'Format OK' : 'Unverified'}
                      </span>
                    </div>
                  )}

                  {/* Real Ratings & Completed Jobs Bar (zero fabricated defaults) */}
                  <div className="flex items-center justify-between text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100 my-2">
                    <div className="flex items-center space-x-1">
                      <Star className="w-3.5 h-3.5 text-amber-500" />
                      {m.avgRating !== null && m.avgRating !== undefined ? (
                        <>
                          <span className="font-bold text-slate-900">{m.avgRating}</span>
                          <span className="text-slate-400">({m.totalReviews} {m.totalReviews === 1 ? 'review' : 'reviews'})</span>
                        </>
                      ) : (
                        <span className="text-slate-400">No reviews yet</span>
                      )}
                    </div>
                    <div className="text-slate-500 font-mono text-[10px]">
                      {m.completedJobs || 0} completed
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1 text-xs text-slate-600">
                    <div className="flex items-center space-x-1.5 text-slate-500">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{m.location}</span>
                    </div>
                    <div className="flex items-center space-x-1.5 text-slate-700">
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="font-medium text-slate-800">{m.availableSlot}</span>
                    </div>
                    <div className="flex items-center space-x-1.5 text-slate-500">
                      <Zap className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>{m.powerRatingKw} kW connected load</span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-100 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-lg font-black text-gray-900 font-mono">
                        ₹{m.hourlyRateInr}
                      </span>
                      <span className="text-xs text-slate-500"> / hr</span>
                      {m.operatorIncluded && (
                        <span className="block text-[10px] text-emerald-600 font-semibold">
                          ✓ Operator Included
                        </span>
                      )}
                    </div>

                    {currentRole === 'operator' ? (
                      <span className="px-3.5 py-1.5 rounded-full bg-slate-100 text-slate-500 font-bold text-xs border border-slate-200">
                        Catalog View Only
                      </span>
                    ) : (
                      <button
                        disabled={m.status === 'booked'}
                        onClick={() => setSelectedMachine(m)}
                        className="px-5 py-2 rounded-full bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold text-xs shadow-sm transition-all duration-300 ease-in-out cursor-pointer btn-scale"
                      >
                        {m.status === 'booked' ? 'Booked' : 'Book Hours'}
                      </button>
                    )}
                  </div>

                  {currentRole === 'senior' && m.isOwnListing && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                      <div className="flex items-center space-x-3">
                        <button
                          onClick={() => handleTogglePublish(m)}
                          className="font-bold text-sky-700 hover:text-sky-900 cursor-pointer"
                        >
                          {m.isPublished ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          onClick={() => handleToggleAvailabilityStatus(m)}
                          className="font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          {m.status === 'booked' ? 'Mark Available' : 'Mark Booked'}
                        </button>
                        <button
                          onClick={() => setEditingListing({ ...m })}
                          className="font-semibold text-amber-700 hover:text-amber-900 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => setAvailabilityListing(m)}
                          className="font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                        >
                          Slots ({m.availabilities?.length || 0})
                        </button>
                      </div>
                      <button
                        onClick={() => handleDeleteListing(m.id)}
                        className="font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: INSTANT QUOTE ESTIMATOR                                           */}
      {/* ========================================================================= */}
      {activeTab === 'quote' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Inputs Form */}
          <div className="lg:col-span-6 p-6 rounded-3xl bg-white border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center space-x-2">
                <Calculator className="w-5 h-5 text-sky-600" />
                <h3 className="text-lg font-bold text-gray-900">Industrial Job Cost & Quote Estimator</h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                Estimates Only
              </span>
            </div>

            <p className="text-xs text-slate-600">
              Calculate projected job pricing including machine cycle time, energy power draw, material surcharge, and lead-time urgency.
            </p>

            <div className="space-y-4 text-xs">
              {/* Optional Specific Listing Selection (uses real hourlyRateInr & powerRatingKw) */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Specific Machine Listing (Optional)</label>
                <select
                  value={quoteListingId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setQuoteListingId(id);
                    const found = machines.find((m) => m.id === id);
                    if (found) setQuoteMachineType(found.machineType);
                  }}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-800"
                >
                  <option value="">-- Category Benchmark Rate (No Specific Listing) --</option>
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.model} — {m.factoryName} (₹{m.hourlyRateInr}/hr · {m.powerRatingKw} kW)
                    </option>
                  ))}
                </select>
              </div>

              {/* Machine Selection */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Target Machine Type</label>
                <select
                  value={quoteMachineType}
                  disabled={Boolean(quoteListingId)}
                  onChange={(e) => setQuoteMachineType(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 font-medium text-slate-800"
                >
                  <option value="CNC Turning Center">CNC Turning Center (Ace Micromatic / LMW)</option>
                  <option value="5-Axis VMC Milling">5-Axis VMC Milling (BFW Agni / Jyoti)</option>
                  <option value="100T Hydraulic Forming Press">100T Hydraulic Forming Press (Rexroth / Godrej)</option>
                  <option value="4kW Fiber Laser Sheet Cutter">4kW Fiber Laser Sheet Cutter (Bystronic / Amada)</option>
                  <option value="Plastic Injection Molding">Plastic Injection Molding (Windsor / Battenfeld)</option>
                  <option value="Industrial Steam Boiler">Industrial Steam Boiler (Thermax 2.5 TPH)</option>
                </select>
              </div>

              {/* Booked Hours Slider */}
              <div>
                <div className="flex justify-between font-bold text-slate-700 mb-1">
                  <span>Required Machine Hours:</span>
                  <span className="text-sky-700 font-mono">{quoteHours} Hours</span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="48"
                  step="2"
                  value={quoteHours}
                  onChange={(e) => setQuoteHours(Number(e.target.value))}
                  className="w-full accent-sky-600 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-500 font-mono mt-0.5">
                  <span>2 hrs</span>
                  <span>16 hrs (2 Shifts)</span>
                  <span>48 hrs (Batch Run)</span>
                </div>
              </div>

              {/* Raw Material & Quantity */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Raw Material</label>
                  <select
                    value={quoteMaterial}
                    onChange={(e) => setQuoteMaterial(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-slate-800"
                  >
                    <option value="Mild Steel IS 2062">Mild Steel (IS 2062)</option>
                    <option value="Aluminum 6061">Aluminum 6061-T6</option>
                    <option value="Brass CW614N">Free Cutting Brass (CW614N)</option>
                    <option value="Stainless Steel 316">SS 316 Grade</option>
                    <option value="Delrin / POM Plastic">Engineering Delrin / POM</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Batch Quantity (Units)</label>
                  <input
                    type="number"
                    min="1"
                    value={quoteQuantity}
                    onChange={(e) => setQuoteQuantity(Math.max(1, Number(e.target.value)))}
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-mono text-slate-800"
                  />
                </div>
              </div>

              {/* Urgency Multiplier */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Production Urgency Multiplier</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'standard', label: 'Standard (1.0x)', note: '48-72h Lead' },
                    { key: 'rush', label: 'Rush (+25%)', note: '24h Priority' },
                    { key: 'emergency', label: 'Emergency (+50%)', note: 'Immediate Shift' },
                  ].map((u) => (
                    <button
                      key={u.key}
                      type="button"
                      onClick={() => setQuoteUrgency(u.key as any)}
                      className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                        quoteUrgency === u.key
                          ? 'border-sky-500 bg-sky-50/80 text-sky-900 font-bold shadow-xs'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs">{u.label}</div>
                      <div className="text-[10px] text-slate-400">{u.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleCalculateQuote}
                disabled={isEstimating}
                className="w-full py-3 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-md shadow-sky-600/20 transition-all cursor-pointer flex items-center justify-center space-x-2"
              >
                {isEstimating ? (
                  <span>Computing Quote...</span>
                ) : (
                  <>
                    <Calculator className="w-4 h-4" />
                    <span>Calculate Estimated Pricing</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Quote Result Card */}
          <div className="lg:col-span-6 space-y-6">
            {quoteResult ? (
              <div className="p-6 rounded-3xl bg-gradient-to-br from-white via-white to-sky-50/50 border border-sky-200 shadow-lg space-y-5 animate-fade-in">
                <div className="flex items-start justify-between pb-3 border-b border-sky-100">
                  <div>
                    <span className="text-[10px] font-mono uppercase font-bold text-sky-700 bg-sky-100/80 px-2.5 py-0.5 rounded-full">
                      {quoteResult.rate_source === 'listing' ? 'Actual Listing Rate' : 'Benchmark Estimate'}
                    </span>
                    <h3 className="text-xl font-black text-gray-900 mt-1">
                      ₹{quoteResult.price_range.low.toLocaleString()} – ₹{quoteResult.price_range.high.toLocaleString()}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Estimated Total for {quoteResult.booked_hours} hrs of {quoteResult.machine_type}
                    </p>
                  </div>
                  {quoteResult.per_unit_estimated_cost && (
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block font-mono">Per Unit Cost</span>
                      <span className="text-base font-extrabold text-emerald-700 font-mono">
                        ~₹{quoteResult.per_unit_estimated_cost.toLocaleString()} / pc
                      </span>
                    </div>
                  )}
                </div>

                {/* Cost Breakdown */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Base Machine Cost ({quoteResult.booked_hours} hrs):</span>
                    <span className="font-mono font-bold text-gray-900">₹{quoteResult.base_machine_cost.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Estimated Energy Power Draw ({quoteResult.estimated_kwh} kWh):</span>
                    <span className="font-mono font-bold text-gray-900">₹{quoteResult.energy_cost.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Lead-Time Urgency Multiplier ({quoteResult.urgency_multiplier}x):</span>
                    <span className="font-mono font-bold text-amber-700">
                      {quoteResult.urgency_surcharge > 0 ? `+₹${quoteResult.urgency_surcharge.toLocaleString()}` : 'Standard (0%)'}
                    </span>
                  </div>
                  <div className="flex justify-between text-gray-900 font-bold pt-2 border-t border-slate-200">
                    <span>Total Projected Job Estimate:</span>
                    <span className="font-mono text-sky-900 text-sm">₹{quoteResult.total_estimated_cost.toLocaleString()}</span>
                  </div>
                </div>

                {/* Disclaimer Banner */}
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-start space-x-2 text-[11px] text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Disclaimer:</strong> {quoteResult.disclaimer} Power tariff used: ₹{quoteResult.tariff_per_kwh ?? customTariff}/kWh.
                  </span>
                </div>

                {/* Action to Book Immediately (only when a real listing exists) */}
                <button
                  disabled={machines.length === 0}
                  onClick={() => {
                    const match =
                      (quoteResult.listing_id && machines.find((m) => m.id === quoteResult.listing_id)) ||
                      machines.find((m) => m.machineType === quoteResult.machine_type && m.status !== 'booked') ||
                      machines.find((m) => m.status !== 'booked');
                    if (!match) return;
                    setSelectedMachine(match);
                    setBookingHours(quoteResult.booked_hours);
                  }}
                  className="w-full py-3.5 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center space-x-2"
                >
                  <span>{machines.length === 0 ? 'Add or wait for a machine listing to book' : 'Book Capacity with this Quote'}</span>
                  {machines.length > 0 && <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            ) : (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center p-8 rounded-3xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-3">
                <Calculator className="w-12 h-12 text-slate-300" />
                <h4 className="text-sm font-bold text-slate-700">No Quote Computed Yet</h4>
                <p className="text-xs text-slate-500 max-w-sm">
                  Configure your machine type, required shift hours, material, and urgency parameters on the left and click "Calculate Estimated Pricing".
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: ACTIVE JOBS & STATUS TRACKER (5-STAGE TIMELINE + SIMULATED ESCROW) */}
      {/* ========================================================================= */}
      {activeTab === 'jobs' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <div>
              <h3 className="text-base font-bold text-gray-900 flex items-center space-x-2">
                <Clock className="w-4 h-4 text-sky-600" />
                <span>Job Status & Escrow Timeline Tracker</span>
              </h3>
              <p className="text-xs text-slate-500">
                Track all subcontracted jobs across the 5 verifiable lifecycle milestones with simulated UPI escrow protection.
              </p>
            </div>
            <button
              onClick={refreshJobs}
              disabled={isLoadingJobs}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center space-x-1.5 cursor-pointer shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingJobs ? 'animate-spin' : ''}`} />
              <span>Refresh Jobs</span>
            </button>
          </div>

          {jobs.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-3xl border border-gray-200 space-y-4">
              <Clock className="w-12 h-12 text-slate-300 mx-auto" />
              <h4 className="text-base font-bold text-gray-800">No Active Jobs</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                No Data Yet: No active jobs. Book available machine hours to initiate tracking and escrow protection.
              </p>
              <button
                onClick={() => setActiveTab('catalog')}
                className="px-5 py-2.5 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-sm cursor-pointer transition-colors"
              >
                Browse Machines Catalog
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {jobs.map((job) => {
                const currentStatus: JobStatus = job.status || 'Requested';
                const isCancelled = currentStatus === 'Cancelled';
                const currentStageIdx = isCancelled ? -1 : STAGES.findIndex((s) => s.status === currentStatus);
                const escrowStatus = job.escrow?.status || 'unfunded';
                const roleInJob = job.role_in_job || 'self';
                const canHostAct = roleInJob === 'host' || roleInJob === 'self';
                const canRequesterAct = roleInJob === 'requester' || roleInJob === 'self';

                return (
                  <div
                    key={job.id}
                    className={`p-6 rounded-3xl bg-white border shadow-[0_4px_16px_-2px_rgba(0,0,0,0.04)] space-y-5 transition-all ${isCancelled ? 'border-rose-200 opacity-85' : 'border-gray-100 hover:border-sky-200'}`}
                  >
                    {/* Job Card Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-sky-800 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
                            {job.id}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                            {roleInJob === 'host' ? 'Host MSME' : roleInJob === 'requester' ? 'Buyer' : 'Internal'}
                          </span>
                          {isCancelled && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-rose-100 text-rose-800 border border-rose-200">
                              Cancelled
                            </span>
                          )}
                          <span className="text-xs font-semibold text-slate-500">
                            Created: {new Date(job.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <h4 className="text-base font-bold text-gray-900 mt-1">
                          {job.machine_type} ({job.booked_hours} Hours Shift)
                        </h4>
                      </div>

                      <div className="flex items-center space-x-3">
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block font-mono">Shift Value</span>
                          <span className="text-lg font-black text-gray-900 font-mono">
                            ₹{job.total_cost?.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 5-Stage Stepper Progress Bar */}
                    <div>
                      <div className="grid grid-cols-5 gap-2 relative">
                        {STAGES.map((s, idx) => {
                          const isFinalCompleted = currentStatus === 'Payment Released';
                          const isCompleted = isFinalCompleted ? true : idx < currentStageIdx;
                          const isCurrent = !isFinalCompleted && idx === currentStageIdx;
                          return (
                            <div key={s.status} className="flex flex-col items-center text-center space-y-1.5">
                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                                  isCompleted
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : isCurrent
                                    ? 'bg-sky-600 text-white ring-4 ring-sky-100 animate-pulse'
                                    : 'bg-slate-100 text-slate-400 border border-slate-200'
                                }`}
                              >
                                {isCompleted ? <Check className="w-4 h-4" /> : s.step}
                              </div>
                              <span
                                className={`text-[11px] font-semibold ${
                                  isCurrent
                                    ? 'text-sky-700 font-bold'
                                    : isCompleted
                                    ? 'text-emerald-700'
                                    : 'text-slate-400'
                                }`}
                              >
                                {s.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Escrow State Banner */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
                      <div className="flex items-center space-x-2">
                        <CreditCard className="w-4 h-4 text-sky-600 shrink-0" />
                        <div>
                          <span className="font-bold text-gray-900">Simulated UPI Escrow: </span>
                          {escrowStatus === 'unfunded' && (
                            <span className="text-amber-700 font-semibold">Unfunded (Deposit required to lock slot)</span>
                          )}
                          {escrowStatus === 'held' && (
                            <span className="text-sky-700 font-semibold">
                              ₹{(job.escrow?.amount_inr || job.total_cost).toLocaleString()} Held Securely in Escrow (VPA: {job.escrow?.upi_vpa})
                            </span>
                          )}
                          {escrowStatus === 'released' && (
                            <span className="text-emerald-700 font-bold">
                              ₹{(job.escrow?.amount_inr || job.total_cost).toLocaleString()} Released to Host Factory ✓
                            </span>
                          )}
                        </div>
                      </div>

                      {canRequesterAct && escrowStatus === 'unfunded' && !isCancelled && currentStatus !== 'Payment Released' && (
                        <button
                          onClick={() => setEscrowJob(job)}
                          className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs cursor-pointer flex items-center space-x-1.5 shrink-0"
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                          <span>Pay with UPI (Simulated)</span>
                        </button>
                      )}
                    </div>

                    {/* Stage Transition Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 text-xs">
                      <div className="text-slate-500 font-mono text-[11px]">
                        Energy: {job.energy_kwh} kWh · CO₂: {job.co2_kg} kg
                        {job.kwh_saved ? ` · Saved: ${job.kwh_saved} kWh` : ''}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {currentStatus === 'Requested' && canHostAct && (
                          <button
                            onClick={() => handleTransitionStatus(job.id, 'Accepted')}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Accept Shift</span>
                          </button>
                        )}

                        {(currentStatus === 'Requested' || currentStatus === 'Accepted') && (
                          <button
                            onClick={() => handleTransitionStatus(job.id, 'Cancelled')}
                            className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition-all cursor-pointer"
                          >
                            {currentStatus === 'Requested' && roleInJob === 'host' ? 'Reject Booking' : 'Cancel Booking'}
                          </button>
                        )}

                        {currentStatus === 'Accepted' && canHostAct && (
                          <button
                            onClick={() => handleTransitionStatus(job.id, 'In Progress')}
                            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-xs"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Start Production Shift</span>
                          </button>
                        )}

                        {currentStatus === 'In Progress' && canHostAct && (
                          <button
                            onClick={() => handleTransitionStatus(job.id, 'Completed')}
                            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-xs"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Mark Completed & Inspect</span>
                          </button>
                        )}

                        {currentStatus === 'Completed' && escrowStatus === 'held' && canRequesterAct && (
                          <button
                            onClick={() => handleReleaseEscrow(job.id)}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-xs"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>Release Escrow Payment</span>
                          </button>
                        )}

                        {(currentStatus === 'Completed' || currentStatus === 'Payment Released') && !job.review && canRequesterAct && (
                          <button
                            onClick={() => setReviewJob(job)}
                            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-xs"
                          >
                            <Star className="w-3.5 h-3.5 fill-white" />
                            <span>Rate & Review MSME</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Submitted Review Display */}
                    {job.review && (
                      <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 text-xs space-y-1.5 animate-fade-in">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-1 text-amber-900 font-bold">
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                            <span>{job.review.rating} / 5.0 Stars</span>
                            <span className="text-slate-400 font-normal">by {job.review.reviewer_name || 'Client MSME'}</span>
                          </div>
                          <span className="text-[10px] text-amber-700 font-mono">
                            Quality: {job.review.quality}★ · Timeliness: {job.review.timeliness}★ · Comm: {job.review.communication}★
                          </span>
                        </div>
                        {job.review.comment && (
                          <p className="text-slate-700 italic">"{job.review.comment}"</p>
                        )}
                      </div>
                    )}

                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: CAPACITY BOOKING & ENERGY STEP 0                                 */}
      {/* ========================================================================= */}
      {selectedMachine && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs animate-fade-in overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedMachine(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-xl bg-white border border-gray-100 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-6 my-8 max-h-[90vh] overflow-y-auto">
            
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-3 border-b border-gray-100">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] font-mono font-bold text-sky-700 uppercase bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
                    Step 0 · Job Costing & Shift Capacity Booking
                  </span>
                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                    Estimates
                  </span>
                </div>
                <h3 className="text-lg font-bold text-gray-900 mt-1">
                  {selectedMachine.model}
                </h3>
                <p className="text-xs text-slate-500">{selectedMachine.factoryName} · {selectedMachine.location}</p>
              </div>
              <button
                onClick={() => setSelectedMachine(null)}
                className="p-2 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bookingConfirmed ? (
              /* Booking Confirmation State */
              <div className="text-center py-6 space-y-5 animate-fade-in">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <div>
                  <h4 className="text-lg font-extrabold text-gray-900">Shift Slot Confirmed & Synced!</h4>
                  <p className="text-xs text-slate-600 max-w-md mx-auto mt-1">
                    Job record has been created on the unified data layer. Energy consumption and emissions have been routed to the <strong>Sustainability Advisor</strong>.
                  </p>
                </div>

                {/* Summary Card */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2 text-xs">
                  <div className="flex justify-between font-mono text-slate-500 text-[11px] pb-1 border-b border-slate-200">
                    <span>Job ID: <strong className="text-gray-900">{createdJobData?.id || 'Not available'}</strong></span>
                    <span className="text-emerald-700 font-bold">✓ Active in Factory Brain</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                    <div>
                      <span className="text-slate-500 block">Machine & Hours</span>
                      <span className="font-bold text-gray-900">{selectedMachine.machineType} ({bookingHours} hrs)</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Total Shift Cost</span>
                      <span className="font-bold text-sky-900 font-mono">₹{totalCostInr.toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Shift Energy Logged</span>
                      <span className="font-bold text-amber-700 font-mono">{energyKwh} kWh</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Scope 2 Emissions</span>
                      <span className="font-bold text-emerald-700 font-mono">{co2Kg} kg CO₂e</span>
                    </div>
                  </div>

                  {kwhSaved > 0 && (
                    <div className="mt-2 pt-2 border-t border-emerald-200 text-emerald-800 bg-emerald-50/80 p-2 rounded-xl flex items-center justify-between text-[11px]">
                      <span className="flex items-center space-x-1">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                        <span>SOP Efficiency Applied ({efficiencySavingsPct}%):</span>
                      </span>
                      <span className="font-bold font-mono">
                        Saved {kwhSaved} kWh (₹{costSavedInr}) <span className="text-[9px] font-normal text-slate-500">(Estimated)</span>
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    onClick={() => {
                      setSelectedMachine(null);
                      setActiveTab('jobs');
                    }}
                    className="flex-1 py-3 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center justify-center space-x-1.5"
                  >
                    <Clock className="w-4 h-4" />
                    <span>Track in Active Jobs</span>
                  </button>
                  {onNavigate && (
                    <button
                      onClick={() => {
                        setSelectedMachine(null);
                        onNavigate('sustainability');
                      }}
                      className="flex-1 py-3 rounded-full bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-md shadow-teal-600/20 transition-all cursor-pointer flex items-center justify-center space-x-1.5"
                    >
                      <span>View in Sustainability Advisor</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              /* Active Booking Form with Step 0 Costing */
              <div className="space-y-4 text-xs">
                
                {/* Machine Availability Quick Info */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-slate-600">
                  <div className="flex justify-between">
                    <span>Available Shift Window:</span>
                    <strong className="text-gray-900 font-mono">{selectedMachine.availableSlot}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Distance from Factory:</span>
                    <span className="font-semibold text-slate-800">
                      {selectedMachine.distanceKm !== null && selectedMachine.distanceKm !== undefined
                        ? `${selectedMachine.distanceKm} km`
                        : 'Not available'}
                    </span>
                  </div>
                  {selectedMachine.availabilities && selectedMachine.availabilities.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 space-y-1">
                      <label className="font-bold text-slate-700 block">Reserve Availability Slot:</label>
                      <select
                        value={selectedSlotId}
                        onChange={(e) => setSelectedSlotId(e.target.value)}
                        className="w-full p-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-800"
                      >
                        <option value="">-- Request without fixed slot --</option>
                        {selectedMachine.availabilities.map((s) => (
                          <option key={s.id} value={s.id}>
                            {new Date(s.slotStart).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} – {new Date(s.slotEnd).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {selectedMachine.udyamNumber && (
                    <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                      <span>UDYAM Registration:</span>
                      <span className="font-mono text-emerald-800 font-bold">{selectedMachine.udyamNumber} ✓</span>
                    </div>
                  )}
                </div>

                {/* Duration Slider */}
                <div>
                  <div className="flex justify-between text-slate-700 font-bold mb-1">
                    <span>Book Shift Duration:</span>
                    <span className="text-sky-700 font-mono">{bookingHours} Hours</span>
                  </div>
                  <input
                    type="range"
                    min="2"
                    max="16"
                    step="2"
                    value={bookingHours}
                    onChange={(e) => setBookingHours(Number(e.target.value))}
                    className="w-full accent-sky-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-slate-500 font-mono mt-0.5">
                    <span>2 hrs (Test Run)</span>
                    <span>8 hrs (1 Shift)</span>
                    <span>16 hrs (Double Shift)</span>
                  </div>
                </div>

                {/* Sourced Parameters Table (Editable Estimates) */}
                <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-800 flex items-center space-x-1.5">
                      <Calculator className="w-3.5 h-3.5 text-sky-600" />
                      <span>Operational Rate Parameters</span>
                    </span>
                    <span className="text-[10px] text-slate-500 italic">Editable Estimates</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500 block mb-1">
                        Machine Rate (₹/hr) {selectedMachine.isOwnListing === false ? '(Listing Fixed)' : ''}
                      </label>
                      <input
                        type="number"
                        value={customHourlyRate}
                        disabled={selectedMachine.isOwnListing === false}
                        onChange={(e) => setCustomHourlyRate(Math.max(0, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 font-mono text-xs font-bold text-gray-900"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block mb-1">Power Draw (kWh/hr)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={customKwhPerHour}
                        onChange={(e) => setCustomKwhPerHour(Math.max(0, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-gray-900"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block mb-1">Tariff (₹/kWh)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={customTariff}
                        onChange={(e) => setCustomTariff(Math.max(0, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-gray-900"
                      />
                    </div>
                  </div>
                </div>

                {/* Knowledge Link Dropdown (Standard Operating Procedure) */}
                <div className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-950 flex items-center space-x-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-amber-600" />
                      <span>Link Senior Standard Procedure (Optional)</span>
                    </span>
                    <span className="text-[10px] text-amber-800 font-semibold bg-amber-100/70 px-2 py-0.5 rounded-full">
                      Knowledge Link
                    </span>
                  </div>

                  <select
                    value={selectedGuideId}
                    onChange={(e) => setSelectedGuideId(e.target.value)}
                    className="w-full p-2 rounded-xl border border-amber-300 bg-white text-xs font-medium text-slate-800"
                  >
                    <option value="">-- No Procedure Linked (Standard Run) --</option>
                    {guides.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.task} ({g.worker_name}) {g.efficiency_savings_pct ? `[saves ~${g.efficiency_savings_pct}%]` : ''}
                      </option>
                    ))}
                  </select>

                  {linkedGuide && (
                    <div className="p-2.5 rounded-xl bg-white border border-amber-200 text-[11px] text-amber-900 space-y-1">
                      <div className="flex items-center justify-between font-bold">
                        <span>Technique: {linkedGuide.worker_name} ({linkedGuide.machine_or_area})</span>
                        {efficiencySavingsPct > 0 && (
                          <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full text-[10px] border border-emerald-200">
                            ~{efficiencySavingsPct}% Cycle Savings
                          </span>
                        )}
                      </div>
                      {linkedGuide.efficiency_note && (
                        <p className="text-slate-600 italic">"{linkedGuide.efficiency_note}"</p>
                      )}
                      {kwhSaved > 0 && (
                        <p className="font-bold text-emerald-800 pt-1">
                          Estimated Savings: <span className="font-mono">{kwhSaved} kWh (~₹{costSavedInr})</span> on this shift!
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Step 0 Cost & Energy Breakdown Card */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-50 via-white to-teal-50/50 border border-sky-200 space-y-2.5">
                  <div className="flex justify-between items-center pb-2 border-b border-sky-100">
                    <span className="font-bold text-gray-900">Total Shift Operating Cost:</span>
                    <span className="text-xl font-black text-sky-900 font-mono">
                      ₹{totalCostInr.toLocaleString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                    <div className="flex justify-between">
                      <span>Machine Cost ({bookingHours}h @ ₹{customHourlyRate}):</span>
                      <span className="font-mono font-bold text-gray-800">₹{machineCostInr.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Energy Cost ({energyKwh} kWh @ ₹{customTariff}):</span>
                      <span className="font-mono font-bold text-gray-800">₹{energyCostInr.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Shift Power Consumption:</span>
                      <span className="font-mono font-bold text-amber-800">{energyKwh} kWh</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Scope 2 CO₂ Footprint:</span>
                      <span className="font-mono font-bold text-emerald-800">{co2Kg} kg CO₂e</span>
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-400 italic pt-1 border-t border-sky-100">
                    * Uses CEA national grid emission factor ({gridEmissionFactor} kg CO₂/kWh). Automatically synchronizes to Sustainability Advisor.
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setSelectedMachine(null)}
                    disabled={isSubmitting}
                    className="flex-1 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer btn-scale"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmBooking}
                    disabled={isSubmitting}
                    className="flex-1 py-3 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-md shadow-sky-600/20 transition-all cursor-pointer btn-scale flex items-center justify-center space-x-2"
                  >
                    {isSubmitting ? (
                      <span>Reserving Shift...</span>
                    ) : (
                      <>
                        <span>Confirm Capacity Booking</span>
                        <ChevronRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>

              </div>
            )}

          </div>
        </div>,
        document.body
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: SIMULATED UPI ESCROW PAYMENT MODAL                               */}
      {/* ========================================================================= */}
      {escrowJob && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEscrowJob(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md bg-white border border-gray-100 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-start justify-between pb-2 border-b border-gray-100">
              <div>
                <span className="text-[10px] font-mono font-bold text-sky-700 uppercase bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
                  Simulated UPI Escrow
                </span>
                <h3 className="text-lg font-bold text-gray-900 mt-1">
                  Fund Job Escrow
                </h3>
              </div>
              <button
                onClick={() => setEscrowJob(null)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Persistent Warning Banner */}
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start space-x-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold block">Simulated Payment, No Real Money</span>
                <p className="text-[11px] text-amber-900">
                  Funds will be safely locked in SUVIDHA's simulated smart escrow and only released to the host MSME upon inspection approval.
                </p>
              </div>
            </div>

            {/* Amount Summary */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Job ID:</span>
                <span className="font-mono font-bold text-gray-900">{escrowJob.id}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Machine:</span>
                <span className="font-semibold text-gray-800">{escrowJob.machine_type}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-gray-900 pt-2 border-t border-slate-200">
                <span>Escrow Deposit:</span>
                <span className="font-mono text-sky-900 text-lg">
                  ₹{(escrowJob.escrow?.amount_inr || escrowJob.total_cost).toLocaleString()}
                </span>
              </div>
            </div>

            {/* UPI Virtual Payment Address Input */}
            <div className="space-y-1.5 text-xs">
              <label className="font-bold text-slate-700 block">UPI ID / Virtual Payment Address (VPA)</label>
              <input
                type="text"
                value={upiVpa}
                onChange={(e) => setUpiVpa(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-mono text-slate-800"
                placeholder="company@upi"
              />
              <span className="text-[10px] text-slate-400">Simulated escrow only — enter a test UPI VPA.</span>
            </div>

            {escrowSuccessMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-medium animate-fade-in flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{escrowSuccessMsg}</span>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setEscrowJob(null)}
                disabled={isEscrowPaying}
                className="flex-1 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handlePayEscrow}
                disabled={isEscrowPaying}
                className="flex-1 py-3 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-md shadow-sky-600/20 cursor-pointer flex items-center justify-center space-x-2"
              >
                {isEscrowPaying ? (
                  <span>Securing in Escrow...</span>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4" />
                    <span>Pay with UPI (Simulated)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: RATING & REVIEW MODAL                                            */}
      {/* ========================================================================= */}
      {reviewJob && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReviewJob(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md bg-white border border-gray-100 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-start justify-between pb-2 border-b border-gray-100">
              <div>
                <span className="text-[10px] font-mono font-bold text-amber-700 uppercase bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                  MSME Peer Verification
                </span>
                <h3 className="text-lg font-bold text-gray-900 mt-1">
                  Rate Workmanship & Shift Delivery
                </h3>
              </div>
              <button
                onClick={() => setReviewJob(null)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Your feedback calibrates regional trust weighting, machine match scores, and on-time performance badges.
            </p>

            <div className="space-y-4 text-xs">
              {/* Star Rating for 3 Dimensions */}
              {[
                { key: 'quality', label: 'Workpiece Quality & Tolerance' },
                { key: 'timeliness', label: 'On-Time Handover & Lead-Time' },
                { key: 'communication', label: 'Shift Handover Communication' },
              ].map((dim) => (
                <div key={dim.key} className="flex items-center justify-between">
                  <span className="font-medium text-slate-700">{dim.label}</span>
                  <div className="flex items-center space-x-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() =>
                          setReviewRating((prev) => ({
                            ...prev,
                            [dim.key]: star,
                          }))
                        }
                        className="p-1 text-slate-300 hover:text-amber-400 cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            (reviewRating as any)[dim.key] >= star
                              ? 'text-amber-500 fill-amber-400'
                              : 'text-slate-200'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              {/* Reviewer Name */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Your Name / Title</label>
                <input
                  type="text"
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-slate-800"
                  placeholder="Subcontracting Works Manager"
                />
              </div>

              {/* Review Comment */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Feedback & Observations</label>
                <textarea
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 resize-none"
                  placeholder="Dimensional tolerances within 15 microns. Excellent spindle stability and clean deburred edges."
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setReviewJob(null)}
                  disabled={isSubmittingReview}
                  className="flex-1 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmitReview}
                  disabled={isSubmittingReview}
                  className="flex-1 py-3 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md shadow-amber-500/20 cursor-pointer flex items-center justify-center space-x-2"
                >
                  {isSubmittingReview ? (
                    <span>Submitting...</span>
                  ) : (
                    <>
                      <Star className="w-4 h-4 fill-white" />
                      <span>Submit Review & Trust Rating</span>
                    </>
                  )}
                </button>
              </div>
            </div>

          </div>
        </div>,
        document.body
      )}

      {/* MODAL 4: ADD MACHINE LISTING (SENIOR ONLY) */}
      {showAddListingModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddListingModal(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <form onSubmit={handleCreateListing} className="relative w-full max-w-md bg-white border border-gray-100 rounded-3xl shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between pb-2 border-b border-gray-100">
              <div>
                <span className="text-[10px] font-mono font-bold text-sky-700 uppercase bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
                  Factory Capacity Listing
                </span>
                <h3 className="text-lg font-bold text-gray-900 mt-1">List Idle Machine</h3>
              </div>
              <button type="button" onClick={() => setShowAddListingModal(false)} className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Machine Type</label>
                <select
                  value={newListing.machineType}
                  onChange={(e) => setNewListing({ ...newListing, machineType: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-slate-800"
                >
                  <option>CNC Turning Center</option>
                  <option>5-Axis VMC Milling</option>
                  <option>100T Hydraulic Forming Press</option>
                  <option>4kW Fiber Laser Sheet Cutter</option>
                  <option>Plastic Injection Molding</option>
                  <option>Wire EDM Spark Erosion</option>
                  <option>Industrial Steam Boiler</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Model / Asset Name</label>
                <input
                  type="text"
                  required
                  value={newListing.model}
                  onChange={(e) => setNewListing({ ...newListing, model: e.target.value })}
                  placeholder="e.g. Ace Micromatic LT-20"
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-slate-800"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Location (optional)</label>
                <input
                  type="text"
                  value={newListing.location}
                  onChange={(e) => setNewListing({ ...newListing, location: e.target.value })}
                  placeholder="Defaults to factory location"
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Hourly Rate (₹/hr)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newListing.hourlyRateInr}
                    onChange={(e) => setNewListing({ ...newListing, hourlyRateInr: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-mono text-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Power Rating (kW)</label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    required
                    value={newListing.powerRatingKw}
                    onChange={(e) => setNewListing({ ...newListing, powerRatingKw: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-mono text-slate-800"
                  />
                </div>
              </div>
              <label className="flex items-center space-x-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newListing.operatorIncluded}
                  onChange={(e) => setNewListing({ ...newListing, operatorIncluded: e.target.checked })}
                />
                <span>Operator included</span>
              </label>
              <label className="flex items-center space-x-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newListing.isPublished}
                  onChange={(e) => setNewListing({ ...newListing, isPublished: e.target.checked })}
                />
                <span>Publish publicly to other factories on SUVIDHA</span>
              </label>
            </div>

            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setShowAddListingModal(false)} className="flex-1 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={isSavingListing} className="flex-1 py-2.5 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs cursor-pointer">
                {isSavingListing ? 'Saving...' : 'Save Listing'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* MODAL 5: EDIT MACHINE LISTING (SENIOR OWNER ONLY) */}
      {editingListing && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingListing(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <form onSubmit={handleSaveEditedListing} className="relative w-full max-w-md bg-white border border-gray-100 rounded-3xl shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between pb-2 border-b border-gray-100">
              <div>
                <span className="text-[10px] font-mono font-bold text-amber-700 uppercase bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                  Edit Listing
                </span>
                <h3 className="text-lg font-bold text-gray-900 mt-1">{editingListing.machineType}</h3>
              </div>
              <button type="button" onClick={() => setEditingListing(null)} className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Model / Asset Name</label>
                <input
                  type="text"
                  required
                  value={editingListing.model}
                  onChange={(e) => setEditingListing({ ...editingListing, model: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-slate-800"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Location</label>
                <input
                  type="text"
                  required
                  value={editingListing.location}
                  onChange={(e) => setEditingListing({ ...editingListing, location: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Hourly Rate (₹/hr)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingListing.hourlyRateInr}
                    onChange={(e) => setEditingListing({ ...editingListing, hourlyRateInr: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-mono text-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Power Rating (kW)</label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    required
                    value={editingListing.powerRatingKw}
                    onChange={(e) => setEditingListing({ ...editingListing, powerRatingKw: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-mono text-slate-800"
                  />
                </div>
              </div>
              <label className="flex items-center space-x-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingListing.operatorIncluded)}
                  onChange={(e) => setEditingListing({ ...editingListing, operatorIncluded: e.target.checked })}
                />
                <span>Operator included</span>
              </label>
              <label className="flex items-center space-x-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingListing.isPublished)}
                  onChange={(e) => setEditingListing({ ...editingListing, isPublished: e.target.checked })}
                />
                <span>Published to peer factories</span>
              </label>
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setEditingListing(null)} className="flex-1 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={isSavingListing} className="flex-1 py-2.5 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs cursor-pointer">
                {isSavingListing ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* MODAL 6: AVAILABILITY SLOTS MANAGEMENT (SENIOR OWNER ONLY) */}
      {availabilityListing && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAvailabilityListing(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md bg-white border border-gray-100 rounded-3xl shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between pb-2 border-b border-gray-100">
              <div>
                <span className="text-[10px] font-mono font-bold text-emerald-700 uppercase bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                  Availability Windows
                </span>
                <h3 className="text-lg font-bold text-gray-900 mt-1">{availabilityListing.model}</h3>
              </div>
              <button type="button" onClick={() => setAvailabilityListing(null)} className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSlot} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Start</label>
                  <input
                    type="datetime-local"
                    required
                    value={newSlotStart}
                    onChange={(e) => setNewSlotStart(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-300 bg-white text-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">End</label>
                  <input
                    type="datetime-local"
                    required
                    value={newSlotEnd}
                    onChange={(e) => setNewSlotEnd(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-300 bg-white text-slate-800"
                  />
                </div>
              </div>
              <button type="submit" disabled={isSavingSlot} className="w-full py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-xs cursor-pointer">
                {isSavingSlot ? 'Adding...' : '+ Add Availability Slot'}
              </button>
            </form>

            <div className="space-y-2 max-h-48 overflow-y-auto pt-2 border-t border-gray-100 text-xs">
              {(!availabilityListing.availabilities || availabilityListing.availabilities.length === 0) ? (
                <p className="text-slate-400 text-center py-3">No open availability slots yet.</p>
              ) : (
                availabilityListing.availabilities.map((slot: any) => (
                  <div key={slot.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="font-mono text-[11px] text-slate-700">
                      {new Date(slot.slotStart).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} – {new Date(slot.slotEnd).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(availabilityListing.id, slot.id)}
                      className="text-rose-600 hover:text-rose-800 font-bold text-[11px] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
};
