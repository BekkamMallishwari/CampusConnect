# 🎓 CampusConnect AI — Autonomous Campus Finance & Operations

> **Razorpay AI Builder Internship 2026 Open Track Project**  
> An intelligent campus escrow, reward settlement, and autonomous financial operations platform combining **Razorpay Payments** with **Autonomous AI Finance Agents**.

[![Live App](https://img.shields.io/badge/Live%20App-Vercel-blue?style=flat-square)](https://campusconnect-app-eight.vercel.app)
[![Backend Status](https://img.shields.io/badge/API-Render-green?style=flat-square)](https://campusconnect-app-eight.vercel.app)
[![Razorpay Track](https://img.shields.io/badge/Track-Razorpay%20AI%20Builder%202026-blueviolet?style=flat-square)](#)

---

## 📌 Problem

Campus micro-transactions (lost & found rewards, event ticketing, peer escrows, canteen/services) frequently encounter:
1. **High Abandonment & Drop-offs:** Transient bank timeouts or 3DS drops leave students confused without clear recovery guidance.
2. **Opaque Settlement Failures:** Campus admins lack real-time visibility into why transactions fail or which failed funds are recoverable.
3. **Escrow Vulnerabilities:** Peer-to-peer exchanges risk fraudulent claims, signature manipulation, or rapid velocity attacks.

---

## 💡 Solution: CampusConnect AI

CampusConnect AI introduces an **Autonomous Campus Finance Agent** running alongside **Razorpay Payments**:
- **Real-Time Payment Intelligence:** Every transaction is analyzed server-side for statistical baselines, anomaly patterns, and velocity spikes.
- **Payment Failure Diagnostics:** When a payment is interrupted, the AI agent classifies the failure reason and issues actionable, 1-click recovery recommendations.
- **Automated Revenue Recovery:** Tracks recoverable amounts, provides frictionless retries, and automatically links recovered settlements in the ledger.
- **AI Finance Center:** A dedicated dashboard for financial telemetry, real-time anomaly feeds, and AI-driven insights.

---

## ⚡ Core Architecture & Workflow

```
Student / Campus Member
       ↓
Initiates Reward Escrow / Campus Service Payment (Razorpay)
       ↓
Backend Cryptographic Signature Verification (`/api/payments/verify`, `/api/payments/webhook`)
       ↓
Transaction Persistence in MongoDB (`Payment` Model with AI Risk & Recovery Fields)
       ↓
Autonomous AI Finance Agent (`aiFinanceAgentService.ts`)
  ├── Statistical & Behavioral Anomaly Detection (Velocity, Ticket Spike, Off-Hours)
  ├── Payment Failure Intelligence (Classification, Recovery Likelihood)
  └── Structured JSON Intelligence Synthesis (Risk Score 0-100, Recommendation)
       ↓
Controlled Action Engine (`financeActionEngine.ts`)
  ├── Real-time In-App & Socket.IO Alerts (Student & Admin)
  ├── Revenue Recovery Tracking (`recoveryStatus: 'recovered'`)
  └── Admin Review Queue Flagging
       ↓
AI Finance Center (`/finance-ai`)
  ├── Live Metrics: Settled Revenue, Recoverable Revenue, Recovered Revenue, Recovery Rate %
  ├── Autonomous Insights Feed (derived strictly from active database records)
  ├── Anomaly & Risk Ledger (Filter by Risk, Status, Anomalies, Recoveries)
  └── AI Transaction Diagnostic Inspector Modal
```

---

## 🧠 AI Finance Agent Intelligence Schema

The AI Finance Agent produces structured JSON intelligence for every payment lifecycle event:

```json
{
  "riskLevel": "low",
  "riskScore": 12,
  "category": "successful_payment",
  "anomalyDetected": false,
  "recommendation": "none",
  "action": "notify_success",
  "reason": "Payment verified successfully via Razorpay gateway. Standard security criteria satisfied.",
  "recoveryStatus": "none",
  "detectedPatterns": []
}
```

For an interrupted payment:
```json
{
  "riskLevel": "medium",
  "riskScore": 52,
  "category": "temporary_payment_failure",
  "anomalyDetected": false,
  "recommendation": "retry_payment",
  "action": "notify_student",
  "reason": "Payment failed due to temporary gateway or bank authorization timeout. The transaction is safely recoverable.",
  "recoveryStatus": "unrecovered",
  "detectedPatterns": []
}
```

For anomalous / high-risk activity:
```json
{
  "riskLevel": "high",
  "riskScore": 88,
  "category": "high_risk_anomaly",
  "anomalyDetected": true,
  "recommendation": "review_transaction",
  "action": "notify_admin",
  "reason": "Security Alert: Cryptographic signature mismatch detected during verification.",
  "recoveryStatus": "unrecovered",
  "detectedPatterns": [
    "Security Alert: Cryptographic signature mismatch detected during verification"
  ]
}
```

---

## 🛡️ Risk & Anomaly Detection Layer

1. **Failure Velocity Storms:** Flags users with $\ge 3$ checkout failures in $< 60$ minutes.
2. **Abnormal Ticket Size:** Identifies transactions $> 3.5\times$ the student's historical baseline.
3. **Off-Hours High Value:** Detects anomalous high-ticket payments initiated during unusual nocturnal hours (1:00 AM – 5:00 AM IST).
4. **Signature Tampering:** Immediately detects and isolates cryptographic payload tampering.

> **Security Principle:** Deterministic backend rules make all security-critical decisions. AI provides classification, diagnostics, explainability, and recovery workflows without autonomous fund manipulation.

---

## 📊 AI Finance Center Features

- **Real-Time Financial Telemetry:**
  - Total Settled Revenue (₹)
  - Revenue Recovery Rate (%)
  - Recoverable Revenue (₹)
  - Anomaly & High-Risk Counts
- **Autonomous AI Insights Feed:** Dynamic insight cards summarizing operational health, pending recoveries, and anomaly alerts.
- **Interactive AI Diagnostic Inspector:** Modal drawer with risk meters, plain-English explanations, gateway IDs, and 1-click retry.
- **Real-Time Synchronization:** Socket.IO updates the dashboard live as payments settle or recover.

---

## 🛠️ Tech Stack

### Frontend
- **Framework:** React 19 + TypeScript + Vite
- **Styling:** Tailwind CSS + Custom Design System
- **State & Real-time:** Socket.IO Client, React Router, Lucide Icons, Framer Motion
- **Hosting:** Vercel

### Backend
- **Runtime:** Node.js + Express + TypeScript
- **Database:** MongoDB Atlas (Mongoose ODM)
- **Payment Gateway:** Razorpay SDK (Orders, Verification, Webhooks)
- **AI Intelligence:** OpenAI GPT-4o-mini + Statistical Anomaly Engine
- **Communications:** Resend (Email), Socket.IO (Real-time events), SMS alerts
- **Hosting:** Render

---

## 🚀 Local Setup & Installation

### 1. Clone the repository
```bash
git clone https://github.com/BekkamMallishwari/CampusConnect.git
cd CampusConnect
```

### 2. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
# Fill in MONGO_URI, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, etc.
npm run dev
```

### 3. Frontend Setup
```bash
cd ../frontend
npm install
cp .env.example .env
npm run dev
```

---

## 🧪 Automated Verification Test Suites

CampusConnect AI includes comprehensive automated QA suites:

```bash
# Run AI Finance Intelligence & Recovery QA Suite (22 test assertions)
npx ts-node src/scripts/qa_finance_ai_verification.ts

# Run Persistent Transaction History QA Suite (31 test assertions)
npx ts-node src/scripts/qa_transactions_verification.ts

# Run Lost & Found Module QA Suite (26 test assertions)
npx ts-node src/scripts/qa_lost_found_verification.ts
```

---

## 🔒 Security & Compliance

- **Zero Client Trust:** All Razorpay payment signatures are cryptographically verified on the backend with HMAC SHA-256.
- **Server-Side Secret Isolation:** Secret keys (`RAZORPAY_KEY_SECRET`, `OPENAI_API_KEY`, `JWT_SECRET`) are never exposed to the client.
- **Role-Based Authorization:** Students can only inspect their own transactions; administrators have master ledger access.
- **Data Integrity:** All financial metrics and insights are derived exclusively from active MongoDB database records.

---

## 👥 Authors & Acknowledgements

Developed for the **Razorpay AI Builder Internship 2026 Open Track**.
Built by **Bekkam Mallishwari** (`bekkammallishwari1209@gmail.com`).
