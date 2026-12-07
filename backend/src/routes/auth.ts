import { Router } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { User, UserRole } from '../models/User';
import { OtpSession } from '../models/OtpSession';
import { env } from '../config/env';
import { generate4DigitOtp } from '../utils/geo';
import { AuthRequest, generateTokens, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const sendOtpSchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
});

const verifyOtpSchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/),
  otp: z.string().length(4),
  name: z.string().min(2).max(60).optional(),
  cityId: z.string().optional(),
});

router.post('/send-otp', async (req, res, next) => {
  try {
    const { phone } = sendOtpSchema.parse(req.body);
    const otp = generate4DigitOtp();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await OtpSession.deleteMany({ phone });
    await OtpSession.create({ phone, otp, expiresAt });

    // In production, integrate MSG91 / Fast2SMS / Firebase here.
    console.log(`[OTP] Phone ${phone} => ${otp}`);

    res.json({
      message: 'OTP sent successfully',
      expiresInSeconds: 300,
      ...(env.otpDevEcho ? { devOtp: otp } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-otp', async (req, res, next) => {
  try {
    const { phone, otp, name, cityId } = verifyOtpSchema.parse(req.body);
    const session = await OtpSession.findOne({ phone }).sort({ expiresAt: -1 });

    // Allow master dev OTP '1234' in development if session exists or echo enabled
    const isValid =
      (session && session.otp === otp && session.expiresAt > new Date()) ||
      (env.otpDevEcho && otp === '1234');

    if (!isValid) {
      throw new AppError('Invalid or expired OTP', 401);
    }

    await OtpSession.deleteMany({ phone });

    let user = await User.findOne({ phone });
    if (!user) {
      user = await User.create({
        phone,
        name: name || `User ${phone.slice(-4)}`,
        role: 'customer',
        cityId: cityId || undefined,
      });
    } else if (name && user.name.startsWith('User ')) {
      user.name = name;
      await user.save();
    }

    const tokens = generateTokens({
      id: String(user._id),
      phone: user.phone,
      name: user.name,
      role: user.role,
      cityId: user.cityId ? String(user.cityId) : undefined,
    });

    res.json({ user, ...tokens });
  } catch (err) {
    next(err);
  }
});

// Dev/Demo Quick Role Switcher for testing all 5 panels seamlessly
router.post('/demo-login', async (req, res, next) => {
  try {
    if (env.nodeEnv === 'production') {
      throw new AppError('Demo login is disabled in production', 403);
    }
    const { role, phone } = z
      .object({
        role: z
          .enum(['customer', 'store_owner', 'delivery_partner', 'city_manager', 'super_admin'])
          .optional(),
        phone: z.string().optional(),
      })
      .parse(req.body);

    const query: Record<string, unknown> = { isActive: true };
    if (phone) query.phone = phone;
    else if (role) query.role = role;

    const user = await User.findOne(query);
    if (!user) {
      throw new AppError(`No demo user found for role ${role || phone}`, 404);
    }

    const tokens = generateTokens({
      id: String(user._id),
      phone: user.phone,
      name: user.name,
      role: user.role as UserRole,
      cityId: user.cityId ? String(user.cityId) : undefined,
    });

    res.json({ user, ...tokens });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = z.object({ refreshToken: z.string() }).parse(req.body);
    const decoded = jwt.verify(refreshToken, env.jwtRefreshSecret) as { id: string };
    const user = await User.findById(decoded.id);
    if (!user || !user.isActive) {
      throw new AppError('Invalid refresh token', 401);
    }
    const tokens = generateTokens({
      id: String(user._id),
      phone: user.phone,
      name: user.name,
      role: user.role,
      cityId: user.cityId ? String(user.cityId) : undefined,
    });
    res.json({ user, ...tokens });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const user = await User.findById(req.user!.id).populate('cityId', 'name slug');
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.patch('/me', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(2).max(60).optional(),
        email: z.string().email().optional().or(z.literal('')),
        cityId: z.string().optional(),
      })
      .parse(req.body);

    const user = await User.findByIdAndUpdate(req.user!.id, data, { new: true });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
