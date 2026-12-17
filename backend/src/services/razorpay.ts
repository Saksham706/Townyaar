import crypto from 'crypto';
import { env } from '../config/env';

export function isRazorpayLive(): boolean {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: string;
  isLive: boolean;
}

/**
 * Creates a Razorpay Order via Razorpay REST API when RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET
 * are set in backend/.env. Falls back to a sandbox order ID if keys are not yet configured.
 */
export async function createRazorpayOrder(
  amountPaise: number,
  receipt: string,
  notes: Record<string, string> = {}
): Promise<RazorpayOrderResult> {
  const safeAmount = Math.max(100, Math.round(amountPaise));

  if (!isRazorpayLive()) {
    return {
      id: `order_sandbox_${Date.now()}`,
      amount: safeAmount,
      currency: 'INR',
      isLive: false,
    };
  }

  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: safeAmount,
      currency: 'INR',
      receipt: receipt.slice(0, 40),
      notes,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay order creation failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id: string; amount: number; currency: string };
  return {
    id: data.id,
    amount: data.amount,
    currency: data.currency || 'INR',
    isLive: true,
  };
}

/**
 * Verifies Razorpay checkout signature using HMAC-SHA256.
 */
export function verifyRazorpaySignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string
): boolean {
  if (!env.razorpayKeySecret || !razorpaySignature) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(razorpaySignature, 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
