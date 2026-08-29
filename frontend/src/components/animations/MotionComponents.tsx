import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';
import { Search, CreditCard, Bell, Cpu, HelpCircle, ShieldCheck } from 'lucide-react';

// ─── Design Tokens & Animation Constants ───────────────────────────────────────
export const ANIMATION_DURATIONS = {
  page: 0.45,
  card: 0.35,
  hover: 0.2,
  modal: 0.25,
  stagger: 0.07,
} as const;

export const ANIMATION_EASINGS = {
  premium: [0.16, 1, 0.3, 1] as const,
  easeOut: 'easeOut' as const,
  easeInOut: 'easeInOut' as const,
};

export interface MotionProps extends HTMLMotionProps<'div'> {
  delay?: number;
  duration?: number;
  className?: string;
  children?: React.ReactNode;
}

// ─── 1. PageTransition Component ───────────────────────────────────────────────
export function PageTransitionWrapper({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={`min-w-0 ${className}`}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: ANIMATION_DURATIONS.page, ease: ANIMATION_EASINGS.premium }}
      className={`min-w-0 ${className}`}
    >
      {children}
    </motion.div>
  );
}

// ─── 2. FadeIn Component ───────────────────────────────────────────────────────
export function FadeIn({
  children,
  delay = 0,
  duration = ANIMATION_DURATIONS.card,
  className = '',
  ...props
}: MotionProps) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration, delay, ease: ANIMATION_EASINGS.easeOut }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

// ─── 3. FadeInUp Component ─────────────────────────────────────────────────────
export function FadeInUp({
  children,
  delay = 0,
  duration = ANIMATION_DURATIONS.card,
  yOffset = 12,
  className = '',
  ...props
}: MotionProps & { yOffset?: number }) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration, delay, ease: ANIMATION_EASINGS.premium }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

// ─── 4. RevealOnScroll Component ───────────────────────────────────────────────
export function RevealOnScroll({
  children,
  delay = 0,
  duration = ANIMATION_DURATIONS.page,
  className = '',
  ...props
}: MotionProps) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-20px' }}
      transition={{ duration, delay, ease: ANIMATION_EASINGS.premium }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

// ─── 5. StaggerContainer & StaggerItem ─────────────────────────────────────────
export function StaggerContainer({
  children,
  staggerDelay = ANIMATION_DURATIONS.stagger,
  className = '',
  ...props
}: {
  children: React.ReactNode;
  staggerDelay?: number;
  className?: string;
} & HTMLMotionProps<'div'>) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="initial"
      whileInView="animate"
      viewport={{ once: true, margin: '-20px' }}
      variants={{
        initial: {},
        animate: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
  ...props
}: {
  children: React.ReactNode;
  className?: string;
} & HTMLMotionProps<'div'>) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        initial: { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0, transition: { duration: 0.4, ease: ANIMATION_EASINGS.premium } },
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

// ─── 6. AnimatedNumber Component ───────────────────────────────────────────────
export function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  duration = 1000,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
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

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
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
  }, [value, duration, shouldReduceMotion]);

  const formatted = decimals > 0 ? displayValue.toFixed(decimals) : Math.round(displayValue).toLocaleString('en-IN');

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

// ─── 7. FloatingElement Component ──────────────────────────────────────────────
export function FloatingElement({
  children,
  offset = 6,
  duration = 5,
  className = '',
}: {
  children: React.ReactNode;
  offset?: number;
  duration?: number;
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      animate={{ y: [0, -offset, 0] }}
      transition={{ duration, repeat: Infinity, ease: 'easeInOut' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ─── 8. AnimatedIcon Component ─────────────────────────────────────────────────
export function AnimatedIcon({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`group transition-transform duration-200 hover:scale-110 hover:rotate-3 ${className}`}>
      {children}
    </div>
  );
}

// ─── 9. PulseIndicator Component ───────────────────────────────────────────────
export function PulseIndicator({
  status = 'active',
  className = '',
}: {
  status?: 'active' | 'warning' | 'error' | 'idle';
  className?: string;
}) {
  const colors = {
    active: 'bg-emerald-500',
    warning: 'bg-amber-500',
    error: 'bg-rose-500',
    idle: 'bg-slate-400',
  };

  const color = colors[status] || colors.active;

  return (
    <span className={`relative flex h-2 w-2 ${className}`}>
      <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${color} opacity-75`} />
      <span className={`relative inline-flex h-2 w-2 rounded-full ${color}`} />
    </span>
  );
}

// ─── 10. Shimmer Skeleton Component ────────────────────────────────────────────
export function Shimmer({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/80 ${className}`}
    />
  );
}

// ─── 11. EmptyStateIllustration Component ──────────────────────────────────────
export function EmptyStateIllustration({
  type = 'search',
  className = '',
}: {
  type?: 'search' | 'payment' | 'notification' | 'ai' | 'support';
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();

  const iconMap = {
    search: Search,
    payment: CreditCard,
    notification: Bell,
    ai: Cpu,
    support: HelpCircle,
  };

  const Icon = iconMap[type] || Search;

  const content = (
    <div className={`mx-auto flex items-center justify-center gap-3 py-3 ${className}`}>
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-500/20 bg-indigo-50/60 dark:bg-indigo-950/40 shadow-xs text-indigo-600 dark:text-indigo-400">
        <Icon size={20} />
      </div>
      <div className="flex items-center text-slate-300 dark:text-slate-700">
        <span className="h-0.5 w-5 bg-current" />
        <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-ping" />
        <span className="h-0.5 w-5 bg-current" />
      </div>
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-50/60 dark:bg-emerald-950/40 shadow-xs text-emerald-600 dark:text-emerald-400">
        <ShieldCheck size={20} />
      </div>
    </div>
  );

  if (shouldReduceMotion) return content;

  return (
    <motion.div
      animate={{ y: [0, -4, 0] }}
      transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
    >
      {content}
    </motion.div>
  );
}

// ─── 12. LostItemAnimatedVisual Component ──────────────────────────────────────
export function LostItemAnimatedVisual({
  className = '',
  size = 'md',
}: {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const shouldReduceMotion = useReducedMotion();

  const sizeClasses = {
    sm: 'w-24 h-24 sm:w-28 sm:h-28',
    md: 'w-36 h-36 sm:w-44 sm:h-44 lg:w-48 lg:h-48',
    lg: 'w-48 h-48 sm:w-56 sm:h-56 lg:w-64 lg:h-64',
  };

  const image = (
    <div className={`relative ${sizeClasses[size]} ${className}`}>
      {/* Outer ambient glow */}
      <div className="absolute -inset-1 rounded-3xl bg-gradient-to-tr from-rose-500/20 via-amber-500/20 to-cyan-500/20 blur-lg opacity-70 animate-pulse pointer-events-none" />

      {/* Main Image Container */}
      <div className="relative h-full w-full rounded-2xl sm:rounded-3xl overflow-hidden border border-white/20 dark:border-indigo-500/30 shadow-2xl bg-black">
        <img
          src="/lost_item_search.png"
          alt="Searching for lost items"
          className="h-full w-full object-cover"
        />

        {/* Shimmer Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />
      </div>

      {/* Micro-sparkle floating indicator */}
      {!shouldReduceMotion && (
        <>
          <motion.span
            animate={{ scale: [1, 1.25, 1], opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[10px] font-black text-black shadow-md"
          >
            ✦
          </motion.span>
          <motion.span
            animate={{ scale: [1, 1.3, 1], opacity: [0.5, 0.9, 0.5] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
            className="absolute -bottom-1 -left-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-cyan-400 text-[9px] font-black text-black shadow-md"
          >
            ★
          </motion.span>
        </>
      )}
    </div>
  );

  if (shouldReduceMotion) return image;

  return (
    <motion.div
      animate={{ y: [0, -5, 0] }}
      transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
    >
      {image}
    </motion.div>
  );
}

// ─── 13. FoundItemAnimatedVisual Component ─────────────────────────────────────
export function FoundItemAnimatedVisual({
  className = '',
  size = 'md',
}: {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const shouldReduceMotion = useReducedMotion();

  const sizeClasses = {
    sm: 'w-24 h-24 sm:w-28 sm:h-28',
    md: 'w-36 h-36 sm:w-44 sm:h-44 lg:w-52 lg:h-52',
    lg: 'w-48 h-48 sm:w-56 sm:h-56 lg:w-64 lg:h-64',
  };

  const image = (
    <div className={`relative ${sizeClasses[size]} ${className}`}>
      {/* Outer ambient glow */}
      <div className="absolute -inset-1 rounded-3xl bg-gradient-to-tr from-emerald-500/20 via-teal-500/20 to-indigo-500/20 blur-lg opacity-70 animate-pulse pointer-events-none" />

      {/* Main Image Container */}
      <div className="relative h-full w-full rounded-2xl sm:rounded-3xl overflow-hidden border border-white/30 dark:border-emerald-500/30 shadow-2xl bg-[#E6ECF5] dark:bg-slate-900 p-2 flex items-center justify-center">
        <img
          src="/found_items_collection.png"
          alt="Found items collection"
          className="h-full w-full object-contain drop-shadow-md rounded-xl"
        />

        {/* Shimmer Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/10 via-transparent to-transparent pointer-events-none" />
      </div>

      {/* Micro-indicator badge */}
      {!shouldReduceMotion && (
        <>
          <motion.span
            animate={{ scale: [1, 1.2, 1], opacity: [0.7, 1, 0.7] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-black text-white shadow-md"
          >
            ✓
          </motion.span>
          <motion.span
            animate={{ scale: [1, 1.25, 1], opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
            className="absolute -bottom-1 -left-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-indigo-500 text-[9px] font-black text-white shadow-md"
          >
            ✦
          </motion.span>
        </>
      )}
    </div>
  );

  if (shouldReduceMotion) return image;

  return (
    <motion.div
      animate={{ y: [0, -5, 0] }}
      transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
    >
      {image}
    </motion.div>
  );
}

// ─── 14. ModalMotion Component ─────────────────────────────────────────────────
export function ModalMotion({
  children,
  onClose,
  maxWidth = 'max-w-xl',
  className = '',
}: {
  children: React.ReactNode;
  onClose: () => void;
  maxWidth?: string;
  className?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: ANIMATION_DURATIONS.modal, ease: ANIMATION_EASINGS.premium }}
        className={`w-full ${maxWidth} overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </motion.div>
    </div>
  );
}
