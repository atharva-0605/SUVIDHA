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
  createJob, 
  getGuides, 
  getAllJobs, 
  estimateJobQuote, 
  updateJobStatus, 
  payJobEscrow, 
  releaseJobEscrow, 
  submitJobReview, 
  getMachineTrustStats 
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
  const [quoteMachineType, setQuoteMachineType] = useState<string>('5-Axis VMC Milling');
  const [quoteHours, setQuoteHours] = useState<number>(12);
  const [quoteMaterial, setQuoteMaterial] = useState<string>('Aluminum 6061');
  const [quoteQuantity, setQuoteQuantity] = useState<number>(50);
  const [quoteUrgency, setQuoteUrgency] = useState<'standard' | 'rush' | 'emergency'>('standard');
  const [isEstimating, setIsEstimating] = useState<boolean>(false);
  const [quoteResult, setQuoteResult] = useState<QuoteEstimate | null>(null);

  // Escrow UPI Modal State
  const [escrowJob, setEscrowJob] = useState<JobRecord | null>(null);
  const [upiVpa, setUpiVpa] = useState<string>('demo.msme@oksbi');
  const [isEscrowPaying, setIsEscrowPaying] = useState<boolean>(false);
  const [escrowSuccessMsg, setEscrowSuccessMsg] = useState<string>('');

  // Rating & Review Modal State
  const [reviewJob, setReviewJob] = useState<JobRecord | null>(null);
  const [reviewRating, setReviewRating] = useState({ quality: 5, timeliness: 5, communication: 5 });
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewerName, setReviewerName] = useState<string>('Subcontracting Works Manager');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);

  // 12 Unique Regional SME Machine Listings with Udyam Registration & Trust Metrics
  const [machines] = useState<MachineListing[]>([
    {
      id: 'mach-01',
      machineType: 'CNC Turning Center',
      model: 'Ace Micromatic DX-200 (8-Station Turret)',
      factoryName: 'Shree Precision Industries',
      location: 'Peenya Industrial Estate, Bengaluru',
      distanceKm: 2.1,
      availableSlot: 'Today, 2:00 PM – 10:00 PM (8 hrs idle)',
      hourlyRateInr: 450,
      operatorIncluded: true,
      powerRatingKw: 11.5,
      status: 'available',
      matchScorePercent: 98,
      udyamNumber: 'UDYAM-KR-03-0019284',
      avgRating: 4.9,
      totalReviews: 28,
      completedJobs: 36,
      onTimePct: 98,
    },
    {
      id: 'mach-02',
      machineType: '5-Axis VMC Milling',
      model: 'BFW Agni 45 Vertical Machining Center',
      factoryName: 'Kaveri Aerospace Tooling',
      location: 'Bommasandra Industrial Area, Bengaluru',
      distanceKm: 6.4,
      availableSlot: 'Tomorrow, 6:00 AM – 2:00 PM (8 hrs idle)',
      hourlyRateInr: 850,
      operatorIncluded: true,
      powerRatingKw: 18.0,
      status: 'available',
      matchScorePercent: 95,
      udyamNumber: 'UDYAM-KR-03-0024910',
      avgRating: 4.8,
      totalReviews: 19,
      completedJobs: 24,
      onTimePct: 96,
    },
    {
      id: 'mach-03',
      machineType: '100T Hydraulic Forming Press',
      model: 'Rexroth H-Frame Deep Draw Press',
      factoryName: 'Apex Metal Stampings Ltd',
      location: 'Bhosari MIDC, Pune',
      distanceKm: 4.8,
      availableSlot: 'Today, Night Shift (10:00 PM – 6:00 AM)',
      hourlyRateInr: 550,
      operatorIncluded: true,
      powerRatingKw: 22.0,
      status: 'available',
      matchScorePercent: 91,
      udyamNumber: 'UDYAM-MH-12-0048192',
      avgRating: 4.7,
      totalReviews: 14,
      completedJobs: 18,
      onTimePct: 94,
    },
    {
      id: 'mach-04',
      machineType: '4kW Fiber Laser Sheet Cutter',
      model: 'Bystronic BySmart Fiber 3015',
      factoryName: 'Sahyadri Laser Tech Works',
      location: 'Chakan Industrial Corridor, Pune',
      distanceKm: 9.3,
      availableSlot: 'Today, 4:00 PM – 12:00 AM (8 hrs idle)',
      hourlyRateInr: 1200,
      operatorIncluded: true,
      powerRatingKw: 28.5,
      status: 'available',
      matchScorePercent: 89,
      udyamNumber: 'UDYAM-MH-12-0078120',
      avgRating: 4.9,
      totalReviews: 32,
      completedJobs: 42,
      onTimePct: 99,
    },
    {
      id: 'mach-05',
      machineType: 'Plastic Injection Molding',
      model: 'Windsor Excel 150T Servo-Hydraulic',
      factoryName: 'Maruti Polymould Components',
      location: 'Aji GIDC Industrial Zone, Rajkot',
      distanceKm: 3.2,
      availableSlot: 'Tomorrow, 8:00 AM – 4:00 PM (8 hrs idle)',
      hourlyRateInr: 480,
      operatorIncluded: false,
      powerRatingKw: 15.0,
      status: 'available',
      matchScorePercent: 88,
      udyamNumber: 'UDYAM-GJ-01-0038102',
      avgRating: 4.6,
      totalReviews: 11,
      completedJobs: 15,
      onTimePct: 93,
    },
    {
      id: 'mach-06',
      machineType: 'Wire EDM Spark Erosion',
      model: 'Electronica Maxicut e+ High-Precision',
      factoryName: 'Dev Precision Dies & Molds',
      location: 'Metoda GIDC Estate, Rajkot',
      distanceKm: 5.7,
      availableSlot: 'Today, 6:00 PM – 2:00 AM (8 hrs idle)',
      hourlyRateInr: 650,
      operatorIncluded: true,
      powerRatingKw: 8.5,
      status: 'available',
      matchScorePercent: 87,
      udyamNumber: 'UDYAM-GJ-01-0091823',
      avgRating: 4.8,
      totalReviews: 23,
      completedJobs: 29,
      onTimePct: 97,
    },
    {
      id: 'mach-07',
      machineType: 'CNC Turning Center',
      model: 'LMW Smarturn Heavy-Duty Lathe',
      factoryName: 'Lakshmi Precision Engineering',
      location: 'SIDCO Industrial Estate, Coimbatore',
      distanceKm: 4.1,
      availableSlot: 'Tomorrow, 2:00 PM – 10:00 PM (8 hrs idle)',
      hourlyRateInr: 420,
      operatorIncluded: true,
      powerRatingKw: 11.0,
      status: 'available',
      matchScorePercent: 86,
      udyamNumber: 'UDYAM-TN-03-0056192',
      avgRating: 4.7,
      totalReviews: 16,
      completedJobs: 22,
      onTimePct: 95,
    },
    {
      id: 'mach-08',
      machineType: '5-Axis VMC Milling',
      model: 'Jyoti VMC 850 Performance Center',
      factoryName: 'Kovai High-Tech Tooling',
      location: 'Kurichi Industrial Estate, Coimbatore',
      distanceKm: 7.8,
      availableSlot: 'Today, Night Shift (10:00 PM – 6:00 AM)',
      hourlyRateInr: 800,
      operatorIncluded: false,
      powerRatingKw: 17.5,
      status: 'available',
      matchScorePercent: 85,
      udyamNumber: 'UDYAM-TN-03-0081290',
      avgRating: 4.9,
      totalReviews: 21,
      completedJobs: 28,
      onTimePct: 98,
    },
    {
      id: 'mach-09',
      machineType: '100T Hydraulic Forming Press',
      model: 'Godrej 120T Precision Cold Forging',
      factoryName: 'Vardhman Auto Forgings',
      location: 'Focal Point Industrial Area, Ludhiana',
      distanceKm: 8.2,
      availableSlot: 'Tomorrow, 10:00 AM – 6:00 PM (8 hrs idle)',
      hourlyRateInr: 580,
      operatorIncluded: true,
      powerRatingKw: 24.0,
      status: 'available',
      matchScorePercent: 84,
      udyamNumber: 'UDYAM-PB-10-0012984',
      avgRating: 4.6,
      totalReviews: 9,
      completedJobs: 12,
      onTimePct: 92,
    },
    {
      id: 'mach-10',
      machineType: '4kW Fiber Laser Sheet Cutter',
      model: 'Amada Ensis 3015 AJ Fiber Laser',
      factoryName: 'Punjab Heavy Engineering Hub',
      location: 'Industrial Area B, Ludhiana',
      distanceKm: 12.0,
      availableSlot: 'Today, 12:00 PM – 8:00 PM (8 hrs idle)',
      hourlyRateInr: 1350,
      operatorIncluded: true,
      powerRatingKw: 30.0,
      status: 'available',
      matchScorePercent: 83,
      udyamNumber: 'UDYAM-PB-10-0077182',
      avgRating: 4.8,
      totalReviews: 27,
      completedJobs: 34,
      onTimePct: 99,
    },
    {
      id: 'mach-11',
      machineType: 'Industrial Steam Boiler',
      model: 'Thermax 2.5 TPH High-Pressure Steam Generator',
      factoryName: 'Apex Thermal & Utility Works',
      location: 'Bhosari MIDC, Pune',
      distanceKm: 3.8,
      availableSlot: 'Today, Continuous Steam Shift (8 hrs idle)',
      hourlyRateInr: 350,
      operatorIncluded: true,
      powerRatingKw: 45.0,
      status: 'available',
      matchScorePercent: 92,
      udyamNumber: 'UDYAM-MH-12-0091824',
      avgRating: 4.7,
      totalReviews: 18,
      completedJobs: 25,
      onTimePct: 96,
    },
    {
      id: 'mach-12',
      machineType: 'Plastic Injection Molding',
      model: 'Battenfeld 200T HM Twin-Shot Machine',
      factoryName: 'Coromandel Polytech Components',
      location: 'Oragadam Industrial Corridor, Chennai',
      distanceKm: 11.4,
      availableSlot: 'Tomorrow, 6:00 AM – 2:00 PM (8 hrs idle)',
      hourlyRateInr: 620,
      operatorIncluded: true,
      powerRatingKw: 19.5,
      status: 'available',
      matchScorePercent: 82,
      udyamNumber: 'UDYAM-TN-02-0044198',
      avgRating: 4.8,
      totalReviews: 15,
      completedJobs: 19,
      onTimePct: 95,
    },
  ]);

  // Load machine benchmark rates, senior guides, and active jobs
  const refreshJobs = async () => {
    setIsLoadingJobs(true);
    try {
      const data = await getAllJobs();
      if (data?.jobs && Array.isArray(data.jobs)) {
        setJobs(data.jobs);
      }
    } catch (err) {
      console.warn('Could not load jobs:', err);
    } finally {
      setIsLoadingJobs(false);
    }
  };

  useEffect(() => {
    getMachineRates()
      .then((data) => {
        if (data?.rates) setRateTable(data.rates);
        if (data?.defaultTariff) setCustomTariff(data.defaultTariff);
      })
      .catch((err) => console.warn('Could not load rates:', err));

    getGuides()
      .then((data) => {
        if (Array.isArray(data)) {
          setGuides(data.filter((g) => g.status === 'verified'));
        }
      })
      .catch((err) => console.warn('Could not load guides:', err));

    refreshJobs();
  }, []);

  // When selectedMachine changes, initialize custom rates
  useEffect(() => {
    if (selectedMachine) {
      const benchmark = rateTable[selectedMachine.machineType];
      setCustomKwhPerHour(benchmark?.kwh_per_hour || selectedMachine.powerRatingKw || 15.0);
      setCustomHourlyRate(benchmark?.machine_hour_rate || selectedMachine.hourlyRateInr || 500);
      setBookingHours(8);
      setSelectedGuideId('');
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
  const co2Kg = Number((energyKwh * 0.716).toFixed(2)); // CEA grid factor 0.716 kg CO2/kWh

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
      // Fallback local visual confirmation
      setCreatedJobData({
        id: `job-live-${Date.now().toString().slice(-4)}`,
        machine_type: selectedMachine.machineType,
        energy_kwh: energyKwh,
        total_cost: totalCostInr,
        co2_kg: co2Kg,
        kwh_saved: kwhSaved,
        cost_saved_inr: costSavedInr,
        status: 'Requested',
        escrow: { status: 'unfunded', amount_inr: totalCostInr },
      });
      setBookingConfirmed(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Quote Calculation
  const handleCalculateQuote = async () => {
    setIsEstimating(true);
    try {
      const res = await estimateJobQuote({
        machine_type: quoteMachineType,
        booked_hours: quoteHours,
        raw_material: quoteMaterial,
        quantity: quoteQuantity,
        urgency: quoteUrgency,
      });
      if (res?.quote) {
        setQuoteResult(res.quote);
      }
    } catch (err) {
      console.warn('Estimate quote fallback:', err);
      // Deterministic fallback
      const baseHourRate = rateTable[quoteMachineType]?.machine_hour_rate || 650;
      const baseKwh = (rateTable[quoteMachineType]?.kwh_per_hour || 15) * quoteHours;
      const energyCost = baseKwh * 8.5;
      const baseMachineCost = baseHourRate * quoteHours;
      const subtotal = baseMachineCost + energyCost;
      const mult = quoteUrgency === 'emergency' ? 1.5 : quoteUrgency === 'rush' ? 1.25 : 1.0;
      const total = Math.round(subtotal * mult);
      setQuoteResult({
        machine_type: quoteMachineType,
        booked_hours: quoteHours,
        raw_material: quoteMaterial,
        quantity: quoteQuantity,
        urgency: quoteUrgency,
        urgency_multiplier: mult,
        base_machine_cost: Math.round(baseMachineCost),
        estimated_kwh: Math.round(baseKwh * 10) / 10,
        energy_cost: Math.round(energyCost),
        subtotal: Math.round(subtotal),
        urgency_surcharge: Math.round(total - subtotal),
        total_estimated_cost: total,
        per_unit_estimated_cost: quoteQuantity > 0 ? Math.round(total / quoteQuantity) : undefined,
        price_range: {
          low: Math.round(total * 0.95),
          high: Math.round(total * 1.10),
          currency: 'INR',
        },
        disclaimer: 'Estimate only — actual price confirmed upon CAD drawing and toolpath inspection.',
        estimated_at: new Date().toISOString(),
      });
    } finally {
      setIsEstimating(false);
    }
  };

  // Handle Status Update
  const handleTransitionStatus = async (jobId: string, nextStatus: JobStatus) => {
    try {
      await updateJobStatus(jobId, nextStatus);
      await refreshJobs();
    } catch (err) {
      console.error('Failed to update status:', err);
      // Local optimistic update
      setJobs((prev) =>
        prev.map((j) => (j.id === jobId ? { ...j, status: nextStatus } : j))
      );
    }
  };

  // Handle Escrow Payment (Simulated UPI)
  const handlePayEscrow = async () => {
    if (!escrowJob) return;
    setIsEscrowPaying(true);
    try {
      await payJobEscrow(escrowJob.id, upiVpa);
      setEscrowSuccessMsg(`Payment of ₹${(escrowJob.escrow?.amount_inr || escrowJob.total_cost).toLocaleString()} held in simulated escrow.`);
      confetti({ particleCount: 50, spread: 60 });
      await refreshJobs();
      setTimeout(() => {
        setEscrowJob(null);
        setEscrowSuccessMsg('');
      }, 1400);
    } catch (err: any) {
      console.error('Escrow pay failed:', err);
      // Optimistic fallback
      setJobs((prev) =>
        prev.map((j) =>
          j.id === escrowJob.id
            ? {
                ...j,
                status: 'Accepted',
                escrow: {
                  status: 'held',
                  amount_inr: j.total_cost,
                  funded_at: new Date().toISOString(),
                  upi_vpa: upiVpa,
                },
              }
            : j
        )
      );
      setEscrowJob(null);
    } finally {
      setIsEscrowPaying(false);
    }
  };

  // Handle Escrow Release
  const handleReleaseEscrow = async (jobId: string) => {
    try {
      await releaseJobEscrow(jobId);
      await refreshJobs();
      confetti({ particleCount: 60, spread: 70 });
    } catch (err) {
      console.error('Escrow release failed:', err);
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: 'Payment Released',
                escrow: {
                  status: 'released',
                  amount_inr: j.escrow?.amount_inr || j.total_cost,
                  released_at: new Date().toISOString(),
                },
              }
            : j
        )
      );
    }
  };

  // Handle Review Submission
  const handleSubmitReview = async () => {
    if (!reviewJob) return;
    setIsSubmittingReview(true);
    try {
      await submitJobReview(reviewJob.id, {
        quality: reviewRating.quality,
        timeliness: reviewRating.timeliness,
        communication: reviewRating.communication,
        comment: reviewComment || 'Excellent workpiece precision and seamless shift handover.',
        reviewer_name: reviewerName || 'Subcontracting Works Manager',
      });
      await refreshJobs();
      confetti({ particleCount: 50, spread: 60 });
      setReviewJob(null);
      setReviewComment('');
    } catch (err) {
      console.error('Review submission failed:', err);
      // Optimistic update
      const avg = Number(((reviewRating.quality + reviewRating.timeliness + reviewRating.communication) / 3).toFixed(1));
      setJobs((prev) =>
        prev.map((j) =>
          j.id === reviewJob.id
            ? {
                ...j,
                review: {
                  quality: reviewRating.quality,
                  timeliness: reviewRating.timeliness,
                  communication: reviewRating.communication,
                  rating: avg,
                  comment: reviewComment,
                  reviewer_name: reviewerName,
                  submitted_at: new Date().toISOString(),
                },
              }
            : j
        )
      );
      setReviewJob(null);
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8 animate-fade-in">
      
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-b from-white via-white to-slate-50/70 border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)]">
        <div>
          <div className="flex items-center space-x-2 text-sky-700 font-mono text-xs uppercase tracking-wider font-bold">
            <Layers className="w-4 h-4 text-sky-600" />
            <span>Screen 3 · Shared Capacity Marketplace</span>
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold flex items-center space-x-1">
              <ShieldCheck className="w-3 h-3 text-emerald-600" />
              <span>Trust & Escrow Layer Active</span>
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight mt-1">
            Verified Regional Capacity. Zero Capex.
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
            Book verified idle CNC, VMC, press, and laser cutter hours within a 15 km industrial radius with UDYAM format verification, quote estimation, 5-stage status tracking, and simulated UPI escrow.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <div className="p-3.5 rounded-2xl bg-sky-50/80 border border-sky-200 flex items-center space-x-2.5 text-xs text-sky-900 font-medium">
            <Sparkles className="w-4 h-4 text-sky-600 shrink-0" />
            <span>12 Regional MSMEs · UDYAM Format Verified</span>
          </div>
        </div>
      </div>

      {/* Main Navigation Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-2">
        <div className="flex items-center space-x-2 bg-slate-100 p-1.5 rounded-2xl">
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
          <span className="inline-flex items-center space-x-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>UDYAM Format Verified</span>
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
              Showing {filteredMachines.length} verified listings
            </span>
          </div>

          {/* Machine Listings Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMachines.map((m) => (
              <div
                key={m.id}
                className="card-lift p-6 rounded-3xl bg-gradient-to-b from-white via-white to-slate-50/60 border border-gray-100 hover:border-sky-300 transition-all duration-300 ease-in-out flex flex-col justify-between space-y-4 shadow-[0_4px_16px_-2px_rgba(0,0,0,0.03)] hover:shadow-lg"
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
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold shrink-0">
                      {m.matchScorePercent}% Match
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
                        {isUdyamValid(m.udyamNumber) ? 'UDYAM Format OK' : 'Unverified'}
                      </span>
                    </div>
                  )}

                  {/* Ratings & On-Time Performance Trust Bar */}
                  <div className="flex items-center justify-between text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100 my-2">
                    <div className="flex items-center space-x-1">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                      <span className="font-bold text-slate-900">{m.avgRating || 4.8}</span>
                      <span className="text-slate-400">({m.totalReviews || 18} reviews)</span>
                    </div>
                    <div className="text-slate-600">
                      <span className="font-bold text-emerald-700">{m.onTimePct || 96}%</span> on-time
                    </div>
                    <div className="text-slate-500 font-mono text-[10px]">
                      {m.completedJobs || 24} jobs
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1 text-xs text-slate-600">
                    <div className="flex items-center space-x-1.5 text-slate-500">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{m.location} ({m.distanceKm} km)</span>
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

                <div className="pt-4 border-t border-gray-100 flex items-center justify-between">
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
                      onClick={() => setSelectedMachine(m)}
                      className="px-5 py-2 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-sm transition-all duration-300 ease-in-out cursor-pointer btn-scale"
                    >
                      Book Available Hours
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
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
              {/* Machine Selection */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Target Machine Type</label>
                <select
                  value={quoteMachineType}
                  onChange={(e) => setQuoteMachineType(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-800"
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
                      Formal Quote Estimate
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
                    <strong>Disclaimer:</strong> {quoteResult.disclaimer} Power tariffs assume standard HT2 industrial rate (₹8.50/kWh).
                  </span>
                </div>

                {/* Action to Book Immediately */}
                <button
                  onClick={() => {
                    const match = machines.find((m) => m.machineType === quoteResult.machine_type) || machines[0];
                    setSelectedMachine(match);
                    setBookingHours(quoteResult.booked_hours);
                  }}
                  className="w-full py-3.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center space-x-2"
                >
                  <span>Book Capacity with this Quote</span>
                  <ArrowRight className="w-4 h-4" />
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
                const currentStageIdx = STAGES.findIndex((s) => s.status === currentStatus);
                const escrowStatus = job.escrow?.status || 'unfunded';

                return (
                  <div
                    key={job.id}
                    className="p-6 rounded-3xl bg-white border border-gray-100 shadow-[0_4px_16px_-2px_rgba(0,0,0,0.04)] space-y-5 transition-all hover:border-sky-200"
                  >
                    {/* Job Card Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-mono text-xs font-bold text-sky-800 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
                            {job.id}
                          </span>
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
                          const isCompleted = idx < currentStageIdx;
                          const isCurrent = idx === currentStageIdx;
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

                      {escrowStatus === 'unfunded' && (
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

                      <div className="flex items-center space-x-2">
                        {currentStatus === 'Requested' && (
                          <button
                            onClick={() => handleTransitionStatus(job.id, 'Accepted')}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Accept Shift (Host MSME)</span>
                          </button>
                        )}

                        {currentStatus === 'Accepted' && (
                          <button
                            onClick={() => handleTransitionStatus(job.id, 'In Progress')}
                            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-xs"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Start Production Shift</span>
                          </button>
                        )}

                        {currentStatus === 'In Progress' && (
                          <button
                            onClick={() => handleTransitionStatus(job.id, 'Completed')}
                            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-xs"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Mark Completed & Inspect</span>
                          </button>
                        )}

                        {currentStatus === 'Completed' && escrowStatus === 'held' && (
                          <button
                            onClick={() => handleReleaseEscrow(job.id)}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-xs"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>Release Escrow Payment</span>
                          </button>
                        )}

                        {(currentStatus === 'Completed' || currentStatus === 'Payment Released') && !job.review && (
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
                    <span>Job ID: <strong className="text-gray-900">{createdJobData?.id || 'job-sync-01'}</strong></span>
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
                    <span className="font-semibold text-slate-800">{selectedMachine.distanceKm} km (Peenya-Bommasandra Cluster)</span>
                  </div>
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
                      <label className="text-[10px] text-slate-500 block mb-1">Machine Rate (₹/hr)</label>
                      <input
                        type="number"
                        value={customHourlyRate}
                        onChange={(e) => setCustomHourlyRate(Math.max(0, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-gray-900"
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
                    * Uses CEA national grid emission factor (0.716 kg CO₂/kWh). Automatically synchronizes to Sustainability Advisor.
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
              <span className="text-[10px] text-slate-400">Default demo VPA: demo.msme@oksbi</span>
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

    </div>
  );
};
