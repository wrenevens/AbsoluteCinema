import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { updateMovieOpenApi } from '../src/modules/movies/movie.openapi.js';

const filepath = fileURLToPath(new URL('../openai.yaml', import.meta.url));
const source = updateMovieOpenApi(readFileSync(filepath, 'utf8'));
const formatted = await format(source, { ...(await resolveConfig(filepath)), filepath });
writeFileSync(filepath, formatted, 'utf8');
