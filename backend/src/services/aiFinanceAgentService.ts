import mongoose from 'mongoose';
import PaymentModel, {
  type IPayment,
  type AIRiskLevel,
  type AICategory,
  type AIRecommendation,
  type RecoveryStatus,
  type RecoveryPriority,
} from '../models/Payment';
import PaymentAuditModel from '../models/PaymentAudit';
import { executeFinanceActions } from './financeActionEngine';

const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_MODEL = 'gpt-4o-mini';

export interface AIDiagnosisResult {
  eligibleForRecovery: boolean;
  revenueAtRisk: number;
  riskLevel: AIRiskLevel;
  riskScore: number;
  failureCategory: string;
  category: AICategory;
  diagnosis: string;
  reason: string;
  recommendedAction: string;
  action: string;
  aiRecommendation: AIRecommendation;
  recommendation: AIRecommendation;
  priority: RecoveryPriority;
  confidence: number;
  stopCondition: string;
  explanation: string;
  requiresHumanApproval: boolean;
  recoveryStatus: RecoveryStatus;
  anomalyDetected: boolean;
  detectedPatterns: string[];
}

const getOpenAIApiKey = (): string | null => {
  const key = process.env.OPENAI_API_KEY?.trim();
  return key && key !== 'dummy_openai_key' ? key : null;
};

/**
 * Deterministic AI Diagnosis & Revenue-at-Risk Engine
 * Based on Razorpay transaction telemetry, velocity, and failure evidence.
 */
export const runRuleBasedDiagnosis = async (payment: IPayment): Promise<AIDiagnosisResult> => {
  const isFailed = payment.paymentStatus === 'FAILED' || payment.paymentStatus === 'Failed' || payment.status === 'Failed';
  const isSuccess = payment.paymentStatus === 'SUCCESS' || payment.paymentStatus === 'Completed' || payment.status === 'Completed';

  let riskScore = isFailed ? 45 : 15;
  const detectedPatterns: string[] = [];
  const failureReason = (payment.failureReason || '').toLowerCase();
  const failureCode = (payment.failureCode || '').toLowerCase();

  const rawUser = (payment.user as any)?._id || payment.user || (payment as any).userId || (payment as any).lostUserId;
  const userEmail = payment.userEmail || (payment.user as any)?.email;

  // 1. Fetch user's historical transactions for baseline analysis
  const queryConditions: any[] = [];
  if (rawUser) {
    queryConditions.push({ user: rawUser }, { userId: rawUser }, { lostUserId: rawUser });
  }
  if (userEmail) {
    queryConditions.push({ userEmail: userEmail.toLowerCase() });
  }

  const pastTransactions = queryConditions.length > 0
    ? await PaymentModel.find({
        $or: queryConditions,
        _id: { $ne: payment._id },
      })
        .sort({ createdAt: -1 })
        .limit(20)
    : [];

  // 2. Velocity Check (failures in last 60 minutes)
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentFailures = pastTransactions.filter(
    (p) => (p.paymentStatus === 'FAILED' || p.paymentStatus === 'Failed') && new Date(p.createdAt) >= oneHourAgo,
  );

  if (isFailed && recentFailures.length >= 2) {
    riskScore += 30;
    detectedPatterns.push(`High failure frequency: ${recentFailures.length + 1} failed checkout attempts in 60 mins`);
  }

  // 3. Amount Spike / Value Check
  if (payment.amount >= 10000) {
    riskScore += 18;
    detectedPatterns.push(`High ticket campus transaction: ₹${payment.amount}`);
  }

  // 4. Cryptographic / Security Check
  if (failureReason.includes('signature') || failureReason.includes('tamper')) {
    riskScore = Math.max(riskScore, 90);
    detectedPatterns.push('Security Alert: Cryptographic signature mismatch detected');
  }

  // 5. Categorize Failure Reason & Diagnostics
  let failureCategory = 'none';
  let category: AICategory = 'successful_payment';
  let diagnosis = 'Transaction aligns with standard campus payment parameters.';
  let recommendedAction = 'none';
  let aiRecommendation: AIRecommendation = 'none';
  let priority: RecoveryPriority = 'low';
  let eligibleForRecovery = false;
  let revenueAtRisk = 0;
  let stopCondition = 'No recovery required for settled transaction';
  let requiresHumanApproval = false;
  let explanation = 'Transaction is verified and settled cleanly through Razorpay.';

  if (isFailed) {
    revenueAtRisk = payment.amount;

    if (failureReason.includes('signature') || failureReason.includes('tamper') || riskScore >= 85) {
      failureCategory = 'security_flag';
      category = 'high_risk_anomaly';
      diagnosis = 'Payment rejected due to signature mismatch or abnormal telemetry.';
      recommendedAction = 'manual_review';
      aiRecommendation = 'review_transaction';
      priority = 'critical';
      eligibleForRecovery = false;
      requiresHumanApproval = true;
      stopCondition = 'Requires manual admin verification before retry is permitted';
      explanation = 'Transaction was flagged by the anomaly detection layer for security review.';
    } else if (failureReason.includes('insufficient') || failureCode.includes('insufficient')) {
      failureCategory = 'insufficient_funds';
      category = 'temporary_payment_failure';
      diagnosis = 'Payer bank account reported insufficient funds during authorization.';
      recommendedAction = 'alternate_payment_method';
      aiRecommendation = 'retry_payment';
      priority = 'high';
      eligibleForRecovery = true;
      stopCondition = 'Stop after 3 unsuccessful retry attempts or 24h expiration';
      explanation = `₹${payment.amount} at risk due to bank balance constraints. Recommend switching to alternate payment method (UPI / Debit).`;
    } else if (failureReason.includes('timeout') || failureReason.includes('network') || failureReason.includes('gateway') || failureCode.includes('gateway')) {
      failureCategory = 'gateway_timeout';
      category = 'temporary_payment_failure';
      diagnosis = 'Temporary bank gateway timeout or network drop during 3D-Secure authentication.';
      recommendedAction = 'retry_recommendation';
      aiRecommendation = 'retry_payment';
      priority = 'medium';
      eligibleForRecovery = true;
      stopCondition = 'Stop after 3 attempts or immediate successful payment';
      explanation = `₹${payment.amount} is fully recoverable. Gateway timeout occurred during checkout. Instant retry recommended.`;
    } else if (recentFailures.length >= 2) {
      failureCategory = 'repeated_payment_failures';
      category = 'temporary_payment_failure';
      diagnosis = 'Repeated unsuccessful payment attempts detected across multiple sessions.';
      recommendedAction = 'alternate_payment_method';
      aiRecommendation = 'retry_payment';
      priority = 'high';
      eligibleForRecovery = true;
      stopCondition = 'Stop if 3rd consecutive retry fails; escalate to support';
      explanation = 'Multiple payment drops indicate potential card or bank authorization degradation. Recommend alternate payment rail.';
    } else if (payment.amount >= 5000) {
      failureCategory = 'high_value_failure';
      category = 'temporary_payment_failure';
      diagnosis = 'High-value transaction checkout dropped prior to bank capture.';
      recommendedAction = 'customer_notification';
      aiRecommendation = 'retry_payment';
      priority = 'high';
      eligibleForRecovery = true;
      stopCondition = 'Stop after 48 hours or upon successful user settlement';
      explanation = `High-value campus payment of ₹${payment.amount} interrupted. Personalized recovery reminder recommended.`;
    } else {
      failureCategory = 'temporary_payment_failure';
      category = 'temporary_payment_failure';
      diagnosis = failureReason ? `Payment failed: ${payment.failureReason}` : 'Temporary payment authorization drop.';
      recommendedAction = 'retry_recommendation';
      aiRecommendation = 'retry_payment';
      priority = 'medium';
      eligibleForRecovery = true;
      stopCondition = 'Stop after 3 attempts or successful capture';
      explanation = `₹${payment.amount} is eligible for automated bounded recovery.`;
    }

    if (!payment.failureReason && !payment.failureCode && pastTransactions.length === 0) {
      diagnosis = 'Insufficient telemetry for specific root cause; standard gateway drop inferred.';
      explanation = 'Insufficient evidence for precise diagnosis. Applying standard recoverable retry workflow.';
    }
  }

  // Determine Risk Level
  let riskLevel: AIRiskLevel = 'low';
  if (riskScore >= 75) riskLevel = 'high';
  else if (riskScore >= 40) riskLevel = 'medium';

  // Determine Recovery State Machine
  let recoveryStatus: RecoveryStatus = 'none';
  if (payment.paymentStatus === 'SUCCESS' || payment.status === 'Completed') {
    recoveryStatus = payment.recoveredByPaymentId ? 'RECOVERED' : 'none';
  } else if (isFailed) {
    if (payment.recoveryStatus === 'recovered' || payment.recoveryStatus === 'RECOVERED') {
      recoveryStatus = 'RECOVERED';
    } else if (payment.recoveryAttempts && payment.recoveryAttempts >= (payment.recoveryMaxAttempts || 3)) {
      recoveryStatus = 'STOPPED';
    } else if (requiresHumanApproval) {
      recoveryStatus = 'APPROVAL_REQUIRED';
    } else if (eligibleForRecovery) {
      recoveryStatus = payment.recoveryStatus === 'in_recovery' || payment.recoveryStatus === 'RECOVERY_ACTIVE'
        ? 'RECOVERY_ACTIVE'
        : 'REVENUE_AT_RISK';
    } else {
      recoveryStatus = 'NOT_ELIGIBLE';
    }
  }

  // Calculate AI Confidence
  const confidence = failureReason || failureCode ? 0.92 : pastTransactions.length > 0 ? 0.85 : 0.72;
  const anomalyDetected = detectedPatterns.length > 0 || riskScore >= 60;

  return {
    eligibleForRecovery,
    revenueAtRisk,
    riskLevel,
    riskScore: Math.min(99, Math.max(5, riskScore)),
    failureCategory,
    category,
    diagnosis,
    reason: diagnosis,
    recommendedAction,
    action: recommendedAction === 'manual_review' ? 'notify_admin' : 'notify_student',
    aiRecommendation,
    recommendation: aiRecommendation,
    priority,
    confidence,
    stopCondition,
    explanation,
    requiresHumanApproval,
    recoveryStatus,
    anomalyDetected,
    detectedPatterns,
  };
};

/**
 * Optional LLM synthesis for natural language business intelligence explanation
 */
const synthesizeLLMExplanation = async (
  payment: IPayment,
  diag: AIDiagnosisResult,
): Promise<string> => {
  const apiKey = getOpenAIApiKey();
  if (!apiKey) return diag.explanation;

  const prompt = `You are the CampusConnect AI Revenue Recovery Engine. Provide a concise 1-2 sentence business explanation for why this payment failed and why the recommended recovery action was selected.
Do not hallucinate facts.

Transaction ID: ${payment.transactionId || payment._id}
Amount: ₹${payment.amount}
Status: ${payment.paymentStatus}
Failure Category: ${diag.failureCategory}
Diagnosis: ${diag.diagnosis}
Recommended Action: ${diag.recommendedAction}
Confidence: ${(diag.confidence * 100).toFixed(0)}%

Return ONLY 1-2 sentences of professional fintech explanation.`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const response = await fetch(OPENAI_API_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 100,
        temperature: 0.1,
      }),
    });

    clearTimeout(timeoutId);

    if (!response.ok) return diag.explanation;
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    return content || diag.explanation;
  } catch {
    return diag.explanation;
  }
};

/**
 * Primary Autonomous AI Finance & Revenue Recovery Analysis Entrypoint
 */
export const analyzeTransaction = async (
  paymentId: string | mongoose.Types.ObjectId,
): Promise<AIDiagnosisResult | null> => {
  try {
    const payment = await PaymentModel.findById(paymentId)
      .populate('user', 'name email phone')
      .populate('finderId', 'name email phone');

    if (!payment) {
      console.warn(`[AIFinanceAgent] Payment with ID ${paymentId} not found for AI analysis.`);
      return null;
    }

    // 1. Run deterministic diagnostic engine
    const diagnosis = await runRuleBasedDiagnosis(payment);

    // 2. Synthesize natural language reason if LLM is enabled
    const enrichedExplanation = await synthesizeLLMExplanation(payment, diagnosis);
    diagnosis.explanation = enrichedExplanation;

    // 3. Persist AI fields to Payment document
    payment.aiAnalyzed = true;
    payment.aiRiskScore = diagnosis.riskScore;
    payment.aiRiskLevel = diagnosis.riskLevel;
    payment.aiCategory = (diagnosis.failureCategory as AICategory) || 'temporary_payment_failure';
    payment.aiRecommendation = diagnosis.aiRecommendation;
    payment.aiReason = diagnosis.diagnosis;
    payment.aiSummary = diagnosis.explanation;
    payment.aiExplanation = diagnosis.explanation;
    payment.aiConfidence = diagnosis.confidence;
    payment.aiStopCondition = diagnosis.stopCondition;
    payment.aiAnalyzedAt = new Date();
    payment.anomalyDetected = diagnosis.riskScore >= 60;

    payment.revenueAtRisk = diagnosis.revenueAtRisk;
    payment.recoveryEligible = diagnosis.eligibleForRecovery;
    payment.recoveryReason = diagnosis.diagnosis;
    payment.recoveryAction = diagnosis.recommendedAction;
    payment.recoveryPriority = diagnosis.priority;
    payment.requiresHumanApproval = diagnosis.requiresHumanApproval;

    if (payment.recoveryStatus !== 'recovered' && payment.recoveryStatus !== 'RECOVERED') {
      payment.recoveryStatus = diagnosis.recoveryStatus;
    }

    await payment.save();

    // 4. Log AI Diagnosis to Immutable Audit Trail
    await PaymentAuditModel.create({
      paymentId: payment._id,
      transactionId: payment.transactionId || `TXN_${payment._id}`,
      razorpayPaymentId: payment.razorpayPaymentId,
      razorpayOrderId: payment.razorpayOrderId,
      webhookEventId: payment.webhookEventId,
      eventType: 'AI_DIAGNOSIS_GENERATED',
      actor: 'AI_AGENT',
      actorName: 'CampusConnect AI Revenue Engine',
      summary: `AI Diagnosis: ${diagnosis.diagnosis} | Action: ${diagnosis.recommendedAction} (Confidence: ${(diagnosis.confidence * 100).toFixed(0)}%)`,
      details: {
        riskScore: diagnosis.riskScore,
        riskLevel: diagnosis.riskLevel,
        failureCategory: diagnosis.failureCategory,
        recommendedAction: diagnosis.recommendedAction,
        stopCondition: diagnosis.stopCondition,
        revenueAtRisk: diagnosis.revenueAtRisk,
      },
    });

    console.log(
      `[AIFinanceAgent] Diagnosed txn "${payment.transactionId || payment._id}": ` +
        `Risk=${diagnosis.riskLevel} (${diagnosis.riskScore}), Action=${diagnosis.recommendedAction}, AtRisk=₹${diagnosis.revenueAtRisk}`,
    );

    // 5. Execute bounded autonomous actions
    await executeFinanceActions(payment, diagnosis);

    return diagnosis;
  } catch (error) {
    console.error('[AIFinanceAgent] Error analyzing transaction:', error);
    return null;
  }
};

export const runRuleBasedAnalysis = runRuleBasedDiagnosis;
export type AITransactionAnalysisResult = AIDiagnosisResult;
