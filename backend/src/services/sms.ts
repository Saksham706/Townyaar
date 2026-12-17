import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';

const TEXTBEE_SEND_URL = 'https://api.textbee.dev/api/v1/gateway/send-sms';

export function isTextBeeConfigured(): boolean {
  return Boolean(env.textbeeApiKey && env.textbeeDeviceId);
}

function toIndianE164(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
  return phone.startsWith('+') ? phone : `+${digits}`;
}

export async function sendOtpSms(phone: string, otp: string): Promise<boolean> {
  if (!isTextBeeConfigured()) {
    return false;
  }

  const recipient = toIndianE164(phone);
  const message = `Your TownYaar login OTP is ${otp}. Valid for 5 minutes. Do not share this code with anyone.`;

  let res: Response;
  try {
    res = await fetch(TEXTBEE_SEND_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': env.textbeeApiKey,
      },
      body: JSON.stringify({
        deviceId: env.textbeeDeviceId,
        recipients: [recipient],
        message,
      }),
      signal: AbortSignal.timeout(12000),
    });
  } catch (err) {
    console.error('[SMS] TextBee network error:', err instanceof Error ? err.message : err);
    throw new AppError(
      'Unable to reach SMS gateway. Please try again in a moment.',
      502
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error(`[SMS] TextBee failed (${res.status}):`, errText.slice(0, 300));
    throw new AppError(
      'Failed to send OTP SMS. Ensure your TextBee phone device is online and try again.',
      502
    );
  }

  return true;
}
