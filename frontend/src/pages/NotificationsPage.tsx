import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { motion } from 'framer-motion';
import { Bell, CheckCheck, MessageSquare, Sparkles, CreditCard, ArrowRight } from 'lucide-react';
import { notificationsApi, type NotificationType } from '../lib/api';
import { getSocket } from '../lib/socket';
import PageTransition from '../components/PageTransition';
import { groupNotifications, type NotificationGroup } from '../lib/notifications';
import {
  StaggerContainer,
  StaggerItem,
  AnimatedNumber,
  EmptyStateIllustration,
} from '../components/animations/MotionComponents';

function GroupedNotificationCard({
  group,
  onMarkRead,
}: {
  group: NotificationGroup;
  onMarkRead: (group: NotificationGroup) => void;
}) {
  const latest = group.latest;
  const isUnread = group.unreadCount > 0;
  const isChat = latest.type === 'Chat';
  const isPayment = latest.type === 'Payment' || latest.type === 'Reward';
  const primaryLabel = isChat && group.count > 1 ? `${group.count} new messages` : latest.title;
  const secondaryLabel =
    isChat && group.count > 1
      ? latest.message
      : group.count > 1
        ? `${group.count} updates grouped together`
        : latest.message;

  return (
    <motion.div
      whileHover={{ y: -2 }}
      className={`glass-panel relative overflow-hidden p-4 sm:p-5 transition-shadow duration-200 hover:shadow-lg rounded-2xl border ${
        isUnread
          ? 'border-indigo-500/40 bg-indigo-50/20 dark:bg-indigo-950/20'
          : 'border-slate-200/60 dark:border-slate-800'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs"
            style={{
              background: isChat
                ? 'linear-gradient(135deg, #10b981, #059669)'
                : isPayment
                ? 'linear-gradient(135deg, #f59e0b, #d97706)'
                : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            }}
          >
            {isChat ? <MessageSquare size={18} /> : isPayment ? <CreditCard size={18} /> : <Sparkles size={18} />}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">{primaryLabel}</h3>
              {isUnread && <span className="h-2 w-2 rounded-full bg-indigo-500 animate-ping" />}
              {group.count > 1 && (
                <span className="rounded-full px-2 py-0.5 text-[10px] font-black bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  +{group.count}
                </span>
              )}
              {group.unreadCount > 0 && (
                <span className="rounded-full px-2 py-0.5 text-[10px] font-black bg-rose-500 text-white">
                  +{group.unreadCount} new
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">{secondaryLabel}</p>
            <p className="text-[11px] text-slate-400 font-mono">
              {new Date(latest.createdAt).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0 pt-2 sm:pt-0">
          <span className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10">
            {latest.type}
          </span>
          <div className="flex items-center gap-2">
            <Link
              to={latest.relatedId ? `/${latest.type === 'Chat' ? 'messages' : 'matches'}/${latest.relatedId}` : '/notifications'}
              className="dash-btn-primary py-1.5 px-3.5 text-xs font-bold shadow-xs inline-flex items-center gap-1"
            >
              <span>Open</span> <ArrowRight size={12} />
            </Link>
            {isUnread && (
              <button
                type="button"
                onClick={() => onMarkRead(group)}
                className="dash-btn-secondary py-1.5 px-3 text-xs font-bold"
              >
                <CheckCheck size={13} />
                <span className="hidden sm:inline">Mark read</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationType[]>([]);
  const [filterType, setFilterType] = useState<string>('All');
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    try {
      const res = await notificationsApi.getAll();
      setNotifications(res.data.notifications || []);
    } catch {
      toast.error('Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();

    const socket = getSocket();
    if (!socket) return;

    const handleNewNotification = (newNotif: NotificationType) => {
      setNotifications((prev) => [newNotif, ...prev]);
      toast.custom(() => (
        <div className="glass-panel flex items-center gap-3 p-4 shadow-xl border border-indigo-500/30 rounded-2xl">
          <Sparkles className="text-indigo-500" size={18} />
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{newNotif.title}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{newNotif.message}</p>
          </div>
        </div>
      ));
    };

    socket.on('notification:new', handleNewNotification);
    return () => {
      socket.off('notification:new', handleNewNotification);
    };
  }, []);

  const handleMarkGroupRead = async (group: NotificationGroup) => {
    try {
      await Promise.all(
        group.items
          .filter((notification) => !notification.isRead)
          .map((notification) => notificationsApi.markRead(notification._id))
      );
      setNotifications((prev) =>
        prev.map((notification) =>
          group.items.some((item) => item._id === notification._id) ? { ...notification, isRead: true } : notification
        )
      );
    } catch {
      toast.error('Failed to update notification.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((prev) => prev.map((notification) => ({ ...notification, isRead: true })));
      toast.success('All notifications marked as read.');
    } catch {
      toast.error('Failed to clear notifications.');
    }
  };

  const grouped = useMemo(() => groupNotifications(notifications), [notifications]);
  const filtered = useMemo(
    () =>
      grouped.filter((group) => filterType === 'All' || group.latest.type === filterType),
    [filterType, grouped]
  );

  const unreadCount = useMemo(
    () => grouped.filter((group) => group.unreadCount > 0).length,
    [grouped]
  );

  return (
    <PageTransition className="space-y-6 py-2 pb-24 max-w-7xl mx-auto">
      {/* 1. Hero Glass Banner */}
      <div className="glass-hero-banner relative p-6 sm:p-8 lg:p-10 rounded-3xl border border-indigo-500/20 shadow-xl overflow-hidden">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2 max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="flex items-center gap-2"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-xs">
                <Bell size={12} /> Notification Center
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-white"
            >
              Notifications &amp; Alerts{' '}
              {unreadCount > 0 && (
                <span className="text-indigo-600 dark:text-indigo-400">
                  (<AnimatedNumber value={unreadCount} /> Unread)
                </span>
              )}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 font-medium"
            >
              Live updates on item matches, incoming chat messages, verification status changes, and reward milestones.
            </motion.p>
          </div>

          {unreadCount > 0 && (
            <motion.button
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleMarkAllRead}
              className="dash-btn-primary shrink-0 py-2.5 px-4 text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
            >
              <CheckCheck size={14} />
              <span>Mark all as read</span>
            </motion.button>
          )}
        </div>
      </div>

      {/* 2. Filter Pills */}
      <div className="flex flex-wrap gap-2 pb-2">
        {['All', 'Match', 'Chat', 'Payment', 'Reward', 'Item'].map((type) => {
          const isSelected = filterType === type;
          return (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                isSelected
                  ? 'bg-indigo-600 text-white shadow-xs scale-102'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {type}
            </button>
          );
        })}
      </div>

      {/* 3. Notifications List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-panel animate-pulse p-6 rounded-2xl h-24 bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-panel p-12 text-center rounded-3xl space-y-3">
          <EmptyStateIllustration type="notification" />
          <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">All caught up!</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            You do not have any {filterType !== 'All' ? filterType.toLowerCase() : ''} notifications right now.
          </p>
        </div>
      ) : (
        <StaggerContainer staggerDelay={0.05} className="space-y-3">
          {filtered.map((group) => (
            <StaggerItem key={group.key}>
              <GroupedNotificationCard group={group} onMarkRead={handleMarkGroupRead} />
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}
    </PageTransition>
  );
}
