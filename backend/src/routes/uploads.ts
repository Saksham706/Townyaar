import { Router } from 'express';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';
import { requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.post(
  '/image',
  requireAuth,
  requireRole('store_owner', 'city_manager', 'super_admin'),
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
        throw new AppError('Cloudinary credentials are not configured in backend/.env', 500);
      }
      if (!req.file) {
        throw new AppError('No image file provided', 400);
      }

      cloudinary.config({
        cloud_name: env.cloudinaryCloudName,
        api_key: env.cloudinaryApiKey,
        api_secret: env.cloudinaryApiSecret,
      });

      const result = await new Promise<{ secure_url: string; public_id: string }>(
        (resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            { folder: 'townyaar', resource_type: 'image' },
            (error, uploadResult) => {
              if (error || !uploadResult) {
                reject(error || new Error('Upload failed'));
              } else {
                resolve({
                  secure_url: uploadResult.secure_url,
                  public_id: uploadResult.public_id,
                });
              }
            }
          );
          stream.end(req.file!.buffer);
        }
      );

      res.status(201).json({
        imageUrl: result.secure_url,
        publicId: result.public_id,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
