import { Router, type RequestHandler } from 'express';
import { ApiError } from '../../http/errors.js';
import { created, noContent, ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import { authorize } from '../../middleware/auth.js';
import type { ComboRepository } from './combo.repository.js';
import {
  comboIdSchema,
  comboQuerySchema,
  createComboSchema,
  updateComboSchema,
} from './combo.schemas.js';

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

  router.post('/combos', ...canWrite, async (req, res) => {
    const combo = await repo.create(parseOrThrow(createComboSchema, req.body, 422));
    created(res, combo);
  });

  router.patch('/combos/:comboId', ...canWrite, async (req, res) => {
    const { comboId } = parseOrThrow(comboIdSchema, req.params, 400);
    const combo = await repo.update(comboId, parseOrThrow(updateComboSchema, req.body, 422));
    if (!combo) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Combo not found.');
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
