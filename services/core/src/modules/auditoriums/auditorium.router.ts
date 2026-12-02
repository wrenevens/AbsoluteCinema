import { Router } from 'express';
import { createCrudRouter } from '../shared/crud.router.js';
import { definition } from './auditorium.repository.js';
export function createAuditoriumsRouter() { const router = Router(); router.use(createCrudRouter(definition)); return router; }
