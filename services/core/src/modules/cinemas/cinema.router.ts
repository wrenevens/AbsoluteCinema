import { Router } from 'express';
import { createCrudRouter } from '../shared/crud.router.js';
import { definition } from './cinema.repository.js';
export function createCinemasRouter() { const router = Router(); router.use(createCrudRouter(definition)); return router; }
