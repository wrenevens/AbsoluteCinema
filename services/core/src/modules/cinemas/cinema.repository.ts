import { body, query } from './cinema.schemas.js';
import type { Definition } from '../shared/crud.router.js';
export const definition: Definition = { ...{ table: 'cinemas', fields: ['id', 'name', 'address', 'city', 'phone_number', 'created_at'], base: ['name'], details: 'cinema_details', detailKey: 'cinema_id', detailFields: ['address', 'city', 'phone_number'], search: ['name', 'city'], filters: ['city'], sort: ['createdAt', 'name', 'city'], path: '/cinemas', idParam: 'cinemaId', permission: 'cinemas:write' }, schema: body, query };
