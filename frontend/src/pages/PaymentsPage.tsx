import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams, Link, useLocation } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  CreditCard,
  Clock,
  IndianRupee,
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
import {
  AnimatedNumber,
  StaggerContainer,
  StaggerItem,
  EmptyStateIllustration,
} from '../components/animations/MotionComponents';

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
      <div className="glass-panel w-full max-w-md p-8 text-center shadow-2xl space-y-6 rounded-3xl border border-slate-200/60 dark:border-slate-800">
        {status === 'verifying' && (
          <div className="space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-500">
              <Loader2 className="animate-spin" size={32} />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                Verifying Payment…
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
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
              <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                Payment Successful!
              </h2>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Your reward payment has been verified and recorded in the immutable database ledger.
              </p>
            </div>
            <div className="flex flex-col gap-3">
              {matchId && (
                <Link
                  to={`/matches/${matchId}`}
                  className="dash-btn-primary w-full py-3 text-xs font-bold shadow-md inline-flex items-center justify-center gap-1.5"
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
              <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                Verification Incomplete
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                We could not confirm this transaction yet. Please check your payment history or trigger a recovery check.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <Link to="/payments" className="dash-btn-primary w-full py-2.5 text-xs font-bold shadow-md">
                Go to Payment History
              </Link>
              <Link to="/finance-ai" className="dash-btn-secondary w-full py-2 text-xs font-bold">
                AI Recovery Center
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Status Badge Helper ───────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const s = status.toUpperCase();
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

// ─── Payment Details Modal ─────────────────────────────────────────────────────
function PaymentDetailsModal({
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
  const [copied, setCopied] = useState(false);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const statusUpper = (payment.paymentStatus || payment.status || '').toUpperCase();
  const isPaid = statusUpper === 'SUCCESS' || statusUpper === 'COMPLETED' || statusUpper === 'PAID';

  const payerName = payment.userName || (typeof payment.user === 'object' ? payment.user?.name : 'Student');
  const payerEmail = payment.userEmail || (typeof payment.user === 'object' ? payment.user?.email : 'N/A');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.2 }}
        className="glass-panel w-full max-w-lg overflow-hidden p-6 shadow-2xl rounded-3xl border border-slate-200/60 dark:border-slate-800 space-y-5 bg-white dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
              <CreditCard size={16} />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              Transaction Details
            </h3>
          </div>
          <button onClick={onClose} className="rounded-full p-1 text-slate-400 hover:text-slate-600">
            <X size={16} />
          </button>
        </div>

        {/* Amount & Status Card */}
        <div className="flex items-center justify-between rounded-2xl p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Amount Paid</span>
            <p className="text-2xl font-black text-slate-900 dark:text-slate-100">
              ₹{(payment.amount || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <StatusBadge status={payment.paymentStatus || payment.status || 'PENDING'} />
        </div>

        {/* Key Info List */}
        <div className="space-y-2.5 text-xs">
          <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Transaction ID</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">{payment.transactionId || payment._id}</span>
              <button
                type="button"
                onClick={() => handleCopy(payment.transactionId || payment._id)}
                className="text-slate-400 hover:text-indigo-500 p-0.5"
                title="Copy Transaction ID"
              >
                {copied ? <CheckCircle2 size={12} className="text-emerald-500" /> : <Copy size={12} />}
              </button>
            </div>
          </div>

          <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Payer</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{payerName} ({payerEmail})</span>
          </div>

          <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Purpose</span>
            <span className="font-bold text-right text-slate-900 dark:text-slate-100">{payment.purpose || 'CampusConnect Reward Payment'}</span>
          </div>

          <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Gateway Order ID</span>
            <span className="font-mono text-slate-700 dark:text-slate-300">{payment.razorpayOrderId || 'order_sync'}</span>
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
        <div className="flex flex-wrap gap-2.5 pt-2">
          {payment.matchId && (
            <Link
              to={`/matches/${typeof payment.matchId === 'object' ? payment.matchId._id : payment.matchId}`}
              className="dash-btn-primary flex-1 py-2.5 text-xs font-bold shadow-md inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink size={13} /> <span>View Match</span>
            </Link>
          )}

          <Link
            to="/finance-ai"
            className="dash-btn-secondary py-2.5 px-3.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 text-indigo-600 dark:text-indigo-400"
          >
            <Sparkles size={13} /> <span>AI Recovery Center</span>
          </Link>

          {isPaid && (
            <button
              type="button"
              onClick={() => onDownload(payment._id)}
              disabled={downloading}
              className="dash-btn-secondary py-2.5 px-3.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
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
      </motion.div>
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
      }
    } catch {
      toast.error('Failed to load payments history.');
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
    <PageTransition className="space-y-6 py-2 pb-24 max-w-7xl mx-auto">
      {/* Hero Header */}
      <div className="glass-hero-banner relative p-6 sm:p-8 lg:p-10 rounded-3xl border border-indigo-500/20 shadow-xl overflow-hidden">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2.5 max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="flex items-center gap-2"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-xs">
                <CreditCard size={12} /> Escrow &amp; Ledger
              </span>
              {isOwnerOrAdmin && (
                <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <ShieldCheck size={12} /> Master Ledger (All Users)
                </span>
              )}
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-white"
            >
              Transaction History
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 font-medium"
            >
              {isOwnerOrAdmin
                ? 'Master ledger view: auditing all verified reward payouts and transactions across CampusConnect.'
                : 'Track all verified reward payments and escrow settlements associated with your CampusConnect account.'}
            </motion.p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.3 }}
            className="flex items-center gap-2.5"
          >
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
          </motion.div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            label: isOwnerOrAdmin ? 'Total Transactions' : 'Your Transactions',
            value: totalRecords,
            isCurrency: false,
            icon: CreditCard,
            color: 'text-indigo-500',
            bg: 'bg-indigo-500/10',
          },
          {
            label: 'Total Settled Amount',
            value: totalPaid,
            isCurrency: true,
            icon: IndianRupee,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
          },
          {
            label: 'Pending Escrows',
            value: pendingCount,
            isCurrency: false,
            icon: Clock,
            color: 'text-amber-500',
            bg: 'bg-amber-500/10',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              whileHover={{ y: -2 }}
              className="glass-stat-card p-5 rounded-2xl border border-slate-200/60 dark:border-slate-800"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">{card.label}</p>
                  <p className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-100">
                    <AnimatedNumber
                      value={card.value}
                      prefix={card.isCurrency ? '₹' : ''}
                    />
                  </p>
                </div>
                <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${card.bg} ${card.color} shadow-xs`}>
                  <Icon size={20} />
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Filters Bar */}
      <div className="glass-panel p-4 flex flex-col sm:flex-row gap-3 items-center justify-between rounded-2xl border border-slate-200/60 dark:border-slate-800">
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
            <option value="All">All Transactions</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILED">FAILED</option>
            <option value="PENDING">PENDING</option>
          </select>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="glass-panel overflow-hidden rounded-3xl border border-slate-200/60 dark:border-slate-800">
        <div className="hidden md:grid grid-cols-12 items-center px-6 py-3 text-[10.5px] font-black uppercase tracking-wider text-slate-400 border-b border-slate-200/60 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
          <div className="col-span-4">Payer &amp; Reference</div>
          <div className="col-span-3">Purpose</div>
          <div className="col-span-2 text-right">Amount</div>
          <div className="col-span-2 text-center">Status</div>
          <div className="col-span-1 text-right">Action</div>
        </div>

        {loading ? (
          <div className="flex min-h-[220px] items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          </div>
        ) : payments.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <EmptyStateIllustration type="payment" />
            <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">No payment records found</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Verified escrow reward payouts will appear here in chronological order.
            </p>
          </div>
        ) : (
          <StaggerContainer staggerDelay={0.04} className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {payments.map((p) => {
              const pStatus = (p.paymentStatus || p.status || '').toUpperCase();
              const isPaid = pStatus === 'SUCCESS' || pStatus === 'COMPLETED' || pStatus === 'PAID';
              const payerName = p.userName || (typeof p.user === 'object' ? p.user?.name : 'Student');

              return (
                <StaggerItem key={p._id}>
                  <div
                    onClick={() => setSelectedPayment(p)}
                    className="grid grid-cols-12 items-center px-6 py-4 transition hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 cursor-pointer text-xs"
                  >
                    <div className="col-span-12 md:col-span-4 flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-black">
                        <CreditCard size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900 dark:text-slate-100">{payerName}</p>
                        <p className="truncate text-[11px] text-slate-400 font-mono">
                          {p.transactionId || p._id}
                        </p>
                      </div>
                    </div>

                    <div className="col-span-6 md:col-span-3 text-slate-600 dark:text-slate-300 truncate font-medium mt-1 md:mt-0">
                      {p.purpose || 'Reward Escrow Settlement'}
                    </div>

                    <div className="col-span-6 md:col-span-2 md:text-right font-black text-slate-900 dark:text-slate-100 mt-1 md:mt-0">
                      ₹{(p.amount || 0).toLocaleString('en-IN')}
                    </div>

                    <div className="col-span-6 md:col-span-2 md:text-center mt-1 md:mt-0">
                      <StatusBadge status={p.paymentStatus || p.status || 'PENDING'} />
                    </div>

                    <div className="col-span-6 md:col-span-1 flex items-center justify-end gap-1 mt-1 md:mt-0">
                      {isPaid && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadReceipt(p._id);
                          }}
                          disabled={downloadingId === p._id}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Download Receipt PDF"
                        >
                          {downloadingId === p._id ? (
                            <RefreshCw size={13} className="animate-spin" />
                          ) : (
                            <Download size={13} />
                          )}
                        </button>
                      )}
                      <ChevronRight size={15} className="text-slate-400" />
                    </div>
                  </div>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-6 py-3.5 text-xs">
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

      {/* Details Modal */}
      {selectedPayment && (
        <PaymentDetailsModal
          payment={selectedPayment}
          onClose={() => setSelectedPayment(null)}
          onDownload={handleDownloadReceipt}
          downloading={downloadingId === selectedPayment._id}
        />
      )}
    </PageTransition>
  );
}

export default function PaymentsPage() {
  const location = useLocation();
  if (location.pathname.startsWith('/payments/confirm')) {
    return <PaymentCallbackPage />;
  }
  return <PaymentHistoryPage />;
}
