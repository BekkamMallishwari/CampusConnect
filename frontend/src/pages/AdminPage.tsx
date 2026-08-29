import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { motion } from 'framer-motion';
import { Users, FileText, Sparkles, CreditCard, DollarSign, CheckCircle2, MessageSquare, Ban, Trash2, Shield } from 'lucide-react';
import { adminApi, type UserType } from '../lib/api';
import PageTransition from '../components/PageTransition';
import LoadingSpinner from '../components/LoadingSpinner';
import { PortalBadge, PortalStatCard } from '../components/portal';
import {
  StaggerContainer,
  StaggerItem,
  EmptyStateIllustration,
  PulseIndicator,
} from '../components/animations/MotionComponents';

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<'users' | 'reports' | 'matches' | 'payments'>('users');
  const [analytics, setAnalytics] = useState<any>(null);
  const [users, setUsers] = useState<UserType[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [reportType, setReportType] = useState<'lost' | 'found'>('lost');
  const [matches, setMatches] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = async () => {
    try {
      const res = await adminApi.getAnalytics();
      setAnalytics(res.data);
    } catch {
      toast.error('Failed to load analytics.');
    }
  };

  const fetchTabData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'users') {
        const res = await adminApi.getUsers();
        setUsers(res.data.users || []);
      } else if (activeTab === 'reports') {
        const res = await adminApi.getReports({ type: reportType });
        setReports(res.data.items || []);
      } else if (activeTab === 'matches') {
        const res = await adminApi.getMatches();
        setMatches(res.data.matches || []);
      } else if (activeTab === 'payments') {
        const res = await adminApi.getPayments();
        setPayments(res.data.payments || []);
      }
    } catch {
      toast.error('Failed to fetch tab data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  useEffect(() => {
    fetchTabData();
  }, [activeTab, reportType]);

  const statCards = useMemo(
    () => [
      { name: 'Total Users', value: analytics?.totalUsers ?? 0, icon: Users, tone: 'primary' as const },
      { name: 'Lost Items', value: analytics?.totalLostItems ?? 0, icon: FileText, tone: 'danger' as const },
      { name: 'Found Items', value: analytics?.totalFoundItems ?? 0, icon: FileText, tone: 'success' as const },
      { name: 'Returned Safely', value: analytics?.returnedItems ?? 0, icon: CheckCircle2, tone: 'accent' as const },
      { name: 'AI Matches', value: analytics?.totalMatches ?? 0, icon: Sparkles, tone: 'primary' as const },
      { name: 'Active Chats', value: analytics?.activeChats ?? 0, icon: MessageSquare, tone: 'warning' as const },
      { name: 'Settled Escrows', value: analytics?.completedPayments ?? 0, icon: CreditCard, tone: 'success' as const },
      { name: 'Total Revenue', value: `₹${(analytics?.totalRevenue ?? 0).toLocaleString()}`, icon: DollarSign, tone: 'primary' as const },
    ],
    [analytics],
  );

  if (!analytics) {
    return <LoadingSpinner />;
  }

  const handleBlockUser = async (id: string) => {
    try {
      const res = await adminApi.blockUser(id);
      toast.success(res.data.message);
      setUsers((prev) => prev.map((user) => (user.id === id ? res.data.user : user)));
    } catch {
      toast.error('Failed to update user status.');
    }
  };

  const handleDeleteReport = async (id: string) => {
    if (!confirm('Permanently delete this report?')) return;
    try {
      await adminApi.deleteReport(id, reportType);
      toast.success('Report deleted.');
      setReports((prev) => prev.filter((report) => report._id !== id));
      fetchAnalytics();
    } catch {
      toast.error('Failed to delete report.');
    }
  };

  return (
    <PageTransition className="space-y-6 py-2 pb-24 max-w-7xl mx-auto">
      {/* 1. Hero Glass Banner */}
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
                <Shield size={12} /> Administration Portal
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <PulseIndicator status="active" /> System Secure
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-white"
            >
              Admin Control Center
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 font-medium"
            >
              Operational metrics, user moderation tools, report governance, and escrow settlements.
            </motion.p>
          </div>
        </div>
      </div>

      {/* 2. Stat KPIs Grid */}
      <StaggerContainer staggerDelay={0.04} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <StaggerItem key={card.name}>
              <PortalStatCard
                label={card.name}
                value={card.value}
                icon={<Icon size={18} />}
                tone={card.tone}
              />
            </StaggerItem>
          );
        })}
      </StaggerContainer>

      {/* 3. Tab Bar Switcher */}
      <div className="flex flex-wrap gap-2">
        {(['users', 'reports', 'matches', 'payments'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`glass-tab-pill px-5 py-2 text-xs font-bold uppercase tracking-wider capitalize rounded-xl transition-all ${
              activeTab === tab ? 'active bg-indigo-600 text-white shadow-xs' : ''
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* 4. Tab Content Panel */}
      {loading ? (
        <div className="flex min-h-[240px] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
        </div>
      ) : (
        <div className="glass-panel overflow-hidden rounded-3xl border border-slate-200/60 dark:border-slate-800">
          {activeTab === 'users' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b text-[10.5px] font-bold uppercase tracking-wider" style={{ borderColor: 'var(--glass-border)', color: 'var(--dash-text-muted)', background: 'var(--glass-bg)' }}>
                  <tr>
                    <th className="py-3.5 px-5">Name</th>
                    <th className="py-3.5 px-5">Email</th>
                    <th className="py-3.5 px-5">Phone</th>
                    <th className="py-3.5 px-5">Role</th>
                    <th className="py-3.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--glass-border)' }}>
                  {users.map((user) => (
                    <tr key={user.id} className="glass-table-row">
                      <td className="py-3.5 px-5 font-bold" style={{ color: 'var(--dash-text-primary)' }}>{user.name}</td>
                      <td className="py-3.5 px-5" style={{ color: 'var(--dash-text-secondary)' }}>{user.email}</td>
                      <td className="py-3.5 px-5" style={{ color: 'var(--dash-text-secondary)' }}>{user.phone || '—'}</td>
                      <td className="py-3.5 px-5">
                        <PortalBadge tone={user.role === 'admin' ? 'warning' : 'neutral'}>{user.role}</PortalBadge>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {user.role !== 'admin' && (
                          <button
                            onClick={() => handleBlockUser(user.id)}
                            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                              user.isBlocked
                                ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                : 'bg-rose-500/10 text-rose-600 border border-rose-500/20 hover:bg-rose-500/20'
                            }`}
                          >
                            <Ban size={12} />
                            {user.isBlocked ? 'Unblock' : 'Block'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-4 p-5">
              <div className="flex flex-wrap gap-2">
                {(['lost', 'found'] as const).map((type) => (
                  <button
                    key={type}
                    onClick={() => setReportType(type)}
                    className={`glass-tab-pill px-4 py-1.5 text-xs font-bold capitalize rounded-xl ${
                      reportType === type ? 'active bg-indigo-600 text-white' : ''
                    }`}
                  >
                    {type} Items
                  </button>
                ))}
              </div>

              {reports.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <EmptyStateIllustration type="search" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No reports found</p>
                  <p className="text-xs text-slate-400">No records found for the selected filter.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reports.map((report) => (
                    <div key={report._id} className="flex items-center justify-between py-3">
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{report.itemName}</p>
                        <p className="text-[11px] text-slate-400">{report.category} • {report.lostLocation || report.foundLocation}</p>
                      </div>
                      <button
                        onClick={() => handleDeleteReport(report._id)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition"
                        title="Delete Report"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'matches' && (
            <div className="p-5">
              {matches.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <EmptyStateIllustration type="ai" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No matches found</p>
                  <p className="text-xs text-slate-400">No match records currently exist.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {matches.map((m) => (
                    <div key={m._id} className="flex items-center justify-between py-3 text-xs">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-slate-100">Match Ref: {m._id}</p>
                        <p className="text-[11px] text-slate-400">Confidence: {m.matchPercentage || 85}% • Status: {m.matchStatus}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="p-5">
              {payments.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <EmptyStateIllustration type="payment" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No payment records</p>
                  <p className="text-xs text-slate-400">Payment logs will appear here.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {payments.map((p) => (
                    <div key={p._id} className="flex items-center justify-between py-3 text-xs">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-slate-100">₹{(p.amount || 0).toLocaleString('en-IN')}</p>
                        <p className="text-[11px] text-slate-400">Txn: {p.transactionId || p._id} • {p.paymentStatus || p.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </PageTransition>
  );
}
