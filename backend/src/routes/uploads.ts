import { Router } from 'express';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';
import { requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { uploadLimiter } from '../middleware/security';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

function hasValidImageMagicBytes(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // GIF: GIF87a or GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return true;
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return true;
  }
  return false;
}

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      cb(new AppError('Only JPEG, PNG, WEBP, and GIF images are allowed', 400));
      return;
    }
    cb(null, true);
  },
});

router.post(
  '/image',
  uploadLimiter,
  requireAuth,
  requireRole('customer', 'store_owner', 'city_manager', 'super_admin'),
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        throw new AppError('No image file provided', 400);
      }
      if (!hasValidImageMagicBytes(req.file.buffer)) {
        throw new AppError('Invalid or corrupted image file', 400);
      }

      if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
        const base64 = req.file.buffer.toString('base64');
        const dataUrl = `data:${req.file.mimetype || 'image/jpeg'};base64,${base64}`;
        res.status(201).json({
          imageUrl: dataUrl,
          publicId: `local-${Date.now()}`,
        });
        return;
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
