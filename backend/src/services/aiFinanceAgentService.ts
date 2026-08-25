import mongoose from 'mongoose';
import PaymentModel, { type IPayment, type AIRiskLevel, type AICategory, type AIRecommendation, type RecoveryStatus } from '../models/Payment';
import { executeFinanceActions } from './financeActionEngine';

const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_MODEL = 'gpt-4o-mini';

export interface AITransactionAnalysisResult {
  riskLevel: AIRiskLevel;
  riskScore: number;
  category: AICategory;
  anomalyDetected: boolean;
  recommendation: AIRecommendation;
  action: string;
  reason: string;
  recoveryStatus: RecoveryStatus;
  detectedPatterns: string[];
}

const getOpenAIApiKey = (): string | null => {
  const key = process.env.OPENAI_API_KEY?.trim();
  return key && key !== 'dummy_openai_key' ? key : null;
};

/**
 * Deterministic AI Anomaly Detection & Risk Assessment Engine
 */
export const runRuleBasedAnalysis = async (payment: IPayment): Promise<AITransactionAnalysisResult> => {
  let riskScore = 12; // Base baseline score
  const detectedPatterns: string[] = [];
  const isFailed = payment.paymentStatus === 'FAILED' || payment.paymentStatus === 'Failed';
  const isSuccess = payment.paymentStatus === 'SUCCESS' || payment.paymentStatus === 'Completed';

  if (isFailed) {
    riskScore = 52;
  }

  const userId = payment.user || payment.userId || payment.lostUserId;

  // 1. Fetch user's historical transactions for baseline modeling
  const pastTransactions = await PaymentModel.find({
    $or: [{ user: userId }, { userId }, { lostUserId: userId }],
    _id: { $ne: payment._id },
  })
    .sort({ createdAt: -1 })
    .limit(30);

  // 2. Failure Velocity Check (Repeated payment failures in last 1 hour)
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentFailures = pastTransactions.filter(
    (p) => (p.paymentStatus === 'FAILED' || p.paymentStatus === 'Failed') && new Date(p.createdAt) >= oneHourAgo,
  );

  if (isFailed && recentFailures.length >= 2) {
    riskScore += 28;
    detectedPatterns.push(`High failure frequency: ${recentFailures.length + 1} failed checkout attempts in under 60 minutes`);
  }

  // 3. Amount Spike / Deviation Analysis
  const successfulPast = pastTransactions.filter(
    (p) => p.paymentStatus === 'SUCCESS' || p.paymentStatus === 'Completed',
  );

  if (successfulPast.length >= 2) {
    const sum = successfulPast.reduce((acc, p) => acc + (p.amount || 0), 0);
    const meanAmount = sum / successfulPast.length;
    if (payment.amount > meanAmount * 3.5 && payment.amount > 2000) {
      riskScore += 22;
      detectedPatterns.push(`Abnormal ticket size: ₹${payment.amount} is >3.5x user's historical average of ₹${Math.round(meanAmount)}`);
    }
  } else if (payment.amount >= 10000) {
    riskScore += 18;
    detectedPatterns.push(`High-value campus transaction: ₹${payment.amount}`);
  }

  // 4. Off-Hours Transaction Timing (1:00 AM - 5:00 AM IST)
  const txnDate = payment.paidAt || payment.createdAt || new Date();
  const istHours = (new Date(txnDate).getUTCHours() + 5.5) % 24;
  if (istHours >= 1 && istHours <= 5 && payment.amount > 1500) {
    riskScore += 12;
    detectedPatterns.push(`Off-hours high-value activity detected at ${Math.floor(istHours)}:${String(Math.floor((istHours % 1) * 60)).padStart(2, '0')} IST`);
  }

  // 5. Signature Tampering / Security Flaw Check
  if (payment.failureReason && payment.failureReason.toLowerCase().includes('signature')) {
    riskScore = Math.max(riskScore, 88);
    detectedPatterns.push('Security Alert: Cryptographic signature mismatch detected during verification');
  }

  // Clamp score between 0 and 99
  riskScore = Math.min(99, Math.max(5, riskScore));

  // Determine Categorization
  let riskLevel: AIRiskLevel = 'low';
  if (riskScore >= 75) riskLevel = 'high';
  else if (riskScore >= 40) riskLevel = 'medium';

  const anomalyDetected = detectedPatterns.length > 0 && riskScore >= 50;

  let category: AICategory = 'successful_payment';
  let recommendation: AIRecommendation = 'none';
  let recoveryStatus: RecoveryStatus = 'none';
  let action = 'notify_success';
  let reason = 'Transaction aligns with standard campus payment profiles.';

  if (isFailed) {
    if (riskScore >= 80) {
      category = 'high_risk_anomaly';
      recommendation = 'review_transaction';
      action = 'notify_admin';
      recoveryStatus = 'unrecovered';
      reason = `Payment failure accompanied by elevated risk indicators (${detectedPatterns.join('; ')}).`;
    } else {
      category = 'temporary_payment_failure';
      recommendation = 'retry_payment';
      action = 'notify_student';
      recoveryStatus = 'unrecovered';
      reason = detectedPatterns.length > 0
        ? `Payment encountered a gateway or network disruption. ${detectedPatterns.join('. ')}.`
        : 'Payment failed due to temporary gateway or bank authorization timeout. The transaction is safely recoverable.';
    }
  } else if (isSuccess) {
    if (riskScore >= 70) {
      category = 'unusual_transaction';
      recommendation = 'review_transaction';
      action = 'notify_admin';
      reason = `Successful settlement, but flagged for admin audit due to unusual pattern: ${detectedPatterns.join(', ')}.`;
    } else {
      category = 'successful_payment';
      recommendation = 'none';
      action = 'notify_success';
      reason = 'Payment verified successfully via Razorpay gateway. Standard security criteria satisfied.';
    }
  }

  return {
    riskLevel,
    riskScore,
    category,
    anomalyDetected,
    recommendation,
    action,
    reason,
    recoveryStatus,
    detectedPatterns,
  };
};

/**
 * Optional LLM synthesis for natural language intelligence explanation
 */
const synthesizeLLMExplanation = async (
  payment: IPayment,
  ruleResult: AITransactionAnalysisResult,
): Promise<string> => {
  const apiKey = getOpenAIApiKey();
  if (!apiKey) return ruleResult.reason;

  const prompt = `You are the CampusConnect Autonomous Finance AI Agent. Analyze the following campus transaction and write a concise 1-2 sentence operational explanation for the finance dashboard.

Transaction ID: ${payment.transactionId || payment._id}
Amount: ₹${payment.amount}
Status: ${payment.paymentStatus}
Service Type: ${payment.serviceType || 'LOST_FOUND_REWARD'}
Calculated Risk Level: ${ruleResult.riskLevel} (Score: ${ruleResult.riskScore}/100)
Detected Patterns: ${ruleResult.detectedPatterns.join(', ') || 'Normal baseline'}
Action: ${ruleResult.action}
Recommendation: ${ruleResult.recommendation}

Return ONLY the 1-2 sentence explanation. Do not use markdown prefixes or bullet points.`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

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
        max_tokens: 120,
        temperature: 0.2,
      }),
    });

    clearTimeout(timeoutId);

    if (!response.ok) return ruleResult.reason;
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    return content || ruleResult.reason;
  } catch {
    return ruleResult.reason;
  }
};

/**
 * Primary Autonomous AI Finance Agent Entrypoint
 */
export const analyzeTransaction = async (
  paymentId: string | mongoose.Types.ObjectId,
): Promise<AITransactionAnalysisResult | null> => {
  try {
    const payment = await PaymentModel.findById(paymentId)
      .populate('user', 'name email phone')
      .populate('finderId', 'name email phone');

    if (!payment) {
      console.warn(`[AIFinanceAgent] Payment with ID ${paymentId} not found for AI analysis.`);
      return null;
    }

    // 1. Run deterministic rule-based analysis
    const analysis = await runRuleBasedAnalysis(payment);

    // 2. Synthesize natural language reason if LLM available
    const enrichedReason = await synthesizeLLMExplanation(payment, analysis);
    analysis.reason = enrichedReason;

    // 3. Persist AI analysis back to MongoDB Payment document
    payment.aiAnalyzed = true;
    payment.aiRiskScore = analysis.riskScore;
    payment.aiRiskLevel = analysis.riskLevel;
    payment.aiCategory = analysis.category;
    payment.aiRecommendation = analysis.recommendation;
    payment.aiReason = analysis.reason;
    payment.anomalyDetected = analysis.anomalyDetected;
    if (payment.recoveryStatus !== 'recovered') {
      payment.recoveryStatus = analysis.recoveryStatus;
    }

    await payment.save();

    console.log(
      `[AIFinanceAgent] Analyzed txn "${payment.transactionId || payment._id}": ` +
        `Risk=${analysis.riskLevel} (${analysis.riskScore}), Category=${analysis.category}, Action=${analysis.action}`,
    );

    // 4. Trigger the safe Action Engine
    await executeFinanceActions(payment, analysis);

    return analysis;
  } catch (error) {
    console.error('[AIFinanceAgent] Error analyzing transaction:', error);
    return null;
  }
};
