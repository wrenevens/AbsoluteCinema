import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import type { RequestHandler } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { ApiError } from '../../http/errors.js';

export function createImageUpload({
  bodyField,
  fileField,
  folder,
}: {
  bodyField: string;
  fileField: 'poster' | 'image';
  folder: string;
}) {
  const code = fileField.toUpperCase();
  const label = fileField === 'poster' ? 'Poster' : 'Image';
  const parse = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 1024 * 1024 },
  }).single(fileField);

  const read: RequestHandler = (req, res, next) => {
    if (!req.is('multipart/form-data')) return next();

    parse(req, res, (error: unknown) => {
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        return next(new ApiError(413, `${code}_TOO_LARGE`, `${label} must be 5 MB or smaller.`));
      }
      try {
        if (error || !req.file || typeof req.body[bodyField] !== 'string') throw new Error();
        req.body = JSON.parse(req.body[bodyField]);
      } catch {
        return next(
          new ApiError(
            400,
            'VALIDATION_ERROR',
            `Expected one ${fileField} and one ${bodyField} JSON field.`,
          ),
        );
      }
      next();
    });
  };

  async function save<T>(
    file: Express.Multer.File | undefined,
    write: (imageUrl?: string) => Promise<T>,
    onCleanupError: (publicId: string) => void,
  ): Promise<T> {
    if (!file) return write();

    const url = URL.parse(process.env.CLOUDINARY_URL ?? '');
    if (url?.protocol !== 'cloudinary:' || !url.hostname || !url.username || !url.password) {
      throw new ApiError(503, `${code}_UPLOAD_UNAVAILABLE`, `${label} upload is unavailable.`);
    }
    const { hostname, username, password } = url;
    const credentials = {
      cloud_name: hostname,
      api_key: decodeURIComponent(username),
      api_secret: decodeURIComponent(password),
      timeout: 15_000,
    };

    let image: Buffer;
    try {
      const source = sharp(file.buffer, { limitInputPixels: 16_000_000 });
      const { format } = await source.metadata();
      if (format !== 'jpeg' && format !== 'png' && format !== 'webp') throw new Error();

      image = await source
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      throw new ApiError(
        422,
        `INVALID_${code}`,
        `${label} must be a valid JPEG, PNG or WebP image.`,
      );
    }

    const publicId = `absolute-cinema/${folder}/${randomUUID()}`;
    const uploadedUrl = await new Promise<string>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          { ...credentials, resource_type: 'image', public_id: publicId, overwrite: false },
          (error, result) => {
            if (error || !result?.secure_url) {
              reject(new ApiError(502, `${code}_UPLOAD_FAILED`, `Could not upload ${fileField}.`));
            } else {
              resolve(result.secure_url);
            }
          },
        )
        .end(image);
    });

    try {
      return await write(uploadedUrl);
    } catch (error) {
      try {
        await cloudinary.uploader.destroy(publicId, { ...credentials, resource_type: 'image' });
      } catch {
        onCleanupError(publicId);
      }
      throw error;
    }
  }

  return { read, save };
}
