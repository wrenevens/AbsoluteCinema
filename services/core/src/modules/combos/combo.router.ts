import { Router, type RequestHandler } from 'express';
import { ApiError } from '../../http/errors.js';
import { created, noContent, ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import { authorize } from '../../middleware/auth.js';
import { createImageUpload } from '../media/image-upload.js';
import type { ComboRepository } from './combo.repository.js';
import {
  comboIdSchema,
  comboPatchFields,
  comboQuerySchema,
  createComboSchema,
  updateComboSchema,
} from './combo.schemas.js';

const comboImage = createImageUpload({
  bodyField: 'combo',
  fileField: 'image',
  folder: 'combo-images',
});

export function createCombosRouter(repo: ComboRepository, authenticate: RequestHandler) {
  const router = Router();
  const canWrite = [authenticate, authorize('combos:write')];

  router.get('/combos', async (req, res) => {
    const query = parseOrThrow(comboQuerySchema, req.query, 400);
    const { items, totalItems } = await repo.list(query);
    ok(res, items, {
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    });
  });

  router.post('/combos', ...canWrite, comboImage.read, async (req, res) => {
    const body = parseOrThrow(createComboSchema, req.body, 422);
    const combo = await comboImage.save(
      req.file,
      (imageUrl) => repo.create(imageUrl ? { ...body, imageUrl } : body),
      (publicId) => req.log?.warn({ publicId }, 'Combo image cleanup failed'),
    );
    created(res, combo);
  });

  router.patch('/combos/:comboId', ...canWrite, comboImage.read, async (req, res) => {
    const { comboId } = parseOrThrow(comboIdSchema, req.params, 400);
    const body = parseOrThrow(req.file ? comboPatchFields : updateComboSchema, req.body, 422);
    const combo = await comboImage.save(
      req.file,
      async (imageUrl) => {
        const saved = await repo.update(comboId, imageUrl ? { ...body, imageUrl } : body);
        if (!saved) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Combo not found.');
        return saved;
      },
      (publicId) => req.log?.warn({ publicId }, 'Combo image cleanup failed'),
    );
    ok(res, combo);
  });

  router.delete('/combos/:comboId', ...canWrite, async (req, res) => {
    const { comboId } = parseOrThrow(comboIdSchema, req.params, 400);
    if (!(await repo.archive(comboId)))
      throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Combo not found.');
    noContent(res);
  });
  return router;
}
