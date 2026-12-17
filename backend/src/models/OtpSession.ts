import { Schema, model, Document } from 'mongoose';

export interface IOtpSession extends Document {
  phone: string;
  otp: string;
  attempts: number;
  expiresAt: Date;
}

const OtpSessionSchema = new Schema<IOtpSession>({
  phone: { type: String, required: true, index: true },
  otp: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

export const OtpSession = model<IOtpSession>('OtpSession', OtpSessionSchema);
