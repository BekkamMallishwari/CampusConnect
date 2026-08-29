# 🎓 CampusConnect AI — Autonomous Revenue Recovery & Campus Finance Operations

> **Official Entry for Razorpay AI Builder Internship Buildathon 2026**
> **Primary Track:** `TRACK 03 — AI REVENUE RECOVERY`
> Live Application: [https://campusconnect-app-eight.vercel.app/](https://campusconnect-app-eight.vercel.app/)
> Repository: [https://github.com/BekkamMallishwari/CampusConnect.git](https://github.com/BekkamMallishwari/CampusConnect.git)

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-blue?style=for-the-badge&logo=vercel)](https://campusconnect-app-eight.vercel.app)
[![Track 03](https://img.shields.io/badge/Razorpay%20AI%20Buildathon-Track%2003%20AI%20Revenue%20Recovery-orange?style=for-the-badge&logo=razorpay)](https://campusconnect-app-eight.vercel.app/finance-ai)
[![HMAC SHA-256](https://img.shields.io/badge/Webhooks-HMAC%20SHA--256%20Verified-emerald?style=for-the-badge&logo=security)](https://campusconnect-app-eight.vercel.app/finance-ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-purple?style=for-the-badge)](LICENSE)

---

## 📌 Executive Pitch & Product Story

In higher education campus ecosystems, micro-payments—such as lost & found reward settlements, lab deposits, canteen cards, and event registrations—suffer from high abandonment and silent failures:
1. **Silent Revenue Loss:** Transient 3DS drops, bank server timeouts, and card network throttling leave transactions unrecovered.
2. **Fatigue & Over-Retrying:** Without intelligent stopping rules, automated retries spam users and trigger bank fraud flags.
3. **Black Box Interventions:** Administrators lack cryptographic audit trails showing who authorized recovery interventions and why.

**CampusConnect AI** transforms standard Razorpay payment events into an **Autonomous Revenue Recovery & Campus Finance Operations Engine**:
- **Detects Revenue at Risk** directly from Razorpay webhooks and gateway failure codes in real-time.
- **Diagnoses Root Causes** (3DS timeouts, card network degradation, balance constraints, velocity spikes).
- **Determines Bounded Interventions** (instant retry tokens, alternate payment methods, human-in-the-loop approvals).
- **Enforces Safety & Stopping Rules** (maximum retry limits, time-based expiration, immediate settlement halting, security escalation).
- **Provides Compliant Audit Trails** logging all webhook deliveries, signature verifications, AI diagnoses, and human actions immutably.
- **Measures Actual Recovered Revenue** tracking baseline recovery rates and preventing false positive claims.

---

## 🏗️ Architecture & Recovery Workflow

```mermaid
flowchart TD
    A[Student / Payer Checkout] -->|Razorpay Gateway| B[Payment Failure / Drop Event]
    B -->|Webhook POST /api/payments/webhook| C[HMAC SHA-256 Signature Verification]
    C -->|Verified & Idempotent| D[Payment Persistence & State Machine]
    D -->|Async Safety Decoupled| E[AI Failure Diagnostics Engine]

    subgraph AI Telemetry & Risk Diagnosis
        E -->|Analyze Root Cause| F{Failure Category}
        F -->|Gateway Timeout / Network| G1[Recovery Action: Instant Retry Token]
        F -->|Insufficient Funds / Card Drop| G2[Recovery Action: Alternate Rail UPI/Card]
        F -->|High Value / Anomaly| G3[Human-in-the-Loop Approval Gateway]
    end

    subgraph Bounded Execution & Stopping Rules
        G1 --> H{Stopping Rule Check}
        G2 --> H
        G3 -->|Admin Approved| H
        H -->|Attempts >= Max Limit| I1[HALT WORKFLOW: State = STOPPED]
        H -->|Time Expired / User Settled| I2[HALT WORKFLOW: State = RECOVERED]
        H -->|Within Bounds| J[Dispatch Recovery Notification / Link]
    end

    J -->|User Executes Recovery| K[Razorpay Recovery Checkout]
    K -->|Payment Success / Webhook| L[Mark Payment Recovered]
    L --> M[Update Ledger: recoveryStatus = RECOVERED]
    M --> N[Immutable Audit Trail & Recovery Metrics]
```

Detailed technical documentation: [docs/ARCHITECTURE.md](file:///Users/mallishwari/CampusConnect/docs/ARCHITECTURE.md) and [docs/DEMO_GUIDE.md](file:///Users/mallishwari/CampusConnect/docs/DEMO_GUIDE.md).

---

## 🎯 5-Minute Buildathon Evaluator Guide

### Step 1: Open AI Finance Center
1. Navigate to `/finance-ai` in your browser.
2. Observe the top telemetry banner:
   - **Revenue at Risk:** Total amount currently in failed state and eligible for recovery.
   - **Revenue Recovered:** Measured recovered revenue linked to successful retries.
   - **Stopping Rules:** Count and volume of cases stopped by safety limits.
   - **Webhook Health:** Total HMAC SHA-256 verified webhook events.

### Step 2: Observe the 8-Step Autonomous Pipeline
- Review the interactive visual flow:
  `Payment → Webhook → Verify → Diagnose → Decide → Approve → Recover → Audit`

### Step 3: Inspect AI Case Explainability
1. In the **Recovery Action Center** tab, click **`Inspect`** on any transaction card.
2. Observe complete reasoning:
   - Failure root-cause diagnosis (e.g. 3DS timeout, bank gateway delay).
   - Exact revenue at risk.
   - AI recommendation & risk confidence score.
   - Human approval requirement indicator.
   - Assigned stopping rule condition.

### Step 4: Human-in-the-Loop Governance
1. Notice any case flagged as **`APPROVAL_REQUIRED`** (High Value / Risk Anomaly).
2. Human admin verifies details and clicks **`Approve Action`** (or Reject). Sensitive transactions are **never** auto-approved.

### Step 5: Webhook Stream & Immutable Audit Trail
1. Click the **`Razorpay Webhook Stream`** tab: inspect verified webhook event IDs, HMAC validation badges, and deduplication records.
2. Click the **`Immutable Audit Trail`** tab: review the tamper-evident chronological timeline of every decision.

### Step 6: Batch Evaluation
1. Click **`Batch Evaluation`** to run an on-demand real-time metric analysis across all live records.

---

## 🛡️ Stopping Rules & Safety Guardrails

To prevent spam, abuse, and regulatory violations, CampusConnect AI implements 4 deterministic stopping rules:

| Stopping Rule | Trigger Condition | System Action | Audit Log Event |
|---|---|---|---|
| **Max Retry Limit** | `recoveryAttempts >= 3` | Halts automated recovery, transitions state to `STOPPED` | `STOPPING_RULE_TRIGGERED` |
| **Immediate Settlement** | New successful payment linked | Terminates active workflow, transitions state to `RECOVERED` | `PAYMENT_RECOVERED` |
| **Time Expiration** | 72 hours without payer engagement | Halts active pursuit, marks case as `STOPPED` | `STOPPING_RULE_TRIGGERED` |
| **Security Escalation** | Risk Score >= 80 or Signature Tampering | Halts automation, requires human approval (`APPROVAL_REQUIRED`) | `ACTION_DISPATCHED` |

---

## 🔒 Razorpay Webhook & Cryptographic Verification

Incoming webhooks from Razorpay are verified before any state transitions:

```ts
const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
const expectedSignature = crypto
  .createHmac('sha256', webhookSecret)
  .update(rawBody)
  .digest('hex');

if (expectedSignature !== req.headers['x-razorpay-signature']) {
  // Reject tampered request & log security audit
  await PaymentAuditModel.create({ eventType: 'SIGNATURE_FAILED' });
  return res.status(400).json({ success: false, message: 'Invalid signature' });
}
```

**Idempotency:** Webhook event IDs are stored in MongoDB. Duplicate deliveries are safely acknowledged with `200 OK` without triggering duplicate recovery workflows.

---

## 🧪 Comprehensive QA Test Suites

The repository includes automated test suites validating all Track 03 capabilities:

```bash
# Run Track 03 AI Revenue Recovery QA Suite (32 tests)
npm run qa:recovery --prefix backend

# Run AI Finance Diagnostics QA Suite
npm run qa:finance --prefix backend
```

---

## 🚀 Local Installation & Setup

### Prerequisites
- Node.js >= 18.0.0
- MongoDB instance (Local or Atlas)
- Razorpay Test Mode API Keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`)

### 1. Clone Repository
```bash
git clone https://github.com/BekkamMallishwari/CampusConnect.git
cd CampusConnect
```

### 2. Backend Setup
```bash
cd backend
npm install
npm run build
npm run dev
```

### 3. Frontend Setup
```bash
cd ../frontend
npm install
npm run build
npm run dev
```

Visit `http://localhost:5173/finance-ai` to access the AI Revenue Recovery Center.

---

## 📄 License & Buildathon Rights

Built for the **Razorpay AI Builder Internship Buildathon 2026 (Track 03: AI Revenue Recovery)**.
Licensed under the [MIT License](LICENSE).
