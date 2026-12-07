import { Router } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';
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
  role: z
    .enum(['customer', 'store_owner', 'delivery_partner', 'super_admin'])
    .optional(),
  vehicleType: z.enum(['bike', 'scooter', 'cycle', 'ev']).optional(),
  vehicleNumber: z.string().max(24).optional(),
});

router.post('/send-otp', async (req, res, next) => {
  try {
    const { phone } = sendOtpSchema.parse(req.body);
    const otp = generate4DigitOtp();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await OtpSession.deleteMany({ phone });
    await OtpSession.create({ phone, otp, expiresAt });

    const [existingUser, superAdminCount] = await Promise.all([
      User.findOne({ phone }).select('name role isActive').lean(),
      User.countDocuments({ role: 'super_admin' }),
    ]);

    if (existingUser && !existingUser.isActive) {
      throw new AppError('This account has been deactivated by an administrator', 403);
    }

    // In production, send via MSG91 / Fast2SMS / Firebase Phone Auth
    console.log(`[OTP] Phone ${phone} => ${otp}`);

    res.json({
      message: 'OTP sent successfully',
      expiresInSeconds: 300,
      isExistingUser: Boolean(existingUser),
      existingRole: existingUser?.role || null,
      canBootstrapSuperAdmin: superAdminCount === 0,
      ...(env.otpDevEcho ? { devOtp: otp } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-otp', async (req, res, next) => {
  try {
    const { phone, otp, name, cityId, role, vehicleType, vehicleNumber } =
      verifyOtpSchema.parse(req.body);

    const session = await OtpSession.findOne({ phone }).sort({ expiresAt: -1 });
    if (!session || session.otp !== otp || session.expiresAt <= new Date()) {
      throw new AppError('Invalid or expired OTP', 401);
    }

    await OtpSession.deleteMany({ phone });

    let user = await User.findOne({ phone });
    if (user) {
      if (!user.isActive) {
        throw new AppError('This account has been deactivated', 403);
      }
    } else {
      if (!name || name.trim().length < 2) {
        throw new AppError('Full name is required to create a new account', 400);
      }

      let assignedRole: 'customer' | 'store_owner' | 'delivery_partner' | 'super_admin' =
        'customer';

      if (role === 'super_admin') {
        const superAdminCount = await User.countDocuments({ role: 'super_admin' });
        if (superAdminCount > 0) {
          throw new AppError(
            'Super Admin already exists. Additional admins must be promoted by an existing Super Admin.',
            403
          );
        }
        assignedRole = 'super_admin';
      } else if (role === 'store_owner' || role === 'delivery_partner' || role === 'customer') {
        assignedRole = role;
      }

      user = await User.create({
        phone,
        name: name.trim(),
        role: assignedRole,
        cityId: cityId || undefined,
        riderProfile:
          assignedRole === 'delivery_partner'
            ? {
                isOnline: false,
                vehicleType: vehicleType || 'bike',
                vehicleNumber: vehicleNumber || '',
                cashInHandPaise: 0,
                earningsBalancePaise: 0,
                totalDeliveries: 0,
              }
            : undefined,
      });
    }

    const populated = await User.findById(user._id).populate('cityId', 'name slug');
    const tokens = generateTokens({
      id: String(user._id),
      phone: user.phone,
      name: user.name,
      role: user.role,
      cityId: user.cityId ? String(user.cityId) : undefined,
    });

    res.json({ user: populated, ...tokens });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = z.object({ refreshToken: z.string() }).parse(req.body);
    const decoded = jwt.verify(refreshToken, env.jwtRefreshSecret) as { id: string };
    const user = await User.findById(decoded.id).populate('cityId', 'name slug');
    if (!user || !user.isActive) {
      throw new AppError('Invalid refresh token', 401);
    }
    const tokens = generateTokens({
      id: String(user._id),
      phone: user.phone,
      name: user.name,
      role: user.role,
      cityId: user.cityId ? String((user.cityId as { _id?: unknown })._id || user.cityId) : undefined,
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

    const user = await User.findByIdAndUpdate(req.user!.id, data, { new: true }).populate(
      'cityId',
      'name slug'
    );
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
