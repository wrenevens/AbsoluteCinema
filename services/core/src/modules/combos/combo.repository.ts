import { body, query } from './combo.schemas.js';
import type { Definition } from '../shared/crud.router.js';
export const definition: Definition = { ...{ table: 'combos', fields: ['id', 'name', 'price', 'description', 'image_url', 'created_at'], base: ['name', 'price'], details: 'combo_details', detailKey: 'combo_id', detailFields: ['description', 'image_url'], search: ['name'], sort: ['createdAt', 'name', 'price'], path: '/combos', idParam: 'comboId', permission: 'combos:write', archive: true }, schema: body, query };
