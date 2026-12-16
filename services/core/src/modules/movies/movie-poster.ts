import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import type { RequestHandler } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { ApiError } from '../../http/errors.js';

const parsePoster = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 1024 * 1024 },
}).single('poster');

export const readMoviePoster: RequestHandler = (req, res, next) => {
  if (!req.is('multipart/form-data')) return next();

  parsePoster(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError(413, 'POSTER_TOO_LARGE', 'Poster must be 5 MB or smaller.'));
    }
    try {
      if (error || !req.file || typeof req.body.movie !== 'string') throw new Error();
      req.body = JSON.parse(req.body.movie);
      next();
    } catch {
      next(new ApiError(400, 'VALIDATION_ERROR', 'Expected one poster and one movie JSON field.'));
    }
  });
};

export async function withMoviePoster<T>(
  file: Express.Multer.File | undefined,
  save: (posterUrl?: string) => Promise<T>,
  onCleanupError: (publicId: string) => void,
): Promise<T> {
  if (!file) return save();

  const url = URL.parse(process.env.CLOUDINARY_URL ?? '');
  if (url?.protocol !== 'cloudinary:' || !url.hostname || !url.username || !url.password) {
    throw new ApiError(503, 'POSTER_UPLOAD_UNAVAILABLE', 'Poster upload is unavailable.');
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
    throw new ApiError(422, 'INVALID_POSTER', 'Poster must be a valid JPEG, PNG or WebP image.');
  }

  const publicId = 'absolute-cinema/movie-posters/' + randomUUID();
  const uploadedUrl = await new Promise<string>((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        { ...credentials, resource_type: 'image', public_id: publicId, overwrite: false },
        (error, result) => {
          if (error || !result?.secure_url) {
            reject(new ApiError(502, 'POSTER_UPLOAD_FAILED', 'Could not upload poster.'));
          } else {
            resolve(result.secure_url);
          }
        },
      )
      .end(image);
  });

  try {
    return await save(uploadedUrl);
  } catch (error) {
    try {
      await cloudinary.uploader.destroy(publicId, { ...credentials, resource_type: 'image' });
    } catch {
      onCleanupError(publicId);
    }
    throw error;
  }
}
