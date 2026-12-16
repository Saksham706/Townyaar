import { Router } from 'express';
import { z } from 'zod';
import { PlatformConfig } from '../models/PlatformConfig';
import { User } from '../models/User';
import { env } from '../config/env';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

router.get('/public', async (_req, res, next) => {
  try {
    const config = await PlatformConfig.findOneAndUpdate(
      { key: 'global' },
      { $setOnInsert: { key: 'global' } },
      { new: true, upsert: true }
    ).lean();

    const hasSuperAdmin = (await User.countDocuments({ role: 'super_admin' })) > 0;

    res.json({
      config: {
        brandName: config.brandName,
        tagline: config.tagline,
        upiId: config.upiId || 'townyaar@upi',
        upiMerchantName: config.upiMerchantName || 'TownYaar',
        supportPhone: config.supportPhone,
        supportEmail: config.supportEmail,
        defaultCurrencySymbol: config.defaultCurrencySymbol,
      },
      integrations: {
        razorpayConfigured: Boolean(env.razorpayKeyId && env.razorpayKeySecret),
        razorpayKeyId: env.razorpayKeyId || null,
        cloudinaryConfigured: Boolean(
          env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret
        ),
      },
      hasSuperAdmin,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const data = z
      .object({
        brandName: z.string().min(2).max(60).optional(),
        tagline: z.string().max(120).optional(),
        upiId: z.string().max(100).optional(),
        upiMerchantName: z.string().max(80).optional(),
        supportPhone: z.string().max(20).optional(),
        supportEmail: z.string().email().optional().or(z.literal('')),
      })
      .parse(req.body);

    const config = await PlatformConfig.findOneAndUpdate(
      { key: 'global' },
      { $set: data },
      { new: true, upsert: true }
    ).lean();

    res.json({ config });
  } catch (err) {
    next(err);
  }
});

export default router;
