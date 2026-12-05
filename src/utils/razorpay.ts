import crypto from 'node:crypto';

const EPHEMERAL_DEV_KEY_SECRET = crypto.randomBytes(24).toString('hex');
const EPHEMERAL_DEV_WEBHOOK_SECRET = crypto.randomBytes(24).toString('hex');

export interface RazorpayConfig {
  mode: 'live' | 'development_sandbox';
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

export function getRazorpayConfig(): RazorpayConfig {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();

  if (keyId && keySecret) {
    return {
      mode: 'live',
      keyId,
      keySecret,
      webhookSecret: webhookSecret || keySecret,
    };
  }

  return {
    mode: 'development_sandbox',
    keyId: 'rzp_test_sandbox_dev',
    keySecret: process.env.RAZORPAY_SANDBOX_SECRET?.trim() || EPHEMERAL_DEV_KEY_SECRET,
    webhookSecret: webhookSecret || EPHEMERAL_DEV_WEBHOOK_SECRET,
  };
}

export function computeRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  secret: string
): string {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = computeRazorpayPaymentSignature(orderId, paymentId, secret);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function computeRazorpayWebhookSignature(rawPayload: string | Buffer, webhookSecret: string): string {
  return crypto.createHmac('sha256', webhookSecret).update(rawPayload).digest('hex');
}

export function verifyRazorpayWebhookSignature(
  rawPayload: string | Buffer,
  signature: string | undefined,
  webhookSecret: string
): boolean {
  if (!signature || !webhookSecret) return false;
  const expected = computeRazorpayWebhookSignature(rawPayload, webhookSecret);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
