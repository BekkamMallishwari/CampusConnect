import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles,
  Search,
  MapPin,
  AlertCircle,
  CreditCard,
  Cpu,
  ChevronDown,
  RefreshCw,
  Gift,
  ShieldCheck,
} from 'lucide-react';
import PageTransition from '../components/PageTransition';

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35 } },
};

export default function AboutPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const platformFeatures = [
    {
      id: 1,
      title: 'Lost Items',
      tag: 'Core Feature',
      icon: Search,
      color: 'from-rose-500 to-red-600',
      description:
        'Students and staff can easily report items they have lost. By providing accurate details, descriptions, and a photo, our system actively attempts to identify potential matches among found items.',
    },
    {
      id: 2,
      title: 'Found Items',
      tag: 'Core Feature',
      icon: ShieldCheck,
      color: 'from-emerald-600 to-teal-600',
      description:
        'Found an item? Report it quickly with an image and location. The platform keeps the finder and item secure while searching the database to locate the rightful owner.',
    },
    {
      id: 3,
      title: 'AI Analysis & Matching',
      tag: 'Smart System',
      icon: Cpu,
      color: 'from-blue-600 to-indigo-600',
      description:
        'CampusConnect utilizes AI to automatically analyze item titles, descriptions, and categories. It assists in matching reported lost items with found items in real-time, providing match confidence scores.',
    },
    {
      id: 4,
      title: 'Campus Map',
      tag: 'Navigation',
      icon: MapPin,
      color: 'from-amber-500 to-orange-600',
      description:
        'A dedicated campus map allows users to pinpoint exactly where an item was lost or found. This geographic context greatly improves the chances of recovering misplaced belongings.',
    },
    {
      id: 5,
      title: 'Secure Payments',
      tag: 'Transactions',
      icon: CreditCard,
      color: 'from-indigo-600 to-purple-600',
      description:
        'Integrated with Razorpay, CampusConnect facilitates secure reward transactions. The robust payment system tracks initiated payments and verifies success through secure webhooks.',
    },
    {
      id: 6,
      title: 'Rewards System',
      tag: 'Incentives',
      icon: Gift,
      color: 'from-fuchsia-600 to-pink-600',
      description:
        'Owners can optionally offer a monetary reward for their lost belongings. Finders can accept these rewards upon returning the item, creating a trusted and incentivized community.',
    },
  ];

  const failureRecoveryTips = [
    'Check your bank statement or payment application to see if the amount was actually deducted before trying again.',
    'Wait a few minutes. Sometimes payment gateways or banks experience minor delays in sending the success status.',
    'Do not make duplicate payments immediately. If a transaction fails but money is deducted, it is typically auto-refunded by your bank within 3-5 business days.',
    'If the platform shows a failed status, you can safely initiate a new payment attempt for the reward.',
    'Contact support if a payment anomaly persists or if you need manual verification of a webhook status.',
  ];

  const faqs = [
    {
      q: 'How do I report a lost item?',
      a: 'Navigate to the "Report Lost Item" page, provide a clear title, category, description, the location it was lost, and upload an image if you have one. Our AI will automatically begin looking for matches.',
    },
    {
      q: 'What happens when I report a found item?',
      a: 'The item is logged into the system, and AI matching scans against existing lost reports. Potential owners will be notified, and they can contact you securely through the platform to arrange a return.',
    },
    {
      q: 'How does the AI Matching work?',
      a: 'The system uses AI to analyze the descriptions and characteristics of both lost and found items. It compares these details to calculate a match score, helping reunite owners with their items faster.',
    },
    {
      q: 'How does the reward payment process work?',
      a: 'If an owner sets a reward, they can initiate a secure Razorpay payment once the item is confirmed returned. The payment is processed securely, and the finder is compensated.',
    },
  ];

  return (
    <PageTransition className="space-y-10 py-2 pb-24 max-w-7xl mx-auto">
      {/* Hero Banner */}
      <div className="glass-hero-banner relative p-6 sm:p-10 lg:p-12 overflow-hidden rounded-3xl border border-indigo-500/20 shadow-xl">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="max-w-2xl space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-xs">
                <Sparkles size={12} /> University Platform
              </span>
            </div>

            <div className="pt-1">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                About CampusConnect
              </h1>
              <p className="text-sm sm:text-base font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
                Your smart, secure campus lost and found ecosystem.
              </p>
            </div>

            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 font-medium pt-1">
              CampusConnect is a dedicated university Lost &amp; Found platform that uses AI-assisted matching, campus location mapping, and secure reward payments to help students and staff recover their lost belongings quickly and safely.
            </p>
          </div>
        </div>
      </div>

      {/* Platform Features */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            Core Features
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
            Everything you need to report, find, and recover items on campus.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {platformFeatures.map((item) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.id}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={fadeUp}
                className="glass-panel p-5 rounded-3xl border space-y-3 transition hover:border-indigo-500/40 hover:shadow-lg flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr ${item.color} text-white shadow-xs`}>
                      <Icon size={20} />
                    </div>
                    <span className="text-[10.5px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {item.tag}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 font-medium mt-1.5">
                      {item.description}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Payment Failures & Recovery */}
      <section className="glass-panel p-6 sm:p-8 rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/5 via-slate-50/50 to-orange-500/5 dark:from-amber-950/20 dark:via-slate-900/60 dark:to-orange-950/20 shadow-md">
        <div className="flex items-center gap-2 mb-4 text-amber-600 dark:text-amber-400">
          <AlertCircle size={22} className="shrink-0" />
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
            Payment &amp; Reward Failures — How to Overcome Them
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 mb-4 font-medium">
          If your reward transaction through Razorpay fails or gets interrupted, please follow these practical steps to ensure your money is safe and the reward process can continue:
        </p>
        <ul className="space-y-3">
          {failureRecoveryTips.map((tip, idx) => (
            <li key={idx} className="flex items-start gap-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium">
              <div className="mt-0.5 shrink-0 h-5 w-5 rounded-full bg-amber-500/20 text-amber-600 flex items-center justify-center border border-amber-500/30">
                <RefreshCw size={10} />
              </div>
              <p className="leading-relaxed">{tip}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* FAQ Accordion */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            Frequently Asked Questions
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
            Common questions regarding how the platform operates.
          </p>
        </div>

        <div className="space-y-2.5">
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="glass-panel overflow-hidden rounded-2xl border transition hover:border-indigo-500/30"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between p-4 text-left font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    size={16}
                    className={`shrink-0 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-indigo-600' : ''}`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 dark:border-slate-800/80 px-4 pb-4 pt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 font-medium">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </PageTransition>
  );
}

