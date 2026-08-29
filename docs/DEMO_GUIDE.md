# Razorpay AI Builder Internship Buildathon — Demo Guide

## Track 03: AI Revenue Recovery & Campus Finance Operations

This guide provides evaluators with clear, step-by-step instructions to test and verify the autonomous AI Revenue Recovery system in **CampusConnect**.

---

## 1. Quick Verification (Automated Test Suites)

Run the automated test suites from the project root:

```bash
# 1. Run the comprehensive Track 03 AI Revenue Recovery QA suite (32 tests)
npm run qa:recovery --prefix backend

# 2. Run the AI Finance Intelligence & Diagnostics suite
npm run qa:finance --prefix backend

# 3. Verify TypeScript build integrity
npm run build --prefix backend
npm run build --prefix frontend
```

### Expected QA Output
- **32/32 tests passed** covering:
  1. Successful payment exclusion from recovery
  2. Revenue at risk calculation on payment failure
  3. Deterministic AI root-cause diagnosis & confidence scoring
  4. Bounded recovery recommendation selection
  5. Human-in-the-loop approval gating (zero auto-approval on high risk)
  6. Recovery completion, revenue measurement & linking
  7. Stopping rules enforcement (max retry limits)
  8. Stopping reason recording
  9. Razorpay HMAC SHA-256 webhook signature validation & tamper rejection
  10. Webhook idempotency & deduplication
  11. Offline deterministic fallback resiliency
  12. Batch evaluation & recovery rate computation

---

## 2. Interactive UI Walkthrough

### 2.1 Navigation
1. Open the web interface at [http://localhost:5173/finance-ai](http://localhost:5173/finance-ai) (or live production URL).
2. Log in with your admin or user credentials.

### 2.2 Telemetry & KPIs
- **Revenue at Risk**: Displays true sum of active failed payments eligible for recovery.
- **Revenue Recovered**: Measured actual revenue recovered through successful retry workflows.
- **Stopping Rules**: Count and volume of workflows safely halted to prevent user spam.
- **Webhook Health**: Real-time counter of verified HMAC SHA-256 webhook events.

### 2.3 How It Works Visual Flow
- Observe the 8-stage interactive pipeline:
  `Payment → Webhook → Verify → Diagnose → Decide → Approve → Recover → Audit`

### 2.4 Batch Evaluation
- Click **`Batch Evaluation`** to run an on-demand analysis across all failure records.
- View computed recovery rates, recoverable amounts, and policy distributions without creating artificial mock records.

### 2.5 Inspecting Case Explainability
- In the **Recovery Action Center** tab, click **`Inspect`** on any transaction card:
  - Failure root-cause diagnosis
  - Exact revenue at risk
  - AI recommendation & risk score
  - Human approval requirement indicator
  - Assigned stopping rule condition

### 2.6 Human Approval Flow
- For cases marked `APPROVAL_REQUIRED`:
  - Review the AI risk analysis and reason.
  - Click **`Approve Action`** (or Reject) to manually release the bounded recovery workflow.

### 2.7 Audit & Ledger Stream
- Switch to the **Cryptographic Audit Stream** tab to inspect raw immutable logs with timestamps, performed-by identities, event IDs, and verification statuses.
