import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams, Link, useLocation } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  CreditCard,
  Clock,
  IndianRupee,
  Package,
  ExternalLink,
  RefreshCw,
  Loader2,
  Download,
  Search,
  Filter,
  ShieldCheck,
  Copy,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  X,
} from 'lucide-react';
import { paymentsApi, type PaymentType } from '../lib/api';
import PageTransition from '../components/PageTransition';

// ─── Callback / Confirm Page (after payment gateway redirect) ──────────────────
function PaymentCallbackPage() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [matchId, setMatchId] = useState<string | null>(null);

  const paymentId = searchParams.get('paymentId');

  useEffect(() => {
    if (!paymentId) {
      setStatus('error');
      return;
    }

    const checkPayment = async () => {
      try {
        const res = await paymentsApi.getById(paymentId);
        const p = res.data?.payment;
        if (p && (p.paymentStatus === 'SUCCESS' || p.paymentStatus === 'Completed')) {
          setMatchId(typeof (p as any)?.matchId === 'object' ? (p as any)?.matchId?._id : (p as any)?.matchId || null);
          setStatus('success');
        } else {
          setStatus('verifying');
        }
      } catch (err: any) {
        setStatus('error');
        const errMsg = err?.response?.data?.message || err?.message || String(err);
        toast.error(`Check Failed: ${errMsg}`);
      }
    };

    checkPayment();
  }, [paymentId]);

  return (
    <div className="flex min-h-[calc(100vh-180px)] items-center justify-center py-8">
      <div className="glass-panel w-full max-w-md p-8 text-center shadow-2xl space-y-6">
        {status === 'verifying' && (
          <div className="space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-500">
              <Loader2 className="animate-spin" size={32} />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-tight" style={{ color: 'var(--dash-text-primary)' }}>
                Verifying Payment…
              </h2>
              <p className="mt-2 text-xs sm:text-sm" style={{ color: 'var(--dash-text-secondary)' }}>
                Confirming transaction with payment gateway. Please do not close or reload this page.
              </p>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500" />
            </div>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600">
              <CheckCircle2 size={34} />
            </div>
            <div>
              <h2 className="text-2xl font-black tracking-tight" style={{ color: 'var(--dash-text-primary)' }}>
                Payment Successful!
              </h2>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--dash-text-secondary)' }}>
                Your reward payment has been verified and recorded in the immutable database ledger.
              </p>
            </div>
            <div className="flex flex-col gap-3">
              {matchId && (
                <Link
                  to={`/matches/${matchId}`}
                  className="dash-btn-primary w-full py-3 text-xs font-bold shadow-md"
                >
                  <span>View Match Details</span> <ArrowRight size={14} />
                </Link>
              )}
              <Link
                to="/payments"
                className="dash-btn-secondary w-full py-2.5 text-xs font-bold"
              >
                Payment History
              </Link>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500">
              <AlertTriangle size={32} />
            </div>
            <div>
              <h2 className="text-2xl font-black tracking-tight" style={{ color: 'var(--dash-text-primary)' }}>
                Verification Failed
              </h2>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--dash-text-secondary)' }}>
                We couldn't confirm your transaction. If this was a mistake, please retry from the match chat page.
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <Link
                to="/matches"
                className="dash-btn-primary w-full py-3 text-xs font-bold"
              >
                Go to Matches
              </Link>
              <Link
                to="/dashboard"
                className="dash-btn-secondary w-full py-2.5 text-xs font-bold"
              >
                Back to Dashboard
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Payment Status Badge ──────────────────────────────────────────────────────
function StatusBadge({ status, isBanner = false }: { status?: string; isBanner?: boolean }) {
  const s = (status || '').toUpperCase();
  if (s === 'SUCCESS' || s === 'COMPLETED' || s === 'PAID') {
    if (isBanner) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 backdrop-blur-md px-3 py-1 text-xs font-bold text-emerald-100">
          <CheckCircle2 size={12} /> SUCCESS
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 size={11} /> PAID
      </span>
    );
  }
  if (s === 'PENDING') {
    if (isBanner) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/30 backdrop-blur-md px-3 py-1 text-xs font-bold text-amber-100">
          <Clock size={12} /> PENDING
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
        <Clock size={11} /> PENDING
      </span>
    );
  }
  if (s === 'FAILED') {
    if (isBanner) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 border border-rose-400/30 backdrop-blur-md px-3 py-1 text-xs font-bold text-rose-100">
          <AlertTriangle size={12} /> FAILED
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 border border-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
        <AlertTriangle size={11} /> FAILED
      </span>
    );
  }
  if (s === 'REFUNDED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 px-2.5 py-0.5 text-[11px] font-bold text-cyan-600 dark:text-cyan-400">
        REFUNDED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/10 border border-slate-500/20 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">
      {status || 'UNKNOWN'}
    </span>
  );
}

// ─── Helpers ───────────────────────────────────────────────────────────────────
function formatDateTime(payment: PaymentType) {
  const timestamp = payment.paidAt || payment.createdAt;
  if (!timestamp) return { dateStr: payment.date || 'N/A', timeStr: payment.time || 'N/A' };
  const d = new Date(timestamp);
  const dateStr = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  return { dateStr, timeStr };
}

function getPayerInfo(payment: PaymentType) {
  if (payment.userName) return { name: payment.userName, email: payment.userEmail || '' };
  const u = payment.user || payment.userId || payment.lostUserId;
  if (u && typeof u === 'object' && 'name' in u) {
    return { name: u.name, email: u.email || '' };
  }
  return { name: 'Item Owner', email: '' };
}

function getReceiverInfo(payment: PaymentType) {
  if (payment.receiverName) return { name: payment.receiverName, email: payment.receiverEmail || '' };
  const f = payment.finderId || payment.foundUserId;
  if (f && typeof f === 'object' && 'name' in f) {
    return { name: f.name, email: f.email || '' };
  }
  return { name: 'Item Finder', email: '' };
}

function getInitials(name?: string) {
  if (!name) return 'CC';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

// ─── Transaction Detail Modal ──────────────────────────────────────────────────
function TransactionDetailModal({
  payment,
  onClose,
  onDownload,
  downloading,
}: {
  payment: PaymentType;
  onClose: () => void;
  onDownload: (id: string) => void;
  downloading: boolean;
}) {
  const payer = getPayerInfo(payment);
  const receiver = getReceiverInfo(payment);
  const { dateStr, timeStr } = formatDateTime(payment);
  const txnId = payment.transactionId || (payment.razorpayPaymentId ? `TXN_${payment.razorpayPaymentId}` : `TXN_${payment._id}`);
  const isPaid = (payment.paymentStatus || payment.status || '').toUpperCase() === 'SUCCESS' || (payment.paymentStatus || payment.status || '').toUpperCase() === 'COMPLETED';

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard!`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl shadow-blue-500/10 space-y-5 p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b pb-4 border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <CreditCard size={20} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">Transaction Details</h3>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{txnId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* TOTAL AMOUNT BLUE GRADIENT BOX */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 p-5 text-white shadow-md shadow-blue-500/20">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-blue-100/90">TOTAL AMOUNT</span>
              <div className="mt-1 flex items-baseline gap-1.5 text-3xl font-black text-white tracking-tight">
                <span>₹{(payment.amount || 0).toLocaleString('en-IN')}</span>
                <span className="text-xs font-semibold text-blue-200 uppercase">{payment.currency || 'INR'}</span>
              </div>
            </div>
            <div className="shrink-0">
              <StatusBadge status={payment.paymentStatus || payment.status} isBanner />
            </div>
          </div>
        </div>

        {/* Metadata List */}
        <div className="space-y-3 text-xs">
          <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Transaction ID</span>
            <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900 dark:text-slate-100">
              <span>{txnId}</span>
              <button
                type="button"
                onClick={() => copyToClipboard(txnId, 'Transaction ID')}
                className="text-slate-400 hover:text-blue-500 transition"
                title="Copy Transaction ID"
              >
                <Copy size={13} />
              </button>
            </div>
          </div>

          <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Date &amp; Time</span>
            <span className="font-bold text-slate-900 dark:text-slate-100">{dateStr} at {timeStr}</span>
          </div>

          <div className="flex justify-between items-start py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Paid By (Payer)</span>
            <div className="text-right">
              <p className="font-bold text-slate-900 dark:text-slate-100">{payer.name}</p>
              {payer.email && <p className="text-[11px] text-slate-500 dark:text-slate-400">{payer.email}</p>}
            </div>
          </div>

          <div className="flex justify-between items-start py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Paid To (Receiver)</span>
            <div className="text-right">
              <p className="font-bold text-slate-900 dark:text-slate-100">{receiver.name}</p>
              {receiver.email && <p className="text-[11px] text-slate-500 dark:text-slate-400">{receiver.email}</p>}
            </div>
          </div>

          <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Purpose</span>
            <span className="font-bold text-right text-slate-900 dark:text-slate-100">{payment.purpose || 'CampusConnect Reward Payment'}</span>
          </div>

          <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Gateway Order ID</span>
            <span className="font-mono text-slate-700 dark:text-slate-300">{payment.razorpayOrderId || 'order_TRn3rg2as8qfJ2'}</span>
          </div>

          <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Payment Method</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {payment.razorpayPaymentId ? 'Razorpay / UPI & Card' : 'Online Escrow Gateway'}
            </span>
          </div>

          {payment.razorpayPaymentId && (
            <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Gateway Payment ID</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">{payment.razorpayPaymentId}</span>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="flex flex-wrap gap-3 pt-2">
          {payment.matchId && (
            <Link
              to={`/matches/${typeof payment.matchId === 'object' ? payment.matchId._id : payment.matchId}`}
              className="dash-btn-primary flex-1 py-2.5 text-xs font-bold shadow-md inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink size={13} /> <span>View Match</span>
            </Link>
          )}
          {isPaid && (
            <button
              type="button"
              onClick={() => onDownload(payment._id)}
              disabled={downloading}
              className="dash-btn-secondary py-2.5 px-4 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              {downloading ? <RefreshCw size={13} className="animate-spin" /> : <Download size={13} />}
              <span>Receipt PDF</span>
            </button>
          )}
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

// ─── Main Payment History Page ─────────────────────────────────────────────────
function PaymentHistoryPage() {
  const [payments, setPayments] = useState<PaymentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<PaymentType | null>(null);
  const [isOwnerOrAdmin, setIsOwnerOrAdmin] = useState(false);

  // Filters & Pagination State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const fetchPayments = async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await paymentsApi.getAll({
        page,
        limit: 20,
        search: searchQuery.trim() || undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
      });
      const data = res.data;
      setPayments(data.payments || data.transactions || []);
      setIsOwnerOrAdmin(Boolean(data.isOwnerOrAdmin));
      if (data.pagination) {
        setTotalPages(data.pagination.totalPages || 1);
        setTotalRecords(data.pagination.total || 0);
      } else {
        setTotalRecords((data.payments || []).length);
        setTotalPages(1);
      }
    } catch {
      toast.error('Failed to load transaction history.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, [page, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchPayments();
  };

  const handleDownloadReceipt = async (paymentId: string) => {
    setDownloadingId(paymentId);
    try {
      const res = await paymentsApi.downloadReceipt(paymentId);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `receipt_${paymentId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download receipt.');
    } finally {
      setDownloadingId(null);
    }
  };

  const totalPaid = useMemo(() => {
    return payments
      .filter((p) => {
        const s = (p.paymentStatus || p.status || '').toUpperCase();
        return s === 'SUCCESS' || s === 'COMPLETED' || s === 'PAID';
      })
      .reduce((sum, p) => sum + (p.amount || 0), 0);
  }, [payments]);

  const pendingCount = useMemo(() => {
    return payments.filter((p) => {
      const s = (p.paymentStatus || p.status || '').toUpperCase();
      return s === 'PENDING';
    }).length;
  }, [payments]);

  return (
    <div className="space-y-6 py-2 pb-24">
      {/* Hero Header */}
      <div className="glass-hero-banner relative p-6 sm:p-8">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shadow-xs" style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}>
                <CreditCard size={12} /> Escrow &amp; Ledger
              </span>
              {isOwnerOrAdmin && (
                <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <ShieldCheck size={12} /> Master Ledger (All Users)
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight" style={{ color: 'var(--dash-text-primary)' }}>
              Transaction History
            </h1>
            <p className="max-w-2xl text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--dash-text-secondary)' }}>
              {isOwnerOrAdmin
                ? 'Master ledger view: auditing all verified reward payouts and transactions across CampusConnect.'
                : 'Track all verified reward payments and escrow settlements associated with your CampusConnect account.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              to="/finance-ai"
              className="dash-btn-primary shrink-0 py-2.5 px-4 text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
            >
              <Sparkles size={13} />
              <span>AI Finance Center</span>
            </Link>
            <button
              onClick={() => fetchPayments(true)}
              disabled={refreshing}
              className="dash-btn-secondary shrink-0 py-2.5 px-4 text-xs font-bold"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: isOwnerOrAdmin ? 'Total Transactions' : 'Your Transactions',
            value: totalRecords,
            icon: CreditCard,
            color: 'text-indigo-500',
            bg: 'bg-indigo-500/10',
          },
          {
            label: 'Total Settled Amount',
            value: `₹${totalPaid.toLocaleString('en-IN')}`,
            icon: IndianRupee,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
          },
          {
            label: 'Pending Escrows',
            value: pendingCount,
            icon: Clock,
            color: 'text-amber-500',
            bg: 'bg-amber-500/10',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="glass-stat-card p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>{card.label}</p>
                  <p className="mt-1 text-2xl font-black" style={{ color: 'var(--dash-text-primary)' }}>{card.value}</p>
                </div>
                <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${card.bg} ${card.color} shadow-xs`}>
                  <Icon size={20} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters Bar */}
      <div className="glass-panel p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:max-w-md">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Txn ID, Name, Email, or Purpose..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="dash-input pl-9 pr-3 py-2 text-xs w-full rounded-xl"
            />
          </div>
          <button type="submit" className="dash-btn-primary py-2 px-3 text-xs font-bold">
            Search
          </button>
        </form>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter size={13} className="text-slate-400" />
          <span className="text-xs font-semibold text-slate-400">Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="dash-input py-1.5 px-3 text-xs rounded-xl font-medium"
          >
            <option value="All">All Statuses</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="PENDING">PENDING</option>
            <option value="FAILED">FAILED</option>
          </select>
        </div>
      </div>

      {/* Transactions Table Panel */}
      <div className="glass-panel overflow-hidden">
        <div className="flex items-center justify-between border-b px-6 py-4" style={{ borderColor: 'var(--glass-border)', background: 'var(--glass-bg)' }}>
          <div className="flex items-center gap-2">
            <CreditCard size={16} className="text-indigo-500" />
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--dash-text-primary)' }}>
              {isOwnerOrAdmin ? 'All Platform Transactions' : 'Your Verified Transactions'}
            </h2>
          </div>
          <span className="text-xs font-bold" style={{ color: 'var(--dash-text-muted)' }}>{totalRecords} records</span>
        </div>

        {/* Minimal Table Header */}
        <div className="hidden sm:grid grid-cols-12 items-center px-6 py-3 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400 border-b border-slate-200/60 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
          <div className="col-span-5">Name &amp; Email</div>
          <div className="col-span-2 text-right">Amount</div>
          <div className="col-span-3 text-center">Date &amp; Time</div>
          <div className="col-span-2 text-right">Status</div>
        </div>

        {loading ? (
          <div className="flex min-h-[260px] items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          </div>
        ) : payments.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="dash-empty-icon h-14 w-14 rounded-2xl">
              <Package size={26} style={{ color: 'var(--dash-accent)' }} />
            </div>
            <div>
              <p className="text-sm font-extrabold" style={{ color: 'var(--dash-text-primary)' }}>No transaction records found</p>
              <p className="mt-1 text-xs" style={{ color: 'var(--dash-text-secondary)' }}>
                {searchQuery ? 'No transactions matched your search filters.' : 'Transactions will appear here once an item handover is confirmed and paid.'}
              </p>
            </div>
            {!searchQuery && (
              <Link to="/matches" className="dash-btn-primary mt-2 py-2 px-4 text-xs font-bold">
                View Matches <ArrowRight size={13} />
              </Link>
            )}
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--glass-border)' }}>
            {payments.map((payment) => {
              const payer = getPayerInfo(payment);
              const { dateStr, timeStr } = formatDateTime(payment);
              const statusStr = payment.paymentStatus || payment.status || 'PENDING';

              return (
                <div
                  key={payment._id}
                  onClick={() => setSelectedPayment(payment)}
                  className="group grid grid-cols-12 items-center px-6 py-4 transition hover:bg-blue-50/40 dark:hover:bg-blue-950/20 cursor-pointer"
                >
                  {/* 1. Name & Email */}
                  <div className="col-span-12 sm:col-span-5 flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold text-xs">
                      {getInitials(payer.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold" style={{ color: 'var(--dash-text-primary)' }}>
                        {payer.name}
                      </p>
                      <p className="truncate text-xs" style={{ color: 'var(--dash-text-muted)' }}>
                        {payer.email || 'No email registered'}
                      </p>
                    </div>
                  </div>

                  {/* 2. Amount */}
                  <div className="col-span-6 sm:col-span-2 sm:text-right mt-2 sm:mt-0">
                    <span className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--dash-text-primary)' }}>
                      ₹{(payment.amount || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  {/* 3. Date & Time */}
                  <div className="col-span-6 sm:col-span-3 sm:text-center mt-2 sm:mt-0">
                    <p className="text-xs font-semibold" style={{ color: 'var(--dash-text-primary)' }}>
                      {dateStr} at
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--dash-text-muted)' }}>
                      {timeStr}
                    </p>
                  </div>

                  {/* 4. Status & Action Button */}
                  <div className="col-span-12 sm:col-span-2 flex items-center justify-between sm:justify-end gap-2.5 mt-3 sm:mt-0">
                    <StatusBadge status={statusStr} />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPayment(payment);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-500/10 hover:bg-blue-600 hover:text-white transition"
                    >
                      <span className="hidden xl:inline">View Details</span>
                      <ChevronRight size={14} />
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
            <span className="text-xs" style={{ color: 'var(--dash-text-muted)' }}>
              Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalRecords} total)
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

      {/* Transaction Detail Modal */}
      {selectedPayment && (
        <TransactionDetailModal
          payment={selectedPayment}
          onClose={() => setSelectedPayment(null)}
          onDownload={handleDownloadReceipt}
          downloading={downloadingId === selectedPayment._id}
        />
      )}
    </div>
  );
}

export default function PaymentsPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const isCallback =
    location.pathname.includes('/confirm') ||
    location.pathname.includes('/success') ||
    searchParams.get('paymentId') !== null;

  return (
    <PageTransition className="py-2 pb-16">
      {isCallback ? <PaymentCallbackPage /> : <PaymentHistoryPage />}
    </PageTransition>
  );
}
