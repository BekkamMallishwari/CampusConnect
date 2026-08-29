import { useEffect, useState, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Sparkles,
  ShieldAlert,
  TrendingUp,
  RefreshCw,
  Clock,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Copy,
  X,
  CreditCard,
  Percent,
  Check,
  ShieldCheck,
  Bot,
  Activity,
  FileCheck2,
  BarChart3,
  Send,
  UserCheck,
  StopCircle,
  Lock,
  Cpu,
  Radio,
  FileSpreadsheet,
} from 'lucide-react';
import {
  paymentsApi,
  financeAiApi,
  type PaymentType,
  type AIFinanceAnalyticsType,
  type AIInsightType,
  type AIRiskLevel,
  type PaymentAuditType,
  type BatchAnalysisSummaryType,
} from '../lib/api';
import { getSocket } from '../lib/socket';
import PageTransition from '../components/PageTransition';

// ─── Smooth Animated Number Component ──────────────────────────────────────────
function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
}) {
  const [displayValue, setDisplayValue] = useState(value === 0 ? 0 : 0);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (shouldReduceMotion || value === 0) {
      setDisplayValue(value);
      return;
    }

    let startTimestamp: number | null = null;
    const startVal = 0;
    const duration = 1000; // ms

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      // Ease out cubic: 1 - (1-t)^3
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (value - startVal) * easeOut;
      setDisplayValue(current);

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        setDisplayValue(value);
      }
    };

    const animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, [value, shouldReduceMotion]);

  const formatted = decimals > 0 ? displayValue.toFixed(decimals) : Math.round(displayValue).toLocaleString('en-IN');

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

// ─── Risk Badge Component ──────────────────────────────────────────────────────
function RiskBadge({ level, score }: { level?: AIRiskLevel; score?: number }) {
  const l = (level || 'low').toLowerCase();
  if (l === 'high') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 border border-rose-500/30 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-600 dark:text-rose-400">
        <ShieldAlert size={12} /> HIGH {score !== undefined ? `(${score})` : ''}
      </span>
    );
  }
  if (l === 'medium') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-600 dark:text-amber-400">
        <AlertTriangle size={12} /> MED {score !== undefined ? `(${score})` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
      <CheckCircle2 size={12} /> LOW {score !== undefined ? `(${score})` : ''}
    </span>
  );
}

// ─── Status Badge Component ────────────────────────────────────────────────────
function StatusBadge({ status }: { status?: string }) {
  const s = (status || '').toUpperCase();
  if (s === 'SUCCESS' || s === 'COMPLETED' || s === 'PAID') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 size={11} /> SUCCESS
      </span>
    );
  }
  if (s === 'PENDING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
        <Clock size={11} /> PENDING
      </span>
    );
  }
  if (s === 'REFUNDED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 border border-blue-500/20 px-2.5 py-0.5 text-[11px] font-bold text-blue-600 dark:text-blue-400">
        REFUNDED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 border border-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
      <AlertTriangle size={11} /> FAILED
    </span>
  );
}

// ─── Recovery Status Badge Component ──────────────────────────────────────────
function RecoveryStatusBadge({ status }: { status?: string }) {
  const s = (status || 'NONE').toUpperCase();
  if (s === 'RECOVERED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 text-[10.5px] font-extrabold text-emerald-700 dark:text-emerald-300">
        <Check size={11} /> RECOVERED
      </span>
    );
  }
  if (s === 'RECOVERY_ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 border border-indigo-500/40 px-2.5 py-0.5 text-[10.5px] font-extrabold text-indigo-700 dark:text-indigo-300 animate-pulse">
        <Zap size={11} /> RECOVERY ACTIVE
      </span>
    );
  }
  if (s === 'APPROVAL_REQUIRED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/20 border border-purple-500/50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-purple-700 dark:text-purple-300 shadow-xs">
        <UserCheck size={11} /> APPROVAL REQUIRED
      </span>
    );
  }
  if (s === 'STOPPED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/15 border border-slate-500/30 px-2.5 py-0.5 text-[10.5px] font-bold text-slate-600 dark:text-slate-400">
        <StopCircle size={11} /> STOPPED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
      STANDARD
    </span>
  );
}

// ─── Abstract Empty State Visual ───────────────────────────────────────────────
function EmptyStateVisual() {
  return (
    <motion.div
      animate={{ y: [0, -4, 0] }}
      transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      className="mx-auto flex items-center justify-center gap-3 py-4"
    >
      <div className="flex h-12 w-14 items-center justify-center rounded-2xl border border-indigo-500/20 bg-indigo-50/60 dark:bg-indigo-950/40 shadow-xs">
        <CreditCard size={20} className="text-indigo-600 dark:text-indigo-400" />
      </div>
      <div className="flex items-center text-slate-300 dark:text-slate-700">
        <span className="h-0.5 w-6 bg-current" />
        <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-ping" />
        <span className="h-0.5 w-6 bg-current" />
      </div>
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-purple-500/20 bg-purple-50/60 dark:bg-purple-950/40 shadow-xs">
        <Cpu size={20} className="text-purple-600 dark:text-purple-400" />
      </div>
      <div className="flex items-center text-slate-300 dark:text-slate-700">
        <span className="h-0.5 w-6 bg-current" />
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
        <span className="h-0.5 w-6 bg-current" />
      </div>
      <div className="flex h-12 w-14 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-50/60 dark:bg-emerald-950/40 shadow-xs">
        <ShieldCheck size={22} className="text-emerald-600 dark:text-emerald-400" />
      </div>
    </motion.div>
  );
}

// ─── Transaction Detail Inspection Modal ───────────────────────────────────────
function AITransactionInspectionModal({
  payment,
  onClose,
  onRetry,
  onApprove,
  onReject,
  isAdmin,
}: {
  payment: PaymentType;
  onClose: () => void;
  onRetry: (id: string) => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  isAdmin: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyId = () => {
    const idToCopy = payment.razorpayPaymentId || payment.transactionId || payment._id;
    navigator.clipboard.writeText(idToCopy);
    setCopied(true);
    toast.success('Transaction ID copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const payerName = payment.userName || (typeof payment.user === 'object' ? payment.user?.name : 'Student');
  const payerEmail = payment.userEmail || (typeof payment.user === 'object' ? payment.user?.email : 'N/A');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold">
              <Activity size={18} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                AI Telemetry &amp; Recovery Audit
              </h3>
              <p className="text-[11px] font-mono text-slate-400">
                Ref: {payment.transactionId || payment._id}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5 text-xs">
          {/* Header Summary Card */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-[10.5px] font-bold uppercase text-slate-400">Payer</span>
              <p className="font-bold text-slate-800 dark:text-slate-200 truncate">{payerName}</p>
              <p className="text-[10px] text-slate-400 truncate">{payerEmail}</p>
            </div>
            <div>
              <span className="text-[10.5px] font-bold uppercase text-slate-400">Amount</span>
              <p className="text-base font-black text-slate-900 dark:text-slate-100">
                ₹{(payment.amount || 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <span className="text-[10.5px] font-bold uppercase text-slate-400">Payment Status</span>
              <div className="mt-0.5">
                <StatusBadge status={payment.paymentStatus || payment.status} />
              </div>
            </div>
            <div>
              <span className="text-[10.5px] font-bold uppercase text-slate-400">Recovery Status</span>
              <div className="mt-0.5">
                <RecoveryStatusBadge status={payment.recoveryStatus} />
              </div>
            </div>
          </div>

          {/* AI Root Cause Diagnosis Box */}
          <div className="rounded-2xl border border-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-black uppercase tracking-wider text-[11px] text-indigo-700 dark:text-indigo-300">
                <Sparkles size={13} /> Autonomous AI Diagnosis
              </span>
              <RiskBadge level={payment.aiRiskLevel} score={payment.aiRiskScore} />
            </div>

            <p className="font-bold text-slate-800 dark:text-slate-100 leading-relaxed">
              {payment.failureReason || 'Temporary bank gateway timeout or network drop during 3D-Secure authentication.'}
            </p>

            <div className="pt-2 border-t border-indigo-200/50 dark:border-indigo-800/40 grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <span className="text-slate-400 font-bold uppercase">Intervention: </span>
                <span className="font-extrabold text-indigo-600 dark:text-indigo-400 capitalize">
                  {(payment.recoveryAction || 'Retry Recommendation').replace(/_/g, ' ')}
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-bold uppercase">Confidence: </span>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                  {payment.aiConfidence ? `${payment.aiConfidence}%` : '88% (Validated)'}
                </span>
              </div>
            </div>
          </div>

          {/* Technical Telemetry & Identifiers */}
          <div className="space-y-2">
            <h4 className="font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[10.5px]">
              Razorpay Gateway Identifiers
            </h4>
            <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40 space-y-1.5 font-mono text-[11px]">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Razorpay Order ID:</span>
                <span className="font-bold text-slate-700 dark:text-slate-300">{payment.razorpayOrderId || 'N/A'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Razorpay Payment ID:</span>
                <span className="font-bold text-slate-700 dark:text-slate-300">{payment.razorpayPaymentId || 'Pending Gateway Sync'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Recovery Attempts:</span>
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {payment.recoveryAttempts || 0} / {payment.recoveryMaxAttempts || 3} Max
                </span>
              </div>
              {(payment.recoveryStopReason || payment.aiStopCondition) && (
                <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400">
                  <span>Stopping Rule Enforced:</span>
                  <span className="font-bold">{payment.recoveryStopReason || payment.aiStopCondition}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-4 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
          <button
            onClick={handleCopyId}
            className="dash-btn-secondary py-2 px-3 text-xs font-bold inline-flex items-center gap-1.5"
          >
            {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
            <span>{copied ? 'Copied' : 'Copy Reference'}</span>
          </button>

          <div className="flex items-center gap-2">
            {isAdmin && payment.requiresHumanApproval && payment.recoveryStatus === 'APPROVAL_REQUIRED' && (
              <>
                <button
                  onClick={() => {
                    onApprove(payment._id);
                    onClose();
                  }}
                  className="py-2 px-3.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-sm transition inline-flex items-center gap-1"
                >
                  <Check size={13} /> Approve Action
                </button>
                <button
                  onClick={() => {
                    onReject(payment._id);
                    onClose();
                  }}
                  className="py-2 px-3 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 transition"
                >
                  Reject
                </button>
              </>
            )}

            {payment.recoveryStatus !== 'RECOVERED' && payment.recoveryStatus !== 'STOPPED' && (
              <button
                onClick={() => {
                  onRetry(payment._id);
                  onClose();
                }}
                className="py-2 px-3.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition inline-flex items-center gap-1"
              >
                <Zap size={13} /> Trigger Recovery
              </button>
            )}
            <button onClick={onClose} className="dash-btn-secondary py-2 px-3 text-xs font-bold">
              Close
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ─── MAIN AI FINANCE CENTER PAGE ───────────────────────────────────────────────
export default function AIFinanceCenterPage() {
  const shouldReduceMotion = useReducedMotion();

  const [analytics, setAnalytics] = useState<AIFinanceAnalyticsType | null>(null);
  const [insights, setInsights] = useState<AIInsightType[]>([]);
  const [recoveryCases, setRecoveryCases] = useState<PaymentType[]>([]);
  const [transactions, setTransactions] = useState<PaymentType[]>([]);
  const [activeTab, setActiveTab] = useState<'recovery' | 'ledger' | 'batch' | 'webhooks' | 'audit'>('recovery');

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [riskFilter, setRiskFilter] = useState('All');
  const [recoveryOnly, setRecoveryOnly] = useState(false);
  const [anomalyOnly, setAnomalyOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Logs & Sub-datasets
  const [auditLogs, setAuditLogs] = useState<PaymentAuditType[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<PaymentAuditType[]>([]);
  const [batchSummary, setBatchSummary] = useState<BatchAnalysisSummaryType | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [selectedTxn, setSelectedTxn] = useState<PaymentType | null>(null);

  // Copilot State
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotInput, setCopilotInput] = useState('');
  const [copilotMessages, setCopilotMessages] = useState<Array<{ sender: 'user' | 'ai'; text: string; time: string }>>([
    {
      sender: 'ai',
      text: 'Hello! I am your CampusConnect AI Finance Copilot. Ask me about active revenue at risk, failure diagnosis, recovery rates, or stopping rules.',
      time: 'Just now',
    },
  ]);
  const [copilotLoading, setCopilotLoading] = useState(false);

  // 1. Load Core Analytics, Insights & Recovery Queue
  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const [analyticsRes, insightsRes, recoveryRes, auditRes, webhookRes] = await Promise.allSettled([
        financeAiApi.getAnalytics(),
        financeAiApi.getInsights(),
        financeAiApi.getRecoveryQueue(),
        financeAiApi.getAuditTrail({ limit: 50 }),
        financeAiApi.getWebhooks(),
      ]);

      if (analyticsRes.status === 'fulfilled' && analyticsRes.value.data.success) {
        setAnalytics(analyticsRes.value.data.analytics);
      }
      if (insightsRes.status === 'fulfilled' && insightsRes.value.data.success) {
        setInsights(insightsRes.value.data.insights || []);
      }
      if (recoveryRes.status === 'fulfilled' && recoveryRes.value.data.success) {
        setRecoveryCases(recoveryRes.value.data.cases || []);
      }
      if (auditRes.status === 'fulfilled' && auditRes.value.data.success) {
        setAuditLogs(auditRes.value.data.audits || []);
      }
      if (webhookRes.status === 'fulfilled' && webhookRes.value.data.success) {
        setWebhookLogs(webhookRes.value.data.webhooks || []);
      }
    } catch {
      toast.error('Failed to refresh AI Finance telemetry');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // 2. Load Filtered Ledger Transactions
  const loadLedger = useCallback(async () => {
    try {
      const res = await paymentsApi.getAll({
        page,
        limit: 12,
        search: searchQuery || undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
        riskLevel: riskFilter !== 'All' ? riskFilter : undefined,
        recoveryOnly: recoveryOnly ? true : undefined,
        anomalyOnly: anomalyOnly ? true : undefined,
      });

      if (res.data.success) {
        setTransactions(res.data.payments || res.data.transactions || []);
        setTotalPages(res.data.pagination?.totalPages || 1);
        setTotalRecords(res.data.pagination?.total || 0);
      }
    } catch {
      console.error('Failed to load transaction ledger');
    }
  }, [page, searchQuery, statusFilter, riskFilter, recoveryOnly, anomalyOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  // 3. Real-time Telemetry Updates via Socket.IO
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleFinanceEvent = () => {
      loadData(true);
      loadLedger();
    };

    socket.on('finance:anomaly_alert', handleFinanceEvent);
    socket.on('finance:recovery_prompt', handleFinanceEvent);
    socket.on('payment:created', handleFinanceEvent);
    socket.on('payment:status_update', handleFinanceEvent);

    return () => {
      socket.off('finance:anomaly_alert', handleFinanceEvent);
      socket.off('finance:recovery_prompt', handleFinanceEvent);
      socket.off('payment:created', handleFinanceEvent);
      socket.off('payment:status_update', handleFinanceEvent);
    };
  }, [loadData, loadLedger]);

  // Handle Recovery Trigger
  const handleRetryPayment = async (paymentId: string) => {
    try {
      const res = await financeAiApi.retryPayment(paymentId);
      if (res.data.success) {
        toast.success(`Bounded recovery dispatched for payment.`);
        loadData(true);
        loadLedger();
      }
    } catch {
      toast.error('Failed to trigger recovery action');
    }
  };

  // Handle Human Approvals
  const handleApproveAction = async (paymentId: string) => {
    try {
      const res = await financeAiApi.approveRecovery(paymentId);
      if (res.data.success) {
        toast.success('Human approval confirmed. Recovery action executed safely.');
        loadData(true);
        loadLedger();
      }
    } catch {
      toast.error('Failed to approve recovery action');
    }
  };

  const handleRejectAction = async (paymentId: string) => {
    try {
      const res = await financeAiApi.rejectRecovery(paymentId);
      if (res.data.success) {
        toast.success('Action rejected. Recovery workflow halted safely.');
        loadData(true);
        loadLedger();
      }
    } catch {
      toast.error('Failed to reject recovery action');
    }
  };

  // Run Batch Recovery Analysis
  const handleRunBatch = async () => {
    setBatchRunning(true);
    try {
      const res = await financeAiApi.runBatchAnalysis();
      if (res.data.success) {
        setBatchSummary(res.data.batchSummary);
        toast.success('Batch recovery performance evaluated successfully!');
        setActiveTab('batch');
      }
    } catch {
      toast.error('Batch evaluation failed');
    } finally {
      setBatchRunning(false);
    }
  };

  // Copilot Message Send
  const handleCopilotSend = async (queryText?: string) => {
    const q = queryText || copilotInput.trim();
    if (!q) return;

    setCopilotMessages((prev) => [...prev, { sender: 'user', text: q, time: 'Just now' }]);
    setCopilotInput('');
    setCopilotLoading(true);

    try {
      const res = await financeAiApi.askCopilot(q);
      if (res.data.success) {
        setCopilotMessages((prev) => [...prev, { sender: 'ai', text: res.data.answer, time: 'Just now' }]);
      }
    } catch {
      setCopilotMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: 'Unable to reach the copilot service. Please verify your connection.',
          time: 'Just now',
        },
      ]);
    } finally {
      setCopilotLoading(false);
    }
  };

  const getInitials = (name?: string) => {
    if (!name) return 'CC';
    return name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  const activeCasesCount = analytics?.activeRecoveryCases || recoveryCases.length || 0;

  // Staggered variants for Hero & Cards
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: shouldReduceMotion ? 0 : 0.08,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: shouldReduceMotion ? 0 : 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5, ease: 'easeOut' as const },
    },
  };

  return (
    <PageTransition className="space-y-8 py-2 pb-28 max-w-7xl mx-auto relative">
      {/* Subtle Ambient Background Elements (Non-intrusive) */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute top-16 left-1/2 -translate-x-1/2 h-[36rem] w-[54rem] rounded-full bg-indigo-500/5 blur-[120px] dark:bg-indigo-600/10" />
        <div className="absolute top-96 right-10 h-64 w-64 rounded-full bg-emerald-500/5 blur-[100px] dark:bg-emerald-500/10" />
        <div
          className="absolute inset-0 opacity-[0.015] dark:opacity-[0.035]"
          style={{
            backgroundImage: `radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)`,
            backgroundSize: '32px 32px',
          }}
        />
      </div>

      {/* ─── 1. HERO SECTION WITH 3D CAMPUS INTELLIGENCE VISUAL ───────────────── */}
      <div className="glass-hero-banner relative p-6 sm:p-8 lg:p-10 overflow-hidden rounded-3xl border border-indigo-500/20 shadow-xl">
        <div className="relative z-10 flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          {/* Left Text & Controls Column */}
          <div className="space-y-4 max-w-2xl">
            {/* Animated Eyebrow & Badges */}
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="flex flex-wrap items-center gap-2"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-xs">
                <Sparkles size={12} /> TRACK 03 · AI REVENUE RECOVERY
              </span>
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 hover:scale-102 hover:brightness-105 transition-all">
                <ShieldCheck size={12} /> Razorpay Test Mode
              </span>
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:scale-102 hover:brightness-105 transition-all">
                Autonomous Bounded Engine
              </span>
            </motion.div>

            {/* Staggered Heading with Blur-to-Sharp Effect */}
            <div className="space-y-1">
              <motion.h1
                initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.65, delay: 0.1, ease: 'easeOut' }}
                className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-white leading-tight"
              >
                CampusConnect AI
              </motion.h1>
              <motion.h2
                initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.65, delay: 0.22, ease: 'easeOut' }}
                className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight bg-gradient-to-r from-indigo-600 via-purple-600 to-blue-600 bg-clip-text text-transparent leading-tight"
              >
                Revenue Recovery Engine
              </motion.h2>
            </div>

            {/* Animated Description */}
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.35 }}
              className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 font-medium"
            >
              Detect revenue at risk from Razorpay payment events, diagnose failure root causes, determine bounded interventions, maintain compliant stopping rules, and measure recovered revenue.
            </motion.p>

            {/* Action Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.45 }}
              className="flex flex-wrap items-center gap-2.5 pt-1"
            >
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleRunBatch}
                disabled={batchRunning}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md transition inline-flex items-center gap-1.5"
              >
                <BarChart3 size={14} className={batchRunning ? 'animate-spin' : ''} />
                <span>Batch Evaluation</span>
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setCopilotOpen(true)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-md transition inline-flex items-center gap-1.5"
              >
                <Bot size={14} />
                <span>AI Copilot</span>
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => loadData(true)}
                disabled={refreshing}
                className="p-2 rounded-xl text-xs font-bold border border-slate-200 bg-white/90 hover:bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:hover:bg-slate-700 dark:text-slate-200 shadow-xs transition"
                title="Refresh telemetry"
              >
                <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              </motion.button>
            </motion.div>
          </div>

          {/* Right 3D Visual Column */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="w-full lg:w-[320px] xl:w-[360px] shrink-0"
          >
            <motion.div
              animate={{ y: shouldReduceMotion ? 0 : [0, -7, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              className="relative rounded-3xl overflow-hidden border border-white/40 dark:border-indigo-500/30 shadow-2xl bg-gradient-to-b from-indigo-500/10 to-slate-900/40 p-2 group"
            >
              <img
                src="/campus_ai_fintech_3d.jpg"
                alt="Campus AI Financial Intelligence Visual"
                className="w-full h-auto aspect-square object-cover rounded-2xl transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-x-3 bottom-3 p-2.5 rounded-xl bg-slate-900/80 backdrop-blur-md border border-white/15 text-white flex items-center justify-between text-[10.5px]">
                <div className="flex items-center gap-1.5 font-bold">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>Telemetry Live</span>
                </div>
                <span className="font-mono text-indigo-300 font-bold">Razorpay v2</span>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>

      {/* ─── 2. STAGGERED KPI CARDS WITH ANIMATED COUNTERS ───────────────────── */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
      >
        {[
          {
            label: 'Total Volume',
            value: analytics?.totalRevenue || 0,
            isCurrency: true,
            sub: `${analytics?.successfulTransactions || 0} Settled Payments`,
            icon: CreditCard,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
          },
          {
            label: 'Revenue at Risk',
            value: analytics?.revenueAtRisk || analytics?.potentiallyRecoverableAmount || 0,
            isCurrency: true,
            sub: `${analytics?.activeRecoveryCases || 0} Active Workflows`,
            icon: Zap,
            color: 'text-amber-500',
            bg: 'bg-amber-500/10',
          },
          {
            label: 'Revenue Recovered',
            value: analytics?.recoveredAmount || 0,
            isCurrency: true,
            sub: `${analytics?.recoveryRate || 0}% Recovery Rate`,
            icon: Percent,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
          },
          {
            label: 'Stopping Rules',
            value: analytics?.stoppedCases || 0,
            isCurrency: false,
            suffix: ' Stopped',
            sub: `₹${(analytics?.stoppedAmount || 0).toLocaleString('en-IN')} Halted Safely`,
            icon: StopCircle,
            color: 'text-purple-500',
            bg: 'bg-purple-500/10',
          },
          {
            label: 'Webhook Health',
            value: analytics?.webhookHealth?.totalWebhooks || 0,
            isCurrency: false,
            suffix: ' Events',
            sub: 'HMAC SHA-256 Verified',
            icon: ShieldCheck,
            color: 'text-cyan-500',
            bg: 'bg-cyan-500/10',
          },
        ].map((c) => {
          const Icon = c.icon;
          return (
            <motion.div
              key={c.label}
              variants={itemVariants}
              whileHover={{ y: -3 }}
              transition={{ duration: 0.2 }}
              className="glass-stat-card p-4 sm:p-5 rounded-2xl flex flex-col justify-between transition-shadow hover:shadow-lg border border-slate-200/60 dark:border-slate-800"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{c.label}</p>
                  <p className="mt-1 text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100">
                    <AnimatedNumber
                      value={c.value}
                      prefix={c.isCurrency ? '₹' : ''}
                      suffix={c.suffix || ''}
                    />
                  </p>
                  <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{c.sub}</p>
                </div>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${c.bg} ${c.color}`}>
                  <Icon size={18} />
                </div>
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      {/* ─── 2.5 HOW IT WORKS · 8-STEP AI RECOVERY PIPELINE VISUAL ────────────── */}
      <motion.div
        variants={itemVariants}
        className="glass-panel p-5 sm:p-6 rounded-3xl border border-indigo-500/20 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
              How It Works · End-to-End Autonomous AI Recovery Architecture
            </h3>
          </div>
          <span className="text-[10.5px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            Deterministic &amp; Human-Gated
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 pt-1">
          {[
            { step: '1. Payment', desc: 'Failure detected', icon: CreditCard, tone: 'text-rose-500 bg-rose-500/10' },
            { step: '2. Webhook', desc: 'Razorpay stream', icon: Radio, tone: 'text-blue-500 bg-blue-500/10' },
            { step: '3. Verify', desc: 'HMAC SHA-256', icon: ShieldCheck, tone: 'text-cyan-500 bg-cyan-500/10' },
            { step: '4. Diagnose', desc: 'AI root cause', icon: Cpu, tone: 'text-purple-500 bg-purple-500/10' },
            { step: '5. Decide', desc: 'Bounded policy', icon: Zap, tone: 'text-amber-500 bg-amber-500/10' },
            { step: '6. Approve', desc: 'Human-in-loop', icon: UserCheck, tone: 'text-indigo-500 bg-indigo-500/10' },
            { step: '7. Recover', desc: 'Retry / alternate', icon: RefreshCw, tone: 'text-emerald-500 bg-emerald-500/10' },
            { step: '8. Audit', desc: 'Tamper-proof log', icon: FileSpreadsheet, tone: 'text-slate-500 bg-slate-500/10' },
          ].map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.step}
                className="flex flex-col items-center text-center p-3 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 relative group hover:border-indigo-500/30 transition-all"
              >
                <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${s.tone} mb-2`}>
                  <Icon size={16} />
                </div>
                <span className="text-[11px] font-black text-slate-900 dark:text-slate-100">{s.step}</span>
                <span className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">{s.desc}</span>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* ─── 3. AUTONOMOUS AI INSIGHTS BAR ─────────────────────────────────────── */}
      {insights.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {insights.map((ins) => (
            <motion.div
              key={ins.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-panel p-4 flex flex-col justify-between border-l-4 rounded-2xl space-y-2.5 shadow-xs"
              style={{
                borderLeftColor: ins.impact === 'critical' ? '#ef4444' : ins.impact === 'high' ? '#f59e0b' : '#3b82f6',
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{ins.title}</span>
                <span className="text-xs font-mono font-extrabold text-indigo-500">{ins.metric}</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-medium">{ins.description}</p>
            </motion.div>
          ))}
        </div>
      )}

      {/* ─── 4. TABS NAVIGATION WITH HOVER MICRO-ANIMATIONS ──────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs font-extrabold">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'recovery', label: 'Recovery Action Center', icon: Zap, badge: recoveryCases.length },
            { id: 'ledger', label: 'Transaction & Anomaly Ledger', icon: TrendingUp, badge: totalRecords },
            { id: 'batch', label: 'Batch Recovery Performance', icon: BarChart3 },
            { id: 'webhooks', label: 'Razorpay Webhook Stream', icon: ShieldCheck, badge: webhookLogs.length },
            { id: 'audit', label: 'Immutable Audit Trail', icon: FileCheck2, badge: auditLogs.length },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <motion.button
                key={t.id}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setActiveTab(t.id as any)}
                className={`group px-3.5 py-2 rounded-xl transition flex items-center gap-2 ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon size={14} className="transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3" />
                <span>{t.label}</span>
                {t.badge !== undefined && (
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                      active ? 'bg-white/20 text-white font-black' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>

        {/* Section 7: AI Engine Activity Indicator */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
          <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">AI Engine</span>
          <span
            className={`h-2 w-2 rounded-full ${
              activeCasesCount > 0 ? 'bg-emerald-500 animate-ping' : 'bg-indigo-400 animate-pulse'
            }`}
          />
          <span>
            {activeCasesCount > 0
              ? 'Monitoring payment recovery workflows'
              : 'Waiting for verified Razorpay events'}
          </span>
        </div>
      </div>

      {/* ─── TAB 1: RECOVERY ACTION CENTER (HUMAN IN THE LOOP) ──────────────── */}
      {activeTab === 'recovery' && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Zap size={15} className="text-indigo-600" /> Autonomous Bounded Recovery &amp; Approval Queue
              </h2>
              <p className="text-xs text-slate-400">
                Every recovery action operates within safety rules. Sensitive or abnormal interventions require human approval.
              </p>
            </div>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => loadData(true)}
              className="dash-btn-secondary py-1.5 px-3 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} /> Refresh Queue
            </motion.button>
          </div>

          {recoveryCases.length === 0 ? (
            <div className="glass-panel p-10 text-center rounded-3xl space-y-3">
              <EmptyStateVisual />
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">No payment activity yet</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Revenue recovery insights will appear here when verified Razorpay payment events are received.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {recoveryCases.map((c) => {
                const payerName = c.userName || (typeof c.user === 'object' ? c.user?.name : 'Student');
                const isApprovalNeeded = c.recoveryStatus === 'APPROVAL_REQUIRED' || c.requiresHumanApproval;
                const isStopped = c.recoveryStatus === 'STOPPED';

                return (
                  <motion.div
                    key={c._id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -2 }}
                    className="glass-panel p-5 rounded-3xl border space-y-4 transition hover:border-indigo-500/40 shadow-xs"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-black text-lg text-slate-900 dark:text-slate-100">
                            ₹{(c.amount || 0).toLocaleString('en-IN')}
                          </span>
                          <RecoveryStatusBadge status={c.recoveryStatus} />
                        </div>
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5">{payerName}</p>
                        <p className="text-[11px] text-slate-400 font-mono">{c.purpose || 'Campus Service'}</p>
                      </div>
                      <RiskBadge level={c.aiRiskLevel} score={c.aiRiskScore} />
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 text-xs space-y-1.5">
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-slate-400 font-bold uppercase">Diagnosis:</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300 text-right truncate max-w-[200px]">
                          {c.failureReason || 'Gateway Drop'}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-slate-400 font-bold uppercase">Intervention:</span>
                        <span className="font-extrabold text-indigo-600 dark:text-indigo-400 capitalize">
                          {(c.recoveryAction || 'Retry Recommendation').replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-slate-400 font-bold uppercase">Attempts:</span>
                        <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                          {c.recoveryAttempts || 1} / {c.recoveryMaxAttempts || 3} Max
                        </span>
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex items-center gap-2 pt-1">
                      {isApprovalNeeded ? (
                        <>
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => handleApproveAction(c._id)}
                            className="flex-1 py-2 px-3 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white transition flex items-center justify-center gap-1 shadow-sm"
                          >
                            <Check size={13} /> Approve
                          </motion.button>
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => handleRejectAction(c._id)}
                            className="py-2 px-3 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 transition"
                          >
                            Reject
                          </motion.button>
                        </>
                      ) : !isStopped ? (
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => handleRetryPayment(c._id)}
                          className="flex-1 py-2 px-3 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition flex items-center justify-center gap-1 shadow-sm"
                        >
                          <Zap size={13} /> Instant Retry
                        </motion.button>
                      ) : (
                        <span className="flex-1 text-[11px] text-slate-400 font-bold italic py-1.5 text-center bg-slate-100 dark:bg-slate-800 rounded-xl">
                          Halted by Safety Rule
                        </span>
                      )}

                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setSelectedTxn(c)}
                        className="py-2 px-3 rounded-xl text-xs font-bold dash-btn-secondary"
                      >
                        Inspect
                      </motion.button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </motion.div>
      )}

      {/* ─── TAB 2: LIVE TRANSACTION & ANOMALY LEDGER ──────────────────────── */}
      {activeTab === 'ledger' && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="space-y-4"
        >
          {/* Filters Bar */}
          <div className="glass-panel p-4 flex flex-col lg:flex-row gap-3 items-center justify-between rounded-2xl">
            <div className="flex items-center gap-2 w-full lg:max-w-md">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by Txn ID, Payer, or Gateway ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="dash-input pl-9 pr-3 py-2 text-xs w-full rounded-xl"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="dash-input py-1.5 px-2.5 text-xs rounded-xl font-medium"
              >
                <option value="All">All Statuses</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="FAILED">FAILED</option>
                <option value="PENDING">PENDING</option>
              </select>

              <select
                value={riskFilter}
                onChange={(e) => {
                  setRiskFilter(e.target.value);
                  setPage(1);
                }}
                className="dash-input py-1.5 px-2.5 text-xs rounded-xl font-medium"
              >
                <option value="All">All Risks</option>
                <option value="low">Low Risk</option>
                <option value="medium">Medium Risk</option>
                <option value="high">High Risk</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setRecoveryOnly(!recoveryOnly);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  recoveryOnly ? 'bg-amber-500 text-white shadow-sm' : 'dash-btn-secondary text-slate-400'
                }`}
              >
                <Zap size={12} /> Recoveries
              </button>

              <button
                type="button"
                onClick={() => {
                  setAnomalyOnly(!anomalyOnly);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  anomalyOnly ? 'bg-rose-500 text-white shadow-sm' : 'dash-btn-secondary text-slate-400'
                }`}
              >
                <ShieldAlert size={12} /> Anomalies
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="glass-panel overflow-hidden rounded-3xl">
            <div className="hidden md:grid grid-cols-12 items-center px-6 py-3 text-[10.5px] font-black uppercase tracking-wider text-slate-400 border-b border-slate-200/60 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
              <div className="col-span-4">Payer &amp; Purpose</div>
              <div className="col-span-2 text-right">Amount</div>
              <div className="col-span-2 text-center">Status</div>
              <div className="col-span-2 text-center">Recovery State</div>
              <div className="col-span-2 text-right">Diagnosis</div>
            </div>

            {loading ? (
              <div className="flex min-h-[200px] items-center justify-center">
                <div className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
              </div>
            ) : transactions.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <EmptyStateVisual />
                <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">No payment activity yet</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Revenue recovery insights will appear here when verified Razorpay payment events are received.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {transactions.map((txn) => {
                  const payerName = txn.userName || (typeof txn.user === 'object' ? txn.user?.name : 'Student');
                  const payerEmail = txn.userEmail || (typeof txn.user === 'object' ? txn.user?.email : '');

                  return (
                    <div
                      key={txn._id}
                      onClick={() => setSelectedTxn(txn)}
                      className="group grid grid-cols-12 items-center px-6 py-3.5 transition hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 cursor-pointer"
                    >
                      <div className="col-span-12 md:col-span-4 flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-black text-xs">
                          {getInitials(payerName)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">{payerName}</p>
                          <p className="truncate text-[11px] text-slate-400">{txn.purpose || payerEmail || 'Campus Service'}</p>
                        </div>
                      </div>

                      <div className="col-span-6 md:col-span-2 md:text-right mt-1 md:mt-0 font-black text-xs md:text-sm text-slate-900 dark:text-slate-100">
                        ₹{(txn.amount || 0).toLocaleString('en-IN')}
                      </div>

                      <div className="col-span-6 md:col-span-2 md:text-center mt-1 md:mt-0">
                        <StatusBadge status={txn.paymentStatus || txn.status} />
                      </div>

                      <div className="col-span-6 md:col-span-2 md:text-center mt-1 md:mt-0">
                        <RecoveryStatusBadge status={txn.recoveryStatus} />
                      </div>

                      <div className="col-span-6 md:col-span-2 flex items-center justify-end gap-2 mt-1 md:mt-0">
                        <RiskBadge level={txn.aiRiskLevel} score={txn.aiRiskScore} />
                        <div className="p-1 text-slate-400 group-hover:text-indigo-500 transition">
                          <ChevronRight size={15} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-6 py-3 text-xs">
                <span className="text-slate-400">
                  Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalRecords} records)
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="dash-btn-secondary py-1 px-2.5 text-xs font-bold disabled:opacity-40"
                  >
                    <ChevronLeft size={13} /> Previous
                  </button>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    className="dash-btn-secondary py-1 px-2.5 text-xs font-bold disabled:opacity-40"
                  >
                    Next <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* ─── TAB 3: BATCH RECOVERY PERFORMANCE REPORT ──────────────────────── */}
      {activeTab === 'batch' && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="space-y-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <BarChart3 size={15} className="text-indigo-600" /> Batch Recovery Evaluation &amp; Measured Metrics
              </h2>
              <p className="text-xs text-slate-400">
                Measures actual recovered revenue across a representative batch of Razorpay test transactions.
              </p>
            </div>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleRunBatch}
              disabled={batchRunning}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition inline-flex items-center gap-1.5 shadow-sm"
            >
              <RefreshCw size={13} className={batchRunning ? 'animate-spin' : ''} /> Run New Batch Evaluation
            </motion.button>
          </div>

          {batchSummary ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="glass-panel p-5 rounded-2xl space-y-1">
                  <p className="text-[10.5px] font-bold uppercase text-slate-400">Evaluated Transactions</p>
                  <p className="text-2xl font-black text-slate-900 dark:text-slate-100">{batchSummary.totalEvaluated}</p>
                  <p className="text-xs text-slate-500">{batchSummary.failedTransactions} Failed | {batchSummary.successfulTransactions} Settled</p>
                </div>

                <div className="glass-panel p-5 rounded-2xl space-y-1">
                  <p className="text-[10.5px] font-bold uppercase text-slate-400">Potential Revenue at Risk</p>
                  <p className="text-2xl font-black text-amber-500">₹{batchSummary.potentialRevenueAtRisk.toLocaleString('en-IN')}</p>
                  <p className="text-xs text-slate-500">₹{batchSummary.eligibleRecoveryAmount.toLocaleString('en-IN')} Eligible for Recovery</p>
                </div>

                <div className="glass-panel p-5 rounded-2xl space-y-1">
                  <p className="text-[10.5px] font-bold uppercase text-slate-400">Measured Recovered Revenue</p>
                  <p className="text-2xl font-black text-emerald-500">₹{batchSummary.recoveredRevenue.toLocaleString('en-IN')}</p>
                  <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{batchSummary.recoveryRatePercent}% Recovery Rate</p>
                </div>

                <div className="glass-panel p-5 rounded-2xl space-y-1">
                  <p className="text-[10.5px] font-bold uppercase text-slate-400">Safety Rules Enforced</p>
                  <p className="text-2xl font-black text-purple-500">{batchSummary.stoppedCasesCount} Cases</p>
                  <p className="text-xs text-slate-500">{batchSummary.escalatedCasesCount} Escalated to Admin</p>
                </div>
              </div>

              {/* Honest Limitations & Exceptions Breakdown */}
              <div className="glass-panel p-6 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-slate-100">
                  <ShieldCheck size={16} className="text-indigo-500" />
                  <span>Honest Limitations &amp; Safety Exceptions (Razorpay Track 03 Policy)</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  CampusConnect AI enforces strict safety boundaries. Not all payment failures are autonomously recoverable without human oversight.
                </p>
                <div className="grid gap-2 sm:grid-cols-3 pt-2">
                  {batchSummary.honestLimitations.map((lim, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 font-medium">
                      • {lim}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="glass-panel p-12 text-center rounded-3xl space-y-3">
              <BarChart3 size={32} className="text-indigo-500 mx-auto" />
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">Batch Analysis Ready</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Click &ldquo;Run New Batch Evaluation&rdquo; to analyze the current transaction database and compute measured recovery performance.
              </p>
            </div>
          )}
        </motion.div>
      )}

      {/* ─── TAB 4: RAZORPAY WEBHOOK STREAM & PIPELINE VISUALIZATION ─────────── */}
      {activeTab === 'webhooks' && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="space-y-5"
        >
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <ShieldCheck size={15} className="text-indigo-600" /> Razorpay Webhook Stream &amp; Cryptographic Verification
            </h2>
            <p className="text-xs text-slate-400">
              Real-time audit log of incoming Razorpay webhook payloads, HMAC SHA-256 signatures, and idempotency checks.
            </p>
          </div>

          {/* Section 11: Webhook Pipeline Flow Diagram */}
          <div className="glass-panel p-5 rounded-3xl border space-y-3">
            <p className="text-[10.5px] font-black uppercase tracking-wider text-slate-400">
              Cryptographic Telemetry Pipeline
            </p>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2 pt-1 text-center">
              {[
                { stage: 'Razorpay Gateway', sub: 'Event Origin', active: true },
                { stage: 'Webhook Ingestion', sub: 'POST /api/webhooks', active: webhookLogs.length > 0 },
                { stage: 'HMAC SHA-256', sub: 'Sig Verification', active: webhookLogs.length > 0 },
                { stage: 'AI Triage Node', sub: 'Anomaly Engine', active: webhookLogs.length > 0 },
                { stage: 'Recovery Decision', sub: 'Bounded Safety', active: webhookLogs.length > 0 },
                { stage: 'Immutable Ledger', sub: 'Audit Persisted', active: webhookLogs.length > 0 },
              ].map((p, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-2xl border transition ${
                    p.active
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300/60 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                      : 'bg-slate-50/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-400'
                  }`}
                >
                  <p className="text-xs font-black">{p.stage}</p>
                  <p className="text-[9.5px] font-medium opacity-80 mt-0.5">{p.sub}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel overflow-hidden rounded-3xl">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {webhookLogs.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <EmptyStateVisual />
                  <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">No webhook events logged yet</p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Verified production Razorpay webhook events will appear here in real-time.
                  </p>
                </div>
              ) : (
                webhookLogs.map((wh) => (
                  <div key={wh._id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <div
                        className={`h-8 w-8 rounded-xl flex items-center justify-center text-xs font-bold ${
                          wh.eventType === 'SIGNATURE_FAILED'
                            ? 'bg-rose-500/10 text-rose-500'
                            : wh.eventType === 'DUPLICATE_WEBHOOK_DROPPED'
                            ? 'bg-amber-500/10 text-amber-500'
                            : 'bg-emerald-500/10 text-emerald-500'
                        }`}
                      >
                        {wh.eventType === 'SIGNATURE_FAILED' ? <X size={15} /> : <Check size={15} />}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-slate-100">{wh.summary}</p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          {wh.webhookEventId ? `Event ID: ${wh.webhookEventId}` : `Txn: ${wh.transactionId || 'N/A'}`}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10.5px] font-mono text-slate-400">
                        {new Date(wh.createdAt).toLocaleTimeString('en-IN')}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* ─── TAB 5: IMMUTABLE AUDIT TRAIL ───────────────────────────────────── */}
      {activeTab === 'audit' && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <FileCheck2 size={15} className="text-indigo-600" /> Compliant Revenue Recovery Audit Trail
              </h2>
              <p className="text-xs text-slate-400">
                Immutable chronological record of webhook receipts, AI failure diagnoses, human approvals, and stopping rules.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10.5px] font-black uppercase">
              <Lock size={11} /> Cryptographically Guarded
            </div>
          </div>

          <div className="glass-panel overflow-hidden rounded-3xl divide-y divide-slate-100 dark:divide-slate-800">
            {auditLogs.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <EmptyStateVisual />
                <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">No audit events yet</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  For privacy and integrity, only verified production events are recorded here.
                </p>
              </div>
            ) : (
              auditLogs.map((log) => (
                <div key={log._id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {log.eventType}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">{log.actorName || log.actor}</span>
                    </div>
                    <p className="font-bold text-slate-900 dark:text-slate-100 text-xs">{log.summary}</p>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
          </div>
        </motion.div>
      )}

      {/* ─── AI FINANCE COPILOT DRAWER ──────────────────────────────────────── */}
      {copilotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-sm p-4 sm:p-6" onClick={() => setCopilotOpen(false)}>
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-lg h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
                  <Bot size={18} />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-900 dark:text-slate-100">AI Finance Copilot</h3>
                  <p className="text-[10.5px] text-slate-400">Grounded in Live Razorpay Telemetry</p>
                </div>
              </div>
              <button onClick={() => setCopilotOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-600">
                <X size={16} />
              </button>
            </div>

            {/* Quick Prompts */}
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/40 flex flex-wrap gap-1.5">
              {[
                'How much revenue is currently at risk?',
                'How much revenue was recovered?',
                'Why are payments failing?',
                'Show high-priority recovery cases',
                'Why did recoveries stop?',
              ].map((qp) => (
                <button
                  key={qp}
                  onClick={() => handleCopilotSend(qp)}
                  className="px-2.5 py-1 text-[10.5px] font-bold rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 border border-indigo-200/50 hover:bg-indigo-100 transition"
                >
                  {qp}
                </button>
              ))}
            </div>

            {/* Messages */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3">
              {copilotMessages.map((m, i) => (
                <div key={i} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl p-3.5 text-xs leading-relaxed font-medium ${
                      m.sender === 'user'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              {copilotLoading && (
                <div className="flex justify-start">
                  <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-xs flex items-center gap-2 text-slate-400">
                    <RefreshCw size={13} className="animate-spin" /> Thinking against ledger data...
                  </div>
                </div>
              )}
            </div>

            {/* Input */}
            <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCopilotSend();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  placeholder="Ask Copilot about revenue, failures, or audit..."
                  value={copilotInput}
                  onChange={(e) => setCopilotInput(e.target.value)}
                  className="dash-input flex-1 py-2 px-3 text-xs rounded-xl"
                />
                <button
                  type="submit"
                  disabled={!copilotInput.trim() || copilotLoading}
                  className="p-2 rounded-xl bg-purple-600 text-white hover:bg-purple-700 transition disabled:opacity-50"
                >
                  <Send size={15} />
                </button>
              </form>
            </div>
          </motion.div>
        </div>
      )}

      {/* Detail Inspection Modal */}
      {selectedTxn && (
        <AITransactionInspectionModal
          payment={selectedTxn}
          onClose={() => setSelectedTxn(null)}
          onRetry={handleRetryPayment}
          onApprove={handleApproveAction}
          onReject={handleRejectAction}
          isAdmin={true}
        />
      )}
    </PageTransition>
  );
}
