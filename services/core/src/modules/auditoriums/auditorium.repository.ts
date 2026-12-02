import { body, query } from './auditorium.schemas.js';
import type { Definition } from '../shared/crud.router.js';
export const definition: Definition = { ...{ table: 'auditoriums', fields: ['id', 'cinema_id', 'name', 'width', 'height', 'created_at'], base: ['cinema_id', 'name', 'width', 'height'], sort: ['createdAt', 'name'], path: '/auditoriums', parentPath: '/cinemas/:cinemaId/auditoriums', parentParam: 'cinemaId', parent: 'cinema_id', idParam: 'auditoriumId', permission: 'venues:write' }, schema: body, query };
