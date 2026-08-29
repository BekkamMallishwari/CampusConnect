import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles,
  Search,
  MapPin,
  Megaphone,
  AlertCircle,
  Users,
  Bus,
  GraduationCap,
  CreditCard,
  TrendingUp,
  Cpu,
  ShieldCheck,
  ChevronDown,
  Lock,
  FileCheck,
  Server,
  HeartHandshake,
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
      title: 'Lost & Found',
      tag: 'Core Platform',
      icon: Search,
      color: 'from-blue-600 to-indigo-600',
      description:
        'Students and staff can report lost or found items and use intelligent matching to help reunite belongings with their owners swiftly and securely.',
    },
    {
      id: 2,
      title: 'Campus Map',
      tag: 'Navigation',
      icon: MapPin,
      color: 'from-emerald-600 to-teal-600',
      description:
        'Help users discover important campus locations, academic buildings, lecture halls, and pin exact lost or found item coordinates.',
    },
    {
      id: 3,
      title: 'Announcements',
      tag: 'Campus Updates',
      icon: Megaphone,
      color: 'from-amber-500 to-orange-600',
      description:
        'Provide a centralized, real-time board for important campus notices, departmental bulletins, and university administration updates.',
    },
    {
      id: 4,
      title: 'Smart Complaints',
      tag: 'Student Support',
      icon: AlertCircle,
      color: 'from-rose-500 to-pink-600',
      description:
        'Help students and staff report campus issues, facility maintenance requests, and administrative inquiries with structured tracking.',
    },
    {
      id: 5,
      title: 'Clubs & Community',
      tag: 'Student Life',
      icon: Users,
      color: 'from-purple-600 to-indigo-600',
      description:
        'Connect students with campus clubs, student chapters, cultural events, sports activities, and peer communities across departments.',
    },
    {
      id: 6,
      title: 'Bus Tracking',
      tag: 'Transit',
      icon: Bus,
      color: 'from-cyan-600 to-blue-600',
      description:
        'Provide campus transportation schedules, live transit routes, shuttle timing updates, and commuter pickup points across campuses.',
    },
    {
      id: 7,
      title: 'Faculty Directory',
      tag: 'Academic',
      icon: GraduationCap,
      color: 'from-violet-600 to-purple-600',
      description:
        'Help students find faculty members, department chairs, office hours, research specializations, and institutional contact details.',
    },
    {
      id: 8,
      title: 'Payments',
      tag: 'Fintech',
      icon: CreditCard,
      color: 'from-indigo-600 to-blue-700',
      description:
        'Provide seamless, secure campus payment functionality for rewards, event passes, and fees powered by official Razorpay integration.',
    },
    {
      id: 9,
      title: 'AI Revenue Recovery',
      tag: 'Track 03 Engine',
      icon: TrendingUp,
      color: 'from-fuchsia-600 to-purple-700',
      description:
        'CampusConnect includes an AI-powered financial operations layer that detects revenue-at-risk payment events, diagnoses failure root causes, recommends bounded interventions, and keeps humans in control of sensitive financial decisions.',
    },
    {
      id: 10,
      title: 'AI & Intelligent Automation',
      tag: 'Machine Learning',
      icon: Cpu,
      color: 'from-teal-600 to-emerald-700',
      description:
        'Intelligent automation assists users with multimodal item matching, smart search suggestions, and operational triage while strictly maintaining human oversight for sensitive actions.',
    },
  ];

  const securityPillars = [
    {
      title: 'Privacy by Design',
      desc: 'Personal contact information remains protected until both parties verify item ownership.',
      icon: Lock,
    },
    {
      title: 'HMAC SHA-256 Verification',
      desc: 'Every incoming Razorpay webhook is cryptographically verified and deduplicated with idempotency keys.',
      icon: ShieldCheck,
    },
    {
      title: 'Immutable Audit Trail',
      desc: 'All diagnoses, recovery interventions, human approvals, and stopping rules are recorded in an append-only ledger.',
      icon: FileCheck,
    },
    {
      title: 'Bounded Safety Engine',
      desc: 'Recovery actions are constrained to maximum retry limits, student fatigue rules, and manual gates.',
      icon: Server,
    },
  ];

  const faqs = [
    {
      q: 'How does AI Matching work in Lost & Found?',
      a: 'CampusConnect AI combines semantic title and description analysis with visual attribute matching to compare reported lost items with found items in real-time, assigning a confidence score to potential matches.',
    },
    {
      q: 'How does the Track 03 AI Revenue Recovery engine operate?',
      a: 'When a campus payment drops or fails during 3D-Secure verification, the autonomous engine detects the event, classifies the root cause, calculates risk, and either provides self-service retry guidance or escalates to an admin via approval workflows.',
    },
    {
      q: 'Can the AI execute financial actions without human permission?',
      a: 'No. CampusConnect adheres to a strict 100% manual human approval policy for sensitive actions (risk score ≥ 85 or sensitive recovery types). The AI recommends; authorized human administrators make the final decision.',
    },
    {
      q: 'Is my student payment information safe?',
      a: 'Yes. CampusConnect never stores credit card details or bank passwords. All payments are processed directly through Razorpay with 256-bit SSL encryption and verified webhook telemetry.',
    },
  ];

  return (
    <PageTransition className="space-y-10 py-2 pb-24 max-w-7xl mx-auto">
      {/* 1. Hero Banner */}
      <div className="glass-hero-banner relative p-6 sm:p-10 lg:p-12 overflow-hidden rounded-3xl border border-indigo-500/20 shadow-xl">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="max-w-2xl space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-xs">
                <Sparkles size={12} /> University Portal
              </span>
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                CampusConnect Platform
              </span>
            </div>

            <div className="pt-1">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                About CampusConnect
              </h1>
              <p className="text-sm sm:text-base font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
                &ldquo;Making campus lost &amp; found simpler, faster, and more connected.&rdquo;
              </p>
            </div>

            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 font-medium pt-1">
              CampusConnect is a university-focused digital platform designed to make campus life more connected, organized, and intelligent. It bridges students, faculty, and administrators with unified lost &amp; found, campus discovery, smart operations, and an autonomous, human-governed revenue recovery engine.
            </p>
          </div>

          {/* Right Campus Building Photo */}
          <div className="shrink-0 w-full sm:w-80 lg:w-96 mx-auto lg:mx-0">
            <div className="relative rounded-3xl overflow-hidden border border-white/20 dark:border-indigo-500/30 shadow-2xl bg-slate-900 group">
              <img
                src="/campus_vignan.jpg"
                alt="Vignan Institute of Technology & Science Campus"
                className="w-full h-56 sm:h-64 object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent pointer-events-none" />
              <div className="absolute bottom-3 left-4 right-4">
                <span className="inline-block rounded-full bg-indigo-600/90 text-white px-2.5 py-0.5 text-[9.5px] font-black uppercase tracking-wider backdrop-blur-xs mb-1">
                  Campus Overview
                </span>
                <p className="text-xs font-bold text-white leading-tight drop-shadow-sm">
                  Vignan Institute of Technology &amp; Science
                </p>
                <p className="text-[10px] text-slate-300">
                  Empowering smart campus services &amp; student life
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Responsible AI & Human Oversight (Highlighted Section) */}
      <section className="glass-panel p-6 sm:p-8 rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/5 via-slate-50/50 to-indigo-500/5 dark:from-amber-950/20 dark:via-slate-900/60 dark:to-indigo-950/20 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <ShieldCheck size={20} className="shrink-0" />
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Responsible AI &amp; Human Oversight
              </h2>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300 font-medium">
              CampusConnect uses AI to assist with matching, analysis, and operational recommendations. Sensitive financial recovery actions remain bounded by predefined safety rules and require explicit human approval when approval is required.
            </p>
          </div>
          <div className="shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-black uppercase tracking-wider">
              <HeartHandshake size={14} /> 100% Human Governed
            </span>
          </div>
        </div>
      </section>

      {/* 3. Platform Capabilities & Features (10 Key Features) */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            Key Platform Features
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
            Explore the core pillars powering the comprehensive CampusConnect digital ecosystem.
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
                      {item.id}. {item.title}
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

      {/* 4. Security & Privacy Architecture */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            Security, Privacy &amp; Integrity
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
            Architected to meet high standards for campus privacy, cryptographic integrity, and compliance.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {securityPillars.map((p, idx) => {
            const Icon = p.icon;
            return (
              <div key={idx} className="glass-panel p-5 rounded-3xl border space-y-2.5">
                <div className="h-9 w-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Icon size={18} />
                </div>
                <h3 className="text-xs font-black text-slate-900 dark:text-white">{p.title}</h3>
                <p className="text-[11.5px] text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
                  {p.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Technology Stack Overview */}
      <section className="glass-panel p-6 sm:p-8 rounded-3xl border space-y-4">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
            Technology &amp; Integration Overview
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            High-performance modern stack built for scale, resilience, and real-time operations.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
          {[
            { label: 'React 19 + Vite', sub: 'Responsive Frontend' },
            { label: 'TypeScript', sub: 'End-to-End Type Safety' },
            { label: 'Node.js + Express', sub: 'REST & Webhooks' },
            { label: 'MongoDB Atlas', sub: 'Optimized Datastore' },
            { label: 'Socket.IO', sub: 'Real-Time Telemetry' },
            { label: 'Razorpay Payments', sub: 'Track 03 AI Recovery' },
          ].map((t, idx) => (
            <div key={idx} className="p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 text-center space-y-0.5">
              <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">{t.label}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">{t.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. FAQ Accordion */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            Frequently Asked Questions
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
            Common questions regarding campus platform features and AI capabilities.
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
