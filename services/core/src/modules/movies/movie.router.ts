import { Router } from 'express';
import { createCrudRouter, operation } from '../shared/crud.router.js';
import { definition } from './movie.repository.js';
import { z } from 'zod';
import { parse, str } from '../../http/validation.js';
import { db } from '../../db.js';
import { ok } from '../../http/responses.js';
export function createMoviesRouter() { const router = Router(); router.get('/movies/suggest', async (req, res) => { const { q } = parse(z.object({ q: str(100) }).strict(), req.query, 400); const rows = await db('core.movies').select('id', 'title').whereRaw('lower(title) LIKE lower(?)', ['%' + q + '%']).orderBy('title').limit(10); ok(res, rows); }); operation('/movies/suggest', 'get', undefined, z.object({ q: str(100) })); router.use(createCrudRouter(definition)); return router; }
