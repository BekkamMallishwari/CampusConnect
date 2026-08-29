# Track 03 — AI Revenue Recovery Architecture

## 1. System Overview

CampusConnect AI operates an autonomous, deterministic, and human-in-the-loop **Revenue Recovery & Financial Operations Engine** designed on top of Razorpay APIs and Webhooks.

```
Payment Event
    │
    ▼
Razorpay Webhook (/api/payments/webhook)
    │
    ▼
Cryptographic HMAC SHA-256 Verification & Deduplication
    │
    ▼
AI Failure Diagnostics Engine (aiFinanceAgentService.ts)
    │
    ▼
Bounded Recovery Decision & Risk Scoring
    │
    ▼
Human Approval Gateway (if high-risk / sensitive / > threshold)
    │
    ▼
Recovery Execution (Instant Retry / Alternate Rail / User Notification)
    │
    ▼
Settlement & Verification (markPaymentRecovered)
    │
    ▼
Tamper-Proof Ledger & PaymentAudit Stream
```

---

## 2. Core Components

### 2.1 Webhook Ingestion & HMAC Verification
- **Path**: `POST /api/payments/webhook`
- **HMAC Verification**: Uses `crypto.createHmac('sha256', secret)` to verify `x-razorpay-signature` against raw payload.
- **Idempotency**: Webhook event ID (`event.id` / `payload.payment.entity.id`) indexed and checked before any state mutation to avoid duplicate recovery processing.
- **Immediate ACK**: Decoupled asynchronous event processing guarantees `< 200ms` response to Razorpay webhook servers.

### 2.2 AI Failure Diagnostics Engine (`aiFinanceAgentService.ts`)
- **Deterministic Multi-Signal Analyzer**:
  - Classifies failure reason: 3DS drops, gateway timeouts, card network throttles, insufficient balance, velocity surges.
  - Computes exact **Revenue at Risk** (true failed amount, zero for successful transactions).
  - Assesses **Risk Score (0–100)** and confidence level (> 70%).
  - Assigns **Bounded Recovery Action**:
    - `retry_recommendation`: Automated retry token for network/3DS timeouts.
    - `alternate_payment_method`: Suggests UPI/Netbanking when card networks drop.
    - `manual_review`: Routes high-risk/anomaly transactions to human approval.
    - `none`: Halts immediately if unrecoverable or already settled.

### 2.3 Human-in-the-Loop Approval Gateway
- **Zero Auto-Approval Policy**: Sensitive recovery interventions (amounts $> ₹5,000$, velocity anomalies, signature mismatches) enter state `APPROVAL_REQUIRED`.
- **Admin Verification**: Requires authenticated admin invocation (`POST /api/payments/admin/approve-recovery/:id`) recording `approvedBy`, timestamp, and rationale.

### 2.4 Autonomous Stopping Rules (`financeActionEngine.ts`)
To prevent payment spam, duplicate charges, and user fatigue:
1. **Max Retry Bound**: Recovery stops when `retryCount >= MAX_RECOVERY_ATTEMPTS` (default: 3).
2. **Settlement Halting**: If the user or another rail completes payment, recovery is immediately marked `RECOVERED` and future retries halted.
3. **Time-Based Expiration**: Recovery recommendations expire after configured window (e.g. 72 hours).
4. **Permanent Failures**: Stolen cards, fraud blocks, or hard bank declines are marked `STOPPED` with stopping reason logged.

### 2.5 Tamper-Proof Audit Stream (`models/PaymentAudit.ts`)
Every state transition produces an immutable audit record:
- `timestamp`: ISO-8601 creation time
- `paymentId`: Related transaction reference
- `action`: Ingestion, AI diagnosis, approval, recovery execution, stopping rule trigger
- `performedBy`: `system_ai`, `razorpay_webhook`, or `admin:<id>`
- `decision`: Outcome payload, risk score, diagnostic notes
- `metadata`: Raw gateway payload snapshot & cryptographic signatures

---

## 3. Data Model Schema

### Payment Entity Extensions
```typescript
interface IPayment {
  // Core Razorpay fields
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  amount: number;
  currency: string;
  paymentStatus: 'SUCCESS' | 'FAILED' | 'PENDING';
  
  // Track 03 AI Revenue Recovery
  eligibleForRecovery: boolean;
  revenueAtRisk: number;
  recoveryStatus: 'pending' | 'in_progress' | 'recovered' | 'APPROVAL_REQUIRED' | 'STOPPED';
  aiFailureDiagnosis?: {
    rootCause: string;
    suggestedAction: string;
    confidenceScore: number;
    riskScore: number;
    riskLevel: 'low' | 'medium' | 'high';
    stoppingCondition: string;
    requiresApproval: boolean;
  };
  recoveryAttempts: number;
  stoppingReason?: string;
  recoveredAmount?: number;
  recoveredByPaymentId?: mongoose.Types.ObjectId;
}
```
