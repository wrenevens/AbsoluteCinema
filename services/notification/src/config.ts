import dotenv from 'dotenv';
import { notificationSettings } from './settings.js';
dotenv.config({ path: new URL('../../../.env', import.meta.url), quiet: true });
export const config = notificationSettings(process.env);
