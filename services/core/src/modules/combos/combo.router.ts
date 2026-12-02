import { Router } from 'express';
import { createCrudRouter } from '../shared/crud.router.js';
import { definition } from './combo.repository.js';
export function createCombosRouter() { const router = Router(); router.use(createCrudRouter(definition)); return router; }
