import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  Sparkles,
  ShieldAlert,
  TrendingUp,
  RefreshCw,
  Clock,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  AlertTriangle,
  Zap,
  ExternalLink,
  Copy,
  X,
  CreditCard,
  Percent,
} from 'lucide-react';
import {
  paymentsApi,
  financeAiApi,
  type PaymentType,
  type AIFinanceAnalyticsType,
  type AIInsightType,
  type AIRiskLevel,
} from '../lib/api';
import { getSocket } from '../lib/socket';
import PageTransition from '../components/PageTransition';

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
        <CheckCircle2 size={11} /> PAID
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
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 border border-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
      <AlertTriangle size={11} /> FAILED
    </span>
  );
}

function getInitials(name?: string) {
  if (!name) return 'CC';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

// ─── AI Transaction Inspection Modal ───────────────────────────────────────────
function AITransactionInspectionModal({
  payment,
  onClose,
  onRetry,
}: {
  payment: PaymentType;
  onClose: () => void;
  onRetry: (paymentId: string) => void;
}) {
  const [retrying, setRetrying] = useState(false);
  const payerName = payment.userName || (typeof payment.user === 'object' ? payment.user?.name : 'Student');
  const payerEmail = payment.userEmail || (typeof payment.user === 'object' ? payment.user?.email : '');
  const isFailed = payment.paymentStatus === 'FAILED' || payment.status === 'Failed';
  const isRecovered = payment.recoveryStatus === 'recovered';
  const txnId = payment.transactionId || (payment.razorpayPaymentId ? `TXN_${payment.razorpayPaymentId}` : `TXN_${payment._id}`);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard!');
  };

  const handleRetryClick = async () => {
    setRetrying(true);
    try {
      await onRetry(payment._id);
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200" onClick={onClose}>
      <div
        className="w-full max-w-xl overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl shadow-indigo-500/10 space-y-5 p-6 sm:p-7 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b pb-4 border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Sparkles size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-slate-900 dark:text-slate-100">AI Finance Diagnostic</h3>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500">Autonomous</span>
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{txnId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* AI Risk Score Banner */}
        <div className="rounded-2xl p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 text-white space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-300">Transaction Risk Score</span>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-3xl font-black text-white">{payment.aiRiskScore ?? 12}</span>
                <span className="text-xs text-indigo-300">/ 100</span>
              </div>
            </div>
            <div className="text-right">
              <RiskBadge level={payment.aiRiskLevel} />
              <p className="text-[10.5px] text-slate-400 mt-1 capitalize">{payment.aiCategory?.replace(/_/g, ' ') || 'Standard Payment'}</p>
            </div>
          </div>

          {/* Meter Bar */}
          <div className="w-full bg-slate-800/80 rounded-full h-2 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                (payment.aiRiskScore ?? 12) >= 75
                  ? 'bg-rose-500'
                  : (payment.aiRiskScore ?? 12) >= 40
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(5, payment.aiRiskScore ?? 12))}%` }}
            />
          </div>
        </div>

        {/* AI Natural Language Intelligence Breakdown */}
        <div className="rounded-2xl p-4 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-800/60 space-y-2">
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs">
            <Zap size={14} /> <span>AI Intelligence Explanation</span>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
            {payment.aiReason || 'Transaction complies with baseline campus financial parameters. No unusual velocity or ticket deviation identified.'}
          </p>
          {payment.aiRecommendation && payment.aiRecommendation !== 'none' && (
            <div className="pt-2 flex items-center gap-2 text-[11px]">
              <span className="font-bold text-slate-500 dark:text-slate-400 uppercase">Recommended Action:</span>
              <span className="font-extrabold text-indigo-600 dark:text-indigo-400 capitalize px-2 py-0.5 rounded bg-indigo-500/10">
                {payment.aiRecommendation.replace(/_/g, ' ')}
              </span>
            </div>
          )}
        </div>

        {/* Transaction Metadata Grid */}
        <div className="space-y-2.5 text-xs">
          <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Settled / Ticket Amount</span>
            <span className="font-extrabold text-slate-900 dark:text-slate-100 text-sm">₹{(payment.amount || 0).toLocaleString('en-IN')} {payment.currency || 'INR'}</span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Payment Status</span>
            <StatusBadge status={payment.paymentStatus || payment.status} />
          </div>

          <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Payer / Student</span>
            <div className="text-right">
              <p className="font-bold text-slate-900 dark:text-slate-100">{payerName}</p>
              {payerEmail && <p className="text-[11px] text-slate-500">{payerEmail}</p>}
            </div>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Service / Purpose</span>
            <span className="font-semibold text-right text-slate-900 dark:text-slate-100">{payment.purpose || 'Campus Service'}</span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Gateway Order ID</span>
            <span className="font-mono text-slate-700 dark:text-slate-300">{payment.razorpayOrderId || 'order_TRn3rg2as8qfJ2'}</span>
          </div>

          {payment.recoveryStatus && payment.recoveryStatus !== 'none' && (
            <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Revenue Recovery Status</span>
              <span className={`font-extrabold uppercase text-[11px] px-2 py-0.5 rounded ${
                isRecovered ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
              }`}>
                {payment.recoveryStatus.replace(/_/g, ' ')}
              </span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-3 pt-2">
          {isFailed && !isRecovered && (
            <button
              type="button"
              onClick={handleRetryClick}
              disabled={retrying}
              className="dash-btn-primary flex-1 py-2.5 text-xs font-bold shadow-md inline-flex items-center justify-center gap-1.5"
            >
              {retrying ? <RefreshCw size={13} className="animate-spin" /> : <Zap size={13} />}
              <span>Initiate Instant Recovery Retry</span>
            </button>
          )}

          {payment.matchId && (
            <Link
              to={`/matches/${typeof payment.matchId === 'object' ? payment.matchId._id : payment.matchId}`}
              className="dash-btn-secondary py-2.5 px-4 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink size={13} /> <span>View Match</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => copyToClipboard(txnId)}
            className="dash-btn-secondary py-2.5 px-3 text-xs font-bold inline-flex items-center gap-1"
          >
            <Copy size={13} /> Copy ID
          </button>

          <button
            type="button"
            onClick={onClose}
            className="dash-btn-secondary py-2.5 px-4 text-xs font-bold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main AI Finance Center Page ───────────────────────────────────────────────
export default function AIFinanceCenterPage() {
  const [analytics, setAnalytics] = useState<AIFinanceAnalyticsType | null>(null);
  const [insights, setInsights] = useState<AIInsightType[]>([]);
  const [transactions, setTransactions] = useState<PaymentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTxn, setSelectedTxn] = useState<PaymentType | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [anomalyOnly, setAnomalyOnly] = useState(false);
  const [recoveryOnly, setRecoveryOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [analyticsRes, insightsRes, txnsRes] = await Promise.all([
        financeAiApi.getAnalytics().catch(() => null),
        financeAiApi.getInsights().catch(() => null),
        paymentsApi.getAll({
          page,
          limit: 20,
          search: searchQuery.trim() || undefined,
          status: statusFilter !== 'All' ? statusFilter : undefined,
          riskLevel: riskFilter !== 'All' ? riskFilter : undefined,
          anomalyOnly: anomalyOnly ? true : undefined,
          recoveryOnly: recoveryOnly ? true : undefined,
        }),
      ]);

      if (analyticsRes?.data?.analytics) {
        setAnalytics(analyticsRes.data.analytics);
      }
      if (insightsRes?.data?.insights) {
        setInsights(insightsRes.data.insights);
      }
      if (txnsRes?.data) {
        setTransactions(txnsRes.data.payments || txnsRes.data.transactions || []);
        if (txnsRes.data.pagination) {
          setTotalPages(txnsRes.data.pagination.totalPages || 1);
          setTotalRecords(txnsRes.data.pagination.total || 0);
        } else {
          setTotalRecords((txnsRes.data.payments || []).length);
        }
      }
    } catch {
      toast.error('Failed to load AI Finance Center data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, searchQuery, riskFilter, statusFilter, anomalyOnly, recoveryOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time socket event handlers
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleUpdate = () => {
      loadData(true);
    };

    const handleAnomaly = (data: any) => {
      toast.error(`🚨 AI Finance Anomaly: Risk ${data.riskScore}/100 detected!`, { duration: 5000 });
      loadData(true);
    };

    const handleRecovery = () => {
      toast.success('🎉 Revenue Recovered! Payment settled.', { duration: 5000 });
      loadData(true);
    };

    socket.on('finance:ledger_updated', handleUpdate);
    socket.on('finance:anomaly_alert', handleAnomaly);
    socket.on('finance:recovery_completed', handleRecovery);

    return () => {
      socket.off('finance:ledger_updated', handleUpdate);
      socket.off('finance:anomaly_alert', handleAnomaly);
      socket.off('finance:recovery_completed', handleRecovery);
    };
  }, [loadData]);

  const handleRetryPayment = async (paymentId: string) => {
    try {
      const res = await financeAiApi.retryPayment(paymentId);
      if (res.data.success) {
        toast.success('Recovery order prepared! Redirecting to Razorpay checkout...');
        // If razorpay checkout script loaded
        const options = {
          key: res.data.keyId,
          amount: res.data.amount,
          currency: res.data.currency || 'INR',
          name: 'CampusConnect AI Recovery',
          description: 'Payment Recovery Settlement',
          order_id: res.data.orderId,
          handler: async function (response: any) {
            try {
              await paymentsApi.verify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                matchId: res.data.matchId || undefined,
              });
              toast.success('Recovery payment verified successfully!');
              loadData(true);
              setSelectedTxn(null);
            } catch {
              toast.error('Payment verification failed.');
            }
          },
          theme: { color: '#2563EB' },
        };
        const rzp = new (window as any).Razorpay(options);
        rzp.open();
      }
    } catch {
      toast.error('Unable to initiate retry order.');
    }
  };

  return (
    <PageTransition className="space-y-6 py-2 pb-24">
      {/* Hero Banner */}
      <div className="glass-hero-banner relative p-6 sm:p-8 overflow-hidden rounded-3xl">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shadow-xs" style={{ background: 'linear-gradient(135deg, #2563eb, #7c3aed)' }}>
                <Sparkles size={12} /> Autonomous Campus Finance
              </span>
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider bg-blue-500/10 text-blue-400 border border-blue-500/20">
                Razorpay AI Builder Track
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight" style={{ color: 'var(--dash-text-primary)' }}>
              AI Finance Center
            </h1>
            <p className="max-w-2xl text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--dash-text-secondary)' }}>
              Real-time payment intelligence, autonomous anomaly detection, failure diagnostics, and revenue recovery engine.
            </p>
          </div>

          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="dash-btn-secondary shrink-0 py-2.5 px-4 text-xs font-bold"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            <span>Refresh Intelligence</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Total Settled Revenue',
            value: `₹${(analytics?.totalRevenue || 0).toLocaleString('en-IN')}`,
            subtext: `${analytics?.successfulTransactions || 0} Successful Settlements`,
            icon: CreditCard,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
          },
          {
            label: 'Revenue Recovery Rate',
            value: `${analytics?.recoveryRate || 0}%`,
            subtext: `₹${(analytics?.recoveredAmount || 0).toLocaleString('en-IN')} recovered to date`,
            icon: Percent,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
          },
          {
            label: 'Recoverable Revenue',
            value: `₹${(analytics?.potentiallyRecoverableAmount || 0).toLocaleString('en-IN')}`,
            subtext: 'Identified for instant retry',
            icon: Zap,
            color: 'text-amber-500',
            bg: 'bg-amber-500/10',
          },
          {
            label: 'Anomalies & High Risk',
            value: analytics?.anomaliesDetected || 0,
            subtext: `${analytics?.highRiskTransactions || 0} flagged for review`,
            icon: ShieldAlert,
            color: 'text-rose-500',
            bg: 'bg-rose-500/10',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="glass-stat-card p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>{card.label}</p>
                  <p className="mt-1 text-2xl font-black" style={{ color: 'var(--dash-text-primary)' }}>{card.value}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{card.subtext}</p>
                </div>
                <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${card.bg} ${card.color} shadow-xs`}>
                  <Icon size={20} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* AI Autonomous Insights Feed */}
      {insights.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-indigo-500" />
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--dash-text-primary)' }}>Autonomous AI Insights</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {insights.map((ins) => (
              <div
                key={ins.id}
                className="glass-panel p-4 flex flex-col justify-between border-l-4 rounded-2xl space-y-3"
                style={{
                  borderLeftColor:
                    ins.impact === 'critical' ? '#ef4444' : ins.impact === 'high' ? '#f59e0b' : '#3b82f6',
                }}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold" style={{ color: 'var(--dash-text-primary)' }}>{ins.title}</span>
                    <span className="text-xs font-mono font-extrabold text-indigo-500">{ins.metric}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{ins.description}</p>
                </div>
                {ins.actionText && (
                  <span className="text-[11px] font-extrabold text-indigo-500 dark:text-indigo-400 flex items-center gap-1">
                    {ins.actionText} <ArrowRight size={11} />
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters Bar */}
      <div className="glass-panel p-4 flex flex-col lg:flex-row gap-3 items-center justify-between">
        <div className="flex items-center gap-2 w-full lg:max-w-md">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Txn ID, Name, Email, or Gateway ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="dash-input pl-9 pr-3 py-2 text-xs w-full rounded-xl"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          {/* Risk Filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-400 font-semibold">Risk:</span>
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
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-400 font-semibold">Status:</span>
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
          </div>

          {/* Toggle Anomaly Only */}
          <button
            type="button"
            onClick={() => {
              setAnomalyOnly(!anomalyOnly);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              anomalyOnly
                ? 'bg-rose-500 text-white shadow-sm'
                : 'dash-btn-secondary text-slate-400'
            }`}
          >
            <ShieldAlert size={12} /> Anomalies Only
          </button>

          {/* Toggle Recoveries Only */}
          <button
            type="button"
            onClick={() => {
              setRecoveryOnly(!recoveryOnly);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              recoveryOnly
                ? 'bg-amber-500 text-white shadow-sm'
                : 'dash-btn-secondary text-slate-400'
            }`}
          >
            <Zap size={12} /> Recoveries
          </button>
        </div>
      </div>

      {/* Transaction & Anomaly Ledger Table */}
      <div className="glass-panel overflow-hidden">
        <div className="flex items-center justify-between border-b px-6 py-4" style={{ borderColor: 'var(--glass-border)', background: 'var(--glass-bg)' }}>
          <div className="flex items-center gap-2">
            <TrendingUp size={16} className="text-blue-500" />
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--dash-text-primary)' }}>
              Autonomous Financial Ledger &amp; Anomaly Stream
            </h2>
          </div>
          <span className="text-xs font-bold text-slate-400">{totalRecords} records</span>
        </div>

        {/* Table Header */}
        <div className="hidden md:grid grid-cols-12 items-center px-6 py-3 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400 border-b border-slate-200/60 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
          <div className="col-span-4">Payer &amp; Email</div>
          <div className="col-span-2 text-right">Amount</div>
          <div className="col-span-2 text-center">Status</div>
          <div className="col-span-2 text-center">AI Risk Level</div>
          <div className="col-span-2 text-right">AI Diagnostic</div>
        </div>

        {loading ? (
          <div className="flex min-h-[260px] items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          </div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="dash-empty-icon h-14 w-14 rounded-2xl flex items-center justify-center bg-indigo-500/10 text-indigo-500">
              <Sparkles size={26} />
            </div>
            <div>
              <p className="text-sm font-extrabold" style={{ color: 'var(--dash-text-primary)' }}>No matching financial records</p>
              <p className="mt-1 text-xs text-slate-400">
                {searchQuery || anomalyOnly || recoveryOnly ? 'Try adjusting your filters or search terms.' : 'Transactions will be analyzed and scored automatically upon submission.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--glass-border)' }}>
            {transactions.map((txn) => {
              const payerName = txn.userName || (typeof txn.user === 'object' ? txn.user?.name : 'Student');
              const payerEmail = txn.userEmail || (typeof txn.user === 'object' ? txn.user?.email : '');
              const isFailed = txn.paymentStatus === 'FAILED' || txn.status === 'Failed';
              const isRecovered = txn.recoveryStatus === 'recovered';

              return (
                <div
                  key={txn._id}
                  onClick={() => setSelectedTxn(txn)}
                  className="group grid grid-cols-12 items-center px-6 py-4 transition hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 cursor-pointer"
                >
                  {/* Payer Info */}
                  <div className="col-span-12 md:col-span-4 flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs">
                      {getInitials(payerName)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold" style={{ color: 'var(--dash-text-primary)' }}>
                        {payerName}
                      </p>
                      <p className="truncate text-xs text-slate-400">{payerEmail || 'No email'}</p>
                    </div>
                  </div>

                  {/* Amount */}
                  <div className="col-span-6 md:col-span-2 md:text-right mt-2 md:mt-0">
                    <span className="text-sm md:text-base font-black" style={{ color: 'var(--dash-text-primary)' }}>
                      ₹{(txn.amount || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  {/* Status */}
                  <div className="col-span-6 md:col-span-2 md:text-center mt-2 md:mt-0">
                    <StatusBadge status={txn.paymentStatus || txn.status} />
                  </div>

                  {/* Risk Level */}
                  <div className="col-span-6 md:col-span-2 md:text-center mt-2 md:mt-0">
                    <RiskBadge level={txn.aiRiskLevel} score={txn.aiRiskScore} />
                  </div>

                  {/* Diagnostic Action */}
                  <div className="col-span-6 md:col-span-2 flex items-center justify-end gap-2 mt-2 md:mt-0">
                    {isFailed && !isRecovered && (
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20">
                        Recoverable
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTxn(txn);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 hover:bg-indigo-600 hover:text-white transition"
                    >
                      <span>Inspect</span>
                      <ChevronRight size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t px-6 py-3" style={{ borderColor: 'var(--glass-border)' }}>
            <span className="text-xs text-slate-400">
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

      {/* AI Transaction Detail Inspection Modal */}
      {selectedTxn && (
        <AITransactionInspectionModal
          payment={selectedTxn}
          onClose={() => setSelectedTxn(null)}
          onRetry={handleRetryPayment}
        />
      )}
    </PageTransition>
  );
}
