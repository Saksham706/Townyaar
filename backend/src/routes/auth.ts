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

const portalRoleEnum = z.enum([
  'customer',
  'store_owner',
  'delivery_partner',
  'city_manager',
  'super_admin',
]);

const sendOtpSchema = z.object({
  phone: z
    .string()
    .transform((v) => v.replace(/\D/g, '').slice(-10))
    .refine((v) => /^\d{10}$/.test(v), 'Enter a valid 10-digit mobile number'),
  portalRole: portalRoleEnum.optional(),
  mode: z.enum(['signin', 'signup']).default('signin'),
});

const verifyOtpSchema = z.object({
  phone: z
    .string()
    .transform((v) => v.replace(/\D/g, '').slice(-10))
    .refine((v) => /^\d{10}$/.test(v), 'Enter a valid 10-digit mobile number'),
  otp: z.string().length(4, 'OTP must be 4 digits'),
  portalRole: portalRoleEnum.optional(),
  mode: z.enum(['signin', 'signup']).default('signin'),
  name: z.string().min(2).max(60).optional(),
  cityId: z.string().optional(),
  vehicleType: z.enum(['bike', 'scooter', 'cycle', 'ev']).optional(),
  vehicleNumber: z.string().max(24).optional(),
});

const ROLE_LABEL: Record<UserRole, string> = {
  customer: 'Customer',
  store_owner: 'Store Owner',
  delivery_partner: 'Delivery Partner',
  city_manager: 'Admin (City Manager)',
  super_admin: 'Super Admin',
};

router.post('/send-otp', async (req, res, next) => {
  try {
    const { phone, portalRole, mode } = sendOtpSchema.parse(req.body);
    const [existingUser, superAdminCount] = await Promise.all([
      User.findOne({ phone }).select('name role isActive').lean(),
      User.countDocuments({ role: 'super_admin' }),
    ]);

    const canBootstrapSuperAdmin = portalRole === 'super_admin' && superAdminCount === 0;

    if (existingUser && !existingUser.isActive) {
      throw new AppError('This account has been deactivated by an administrator', 403);
    }

    if (mode === 'signup') {
      if (portalRole && !['customer', 'delivery_partner', 'store_owner'].includes(portalRole)) {
        throw new AppError(
          `Self sign-up is not available for ${ROLE_LABEL[portalRole]}. Accounts are provisioned by Super Admin.`,
          403
        );
      }
      if (existingUser) {
        throw new AppError(
          `Mobile number already registered as ${ROLE_LABEL[existingUser.role]}. Please use Sign In.`,
          409
        );
      }
    } else {
      // mode === 'signin'
      if (!existingUser) {
        if (!canBootstrapSuperAdmin) {
          const targetLabel = portalRole ? ROLE_LABEL[portalRole] : 'user';
          throw new AppError(
            `No ${targetLabel} account found for +91 ${phone}. ${
              portalRole && ['customer', 'delivery_partner', 'store_owner'].includes(portalRole)
                ? 'Please switch to Sign Up.'
                : 'Please contact Super Admin.'
            }`,
            404
          );
        }
      } else if (portalRole && existingUser.role !== portalRole) {
        throw new AppError(
          `This mobile number is registered as ${ROLE_LABEL[existingUser.role]}, not ${ROLE_LABEL[portalRole]}.`,
          403
        );
      }
    }

    const otp = generate4DigitOtp();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await OtpSession.deleteMany({ phone });
    await OtpSession.create({ phone, otp, expiresAt });

    console.log(`[OTP] Phone ${phone} (${portalRole || 'any'}:${mode}) => ${otp}`);

    res.json({
      message: 'OTP sent successfully',
      expiresInSeconds: 300,
      isExistingUser: Boolean(existingUser),
      existingRole: existingUser?.role || null,
      canBootstrapSuperAdmin,
      ...(env.otpDevEcho ? { devOtp: otp } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-otp', async (req, res, next) => {
  try {
    const { phone, otp, portalRole, mode, name, cityId, vehicleType, vehicleNumber } =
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
      if (portalRole && user.role !== portalRole) {
        throw new AppError(
          `Access denied: account role is ${ROLE_LABEL[user.role]}, expected ${ROLE_LABEL[portalRole]}.`,
          403
        );
      }
    } else {
      const superAdminCount = await User.countDocuments({ role: 'super_admin' });
      const canBootstrap = portalRole === 'super_admin' && superAdminCount === 0;

      if (mode === 'signin' && !canBootstrap) {
        throw new AppError('Account not found. Please sign up first.', 404);
      }

      if (!name || name.trim().length < 2) {
        throw new AppError('Full name is required to create an account', 400);
      }

      let assignedRole: UserRole = 'customer';
      if (canBootstrap) {
        assignedRole = 'super_admin';
      } else if (portalRole === 'delivery_partner' || portalRole === 'store_owner') {
        assignedRole = portalRole;
      } else if (!portalRole || portalRole === 'customer') {
        assignedRole = 'customer';
      } else {
        throw new AppError(
          `${ROLE_LABEL[portalRole]} accounts cannot self-register and must be created by Super Admin.`,
          403
        );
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
      cityId: user.cityId
        ? String((user.cityId as { _id?: unknown })._id || user.cityId)
        : undefined,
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
