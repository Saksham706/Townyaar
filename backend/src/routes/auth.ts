import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { User, UserRole } from '../models/User';
import { StoreProduct } from '../models/StoreProduct';
import { OtpSession } from '../models/OtpSession';
import { env } from '../config/env';
import { generate4DigitOtp } from '../utils/geo';
import { AuthRequest, generateTokens, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { authOtpLimiter } from '../middleware/security';
import { emitUserEvent } from '../services/socket';
import { sendOtpSms } from '../services/sms';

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

router.post('/send-otp', authOtpLimiter, async (req, res, next) => {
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
        throw new AppError('Invalid credentials', 403);
      }
    }

    const otp = generate4DigitOtp();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await OtpSession.deleteMany({ phone });
    await OtpSession.create({ phone, otp, attempts: 0, expiresAt });

    let smsSent = false;
    try {
      smsSent = await sendOtpSms(phone, otp);
    } catch (smsErr) {
      await OtpSession.deleteMany({ phone });
      throw smsErr;
    }

    if (!env.isProduction && !smsSent) {
      console.log(`[OTP] Phone ${phone} (${portalRole || 'any'}:${mode}) => ${otp}`);
    }

    res.json({
      message: smsSent ? 'OTP sent to your mobile number' : 'OTP sent successfully',
      expiresInSeconds: 300,
      isExistingUser: Boolean(existingUser),
      existingRole: existingUser?.role || null,
      canBootstrapSuperAdmin,
      ...(env.otpDevEcho && !smsSent ? { devOtp: otp } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-otp', authOtpLimiter, async (req, res, next) => {
  try {
    const { phone, otp, portalRole, mode, name, cityId, vehicleType, vehicleNumber } =
      verifyOtpSchema.parse(req.body);

    const session = await OtpSession.findOne({ phone }).sort({ expiresAt: -1 });
    if (!session || session.expiresAt <= new Date()) {
      throw new AppError('Invalid or expired OTP', 401);
    }

    const expectedBuf = Buffer.from(session.otp, 'utf8');
    const providedBuf = Buffer.from(otp, 'utf8');
    const otpMatches =
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!otpMatches) {
      session.attempts = (session.attempts || 0) + 1;
      if (session.attempts >= 5) {
        await OtpSession.deleteMany({ phone });
        throw new AppError('Too many incorrect OTP attempts. Please request a new OTP.', 429);
      }
      await session.save();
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
      tokenVersion: user.tokenVersion ?? 0,
    });

    res.json({ user: populated, ...tokens });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', authOtpLimiter, async (req, res, next) => {
  try {
    const { refreshToken } = z.object({ refreshToken: z.string().min(10) }).parse(req.body);
    let decoded: { id: string; tokenVersion?: number; tokenType?: string };
    try {
      decoded = jwt.verify(refreshToken, env.jwtRefreshSecret) as {
        id: string;
        tokenVersion?: number;
        tokenType?: string;
      };
    } catch {
      throw new AppError('Invalid or expired refresh token', 401);
    }
    if (decoded.tokenType && decoded.tokenType !== 'refresh') {
      throw new AppError('Invalid token type', 401);
    }
    const user = await User.findById(decoded.id).populate('cityId', 'name slug');
    if (!user || !user.isActive) {
      throw new AppError('Invalid refresh token', 401);
    }
    if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      throw new AppError('Refresh token has been revoked', 401);
    }
    const tokens = generateTokens({
      id: String(user._id),
      phone: user.phone,
      name: user.name,
      role: user.role,
      cityId: user.cityId
        ? String((user.cityId as { _id?: unknown })._id || user.cityId)
        : undefined,
      tokenVersion: user.tokenVersion ?? 0,
    });
    res.json({ user, ...tokens });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    await User.findByIdAndUpdate(req.user!.id, { $inc: { tokenVersion: 1 } });
    res.json({ loggedOut: true });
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

async function loadUserWishlist(userId: string) {
  const user = await User.findById(userId).select('wishlist').lean();
  const rawIds = (user?.wishlist || []).map((id) => String(id));
  if (rawIds.length === 0) {
    return { wishlistIds: [] as string[], products: [] as unknown[] };
  }
  const products = await StoreProduct.find({ _id: { $in: rawIds } })
    .populate('storeId', 'name address phone location isOpen avgPrepMinutes')
    .populate('categoryId', 'name slug')
    .lean();
  const validIdSet = new Set(products.map((p) => String(p._id)));
  const wishlistIds = rawIds.filter((id) => validIdSet.has(id));
  return { wishlistIds, products };
}

router.get('/wishlist', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const data = await loadUserWishlist(req.user!.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/wishlist/toggle', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { productId } = z.object({ productId: z.string() }).parse(req.body);
    if (!Types.ObjectId.isValid(productId)) {
      throw new AppError('Invalid productId', 400);
    }
    const user = await User.findById(req.user!.id).select('wishlist');
    if (!user) throw new AppError('User not found', 404);

    const exists = (user.wishlist || []).some((id) => String(id) === productId);
    if (exists) {
      await User.findByIdAndUpdate(req.user!.id, {
        $pull: { wishlist: new Types.ObjectId(productId) },
      });
    } else {
      await User.findByIdAndUpdate(req.user!.id, {
        $addToSet: { wishlist: new Types.ObjectId(productId) },
      });
    }
    const data = await loadUserWishlist(req.user!.id);
    emitUserEvent(req.user!.id, 'wishlist:updated', data);
    res.json({ ...data, wishlisted: !exists });
  } catch (err) {
    next(err);
  }
});

router.put('/wishlist/sync', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { productIds } = z
      .object({ productIds: z.array(z.string()).max(100) })
      .parse(req.body);
    const validIds = productIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (validIds.length > 0) {
      await User.findByIdAndUpdate(req.user!.id, {
        $addToSet: { wishlist: { $each: validIds } },
      });
    }
    const data = await loadUserWishlist(req.user!.id);
    emitUserEvent(req.user!.id, 'wishlist:updated', data);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
