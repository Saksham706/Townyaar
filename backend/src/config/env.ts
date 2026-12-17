import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

const DEV_JWT_SECRET = 'townyaar_dev_jwt_secret';
const DEV_JWT_REFRESH_SECRET = 'townyaar_dev_refresh_secret';

const jwtSecret = process.env.JWT_SECRET || DEV_JWT_SECRET;
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || DEV_JWT_REFRESH_SECRET;
const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/townyaar';

if (isProduction) {
  if (!process.env.JWT_SECRET || jwtSecret === DEV_JWT_SECRET || jwtSecret.length < 32) {
    throw new Error('[SECURITY] JWT_SECRET must be set to a strong secret (>= 32 chars) in production.');
  }
  if (
    !process.env.JWT_REFRESH_SECRET ||
    jwtRefreshSecret === DEV_JWT_REFRESH_SECRET ||
    jwtRefreshSecret.length < 32
  ) {
    throw new Error(
      '[SECURITY] JWT_REFRESH_SECRET must be set to a strong secret (>= 32 chars) in production.'
    );
  }
  if (jwtSecret === jwtRefreshSecret) {
    throw new Error('[SECURITY] JWT_SECRET and JWT_REFRESH_SECRET must be distinct in production.');
  }
  if (!process.env.MONGODB_URI) {
    throw new Error('[SECURITY] MONGODB_URI must be explicitly configured in production.');
  }
}

const rawOrigins = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const allowedOrigins = rawOrigins
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv,
  isProduction,
  mongoUri,
  jwtSecret,
  jwtRefreshSecret,
  clientOrigin: allowedOrigins[0] || 'http://localhost:5173',
  allowedOrigins,
  trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : isProduction ? 1 : 0,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  textbeeApiKey: process.env.TEXTBEE_API_KEY || '',
  textbeeDeviceId: process.env.TEXTBEE_DEVICE_ID || '',
  // Never echo OTPs in production
  otpDevEcho: !isProduction && process.env.OTP_DEV_ECHO !== 'false',
};
