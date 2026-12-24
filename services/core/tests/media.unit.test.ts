import { Readable, Transform } from 'node:stream';
import { type UploadApiOptions, v2 as cloudinary } from 'cloudinary';
import type { Request, Response } from 'express';
import sharp from 'sharp';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createImageUpload } from '../src/modules/media/image-upload.js';

const secureUrl = 'https://example.test/uploaded.webp';
const credentials = 'cloudinary://fixture-key:fixture-secret@fixture-cloud';
const imageUpload = createImageUpload({ bodyField: 'data', fileField: 'image', folder: 'combos' });

function imageFile(buffer: Buffer): Express.Multer.File {
  return {
    fieldname: 'image',
    originalname: 'fixture.png',
    encoding: '7bit',
    mimetype: 'image/png',
    buffer,
    size: buffer.length,
    stream: Readable.from(buffer),
    destination: '',
    filename: '',
    path: '',
  };
}

function mockCloudinary(success = true) {
  vi.stubEnv('CLOUDINARY_URL', credentials);
  const receiveImage = vi.fn<(body: Buffer) => void>();
  type UploadCallback = NonNullable<Parameters<typeof cloudinary.uploader.upload_stream>[0]>;
  const uploader: {
    upload_stream(options: UploadApiOptions, callback: UploadCallback): Transform;
  } = cloudinary.uploader;
  const upload = vi.spyOn(uploader, 'upload_stream').mockImplementation(
    (_options, callback) =>
      new Transform({
        transform(chunk: Buffer, _encoding, done) {
          receiveImage(chunk);
          if (success)
            callback(undefined, { secure_url: secureUrl } as Parameters<UploadCallback>[1]);
          else callback({ message: 'test upload failure', name: 'Error', http_code: 502 });
          done();
        },
      }),
  );
  const destroy = vi.spyOn(cloudinary.uploader, 'destroy').mockResolvedValue({ result: 'ok' });
  return { upload, destroy, receiveImage };
}

describe('Media unit', () => {
  let file: Express.Multer.File;

  beforeAll(async () => {
    const buffer = await sharp({
      create: { width: 1800, height: 900, channels: 3, background: 'red' },
    })
      .png()
      .toBuffer();
    file = imageFile(buffer);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('passes non-multipart requests through its read middleware', () => {
    const body = { name: 'Popcorn' };
    const request = { is: vi.fn().mockReturnValue(false), body };
    const next = vi.fn();
    imageUpload.read(request as unknown as Request, {} as Response, next);
    expect(request.is).toHaveBeenCalledWith('multipart/form-data');
    expect(request.body).toBe(body);
    expect(next).toHaveBeenCalledExactlyOnceWith();
  });

  it('writes without a URL when no image is supplied', async () => {
    vi.stubEnv('CLOUDINARY_URL', undefined);
    const write = vi.fn().mockResolvedValue('saved');
    await expect(imageUpload.save(undefined, write, vi.fn())).resolves.toBe('saved');
    expect(write).toHaveBeenCalledExactlyOnceWith();
  });

  it('reports an unavailable upload when Cloudinary is not configured', async () => {
    vi.stubEnv('CLOUDINARY_URL', undefined);
    const write = vi.fn();
    await expect(imageUpload.save(file, write, vi.fn())).rejects.toMatchObject({
      status: 503,
      code: 'IMAGE_UPLOAD_UNAVAILABLE',
    });
    expect(write).not.toHaveBeenCalled();
  });

  it('rejects invalid image contents before contacting Cloudinary', async () => {
    const { upload } = mockCloudinary();
    const invalid = imageFile(Buffer.from('plain text'));
    await expect(imageUpload.save(invalid, vi.fn(), vi.fn())).rejects.toMatchObject({
      status: 422,
      code: 'INVALID_IMAGE',
    });
    expect(upload).not.toHaveBeenCalled();
  });

  it('resizes and converts the image to WebP before writing the uploaded URL', async () => {
    const { upload, receiveImage, destroy } = mockCloudinary();
    const write = vi.fn().mockResolvedValue({ imageUrl: secureUrl });
    await expect(imageUpload.save(file, write, vi.fn())).resolves.toEqual({ imageUrl: secureUrl });
    expect(write).toHaveBeenCalledExactlyOnceWith(secureUrl);
    expect(upload).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        public_id: expect.stringMatching(/^absolute-cinema\/combos\//),
        resource_type: 'image',
        overwrite: false,
      }),
      expect.any(Function),
    );
    const { format, width, height } = await sharp(receiveImage.mock.calls[0][0]).metadata();
    expect({ format, width, height }).toEqual({ format: 'webp', width: 1600, height: 800 });
    expect(destroy).not.toHaveBeenCalled();
  });

  it('reports a failed upload without writing a record', async () => {
    mockCloudinary(false);
    const write = vi.fn();
    await expect(imageUpload.save(file, write, vi.fn())).rejects.toMatchObject({
      status: 502,
      code: 'IMAGE_UPLOAD_FAILED',
    });
    expect(write).not.toHaveBeenCalled();
  });

  it('deletes the uploaded object if writing the record fails', async () => {
    const { upload, destroy } = mockCloudinary();
    const error = new Error('test write failure');
    const onCleanupError = vi.fn();
    await expect(
      imageUpload.save(file, vi.fn().mockRejectedValue(error), onCleanupError),
    ).rejects.toBe(error);
    expect(destroy).toHaveBeenCalledExactlyOnceWith(
      upload.mock.calls[0][0]?.public_id,
      expect.objectContaining({ resource_type: 'image' }),
    );
    expect(onCleanupError).not.toHaveBeenCalled();
  });

  it('reports cleanup failure while preserving the original write error', async () => {
    const { upload, destroy } = mockCloudinary();
    destroy.mockRejectedValue(new Error('test cleanup failure'));
    const error = new Error('test write failure');
    const onCleanupError = vi.fn();
    await expect(
      imageUpload.save(file, vi.fn().mockRejectedValue(error), onCleanupError),
    ).rejects.toBe(error);
    expect(onCleanupError).toHaveBeenCalledExactlyOnceWith(upload.mock.calls[0][0]?.public_id);
  });
});
