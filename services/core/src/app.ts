import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import pino from 'pino';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { config } from './config.js';
import { db } from './db.js';
import { ApiError, errorHandler } from './http/errors.js';
import { ok } from './http/responses.js';
import { createGenreRepository } from './modules/genres/genre.repository.js';
import { createGenresRouter } from './modules/genres/genre.router.js';

import { createCinemasRouter } from './modules/cinemas/cinema.router.js';
import { createAuditoriumsRouter } from './modules/auditoriums/auditorium.router.js';
import { createMoviesRouter } from './modules/movies/movie.router.js';
import { createCombosRouter } from './modules/combos/combo.router.js';
import { createSeatsRouter } from './modules/seats/seat.router.js';
import { createSeatPricesRouter } from './modules/seat-prices/seat-price.router.js';
import { createAuthRouter } from './modules/auth/auth.router.js';
import { createShowtimesRouter } from './modules/showtimes/showtime.router.js';
import { createHoldsRouter } from './modules/holds/hold.router.js';
import { createBookingsRouter } from './modules/bookings/booking.router.js';
import { createUsersRouter } from './modules/users/user.router.js';
import { createReportsRouter } from './modules/reports/report.router.js';
import { authenticate, authorize } from './middleware/auth.js';
import { specs } from './modules/shared/crud.router.js';
const here = path.dirname(fileURLToPath(import.meta.url));
const openapiSpec = YAML.parse(
  fs.readFileSync(path.resolve(here, '../openai.yaml'), 'utf8'),
) as Record<string, unknown>;

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');

  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = req.header('X-Request-ID') || randomUUID();
    req.id = requestId;
    res.locals.requestId = requestId;
    res.setHeader('X-Request-ID', requestId);
    next();
  });

  app.use(
    pinoHttp<Request, Response>({
      logger: pino({ name: 'core-service', level: config.logLevel, redact: ['req.headers.authorization','req.headers.cookie','res.headers["set-cookie"]'] }),
      genReqId: (req) => req.id ?? randomUUID(),
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: config.corsOrigin.split(',').map(s=>s.trim()), credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  // Lightweight single-instance limiter; replace with shared store for multi-instance production.
  const hits = new Map<string,{count:number; until:number}>();
  app.use('/api/v1',(req,res,next)=>{
    const now=Date.now();
    if(hits.size>10000)for(const [key,value] of hits)if(value.until<=now)hits.delete(key);
    const sensitive=/^\/auth\/(login|register|refresh)|^\/bookings|^\/showtimes\/[^/]+\/holds/.test(req.path);
    const key=(req.ip??'unknown')+':'+(sensitive?'sensitive':'general');
    let entry=hits.get(key);
    if(!entry||entry.until<=now){entry={count:0,until:now+60000};hits.set(key,entry);}
    entry.count++;
    if(entry.count>(sensitive?30:300)){res.setHeader('Retry-After',String(Math.ceil((entry.until-now)/1000)));return next(new ApiError(429,'RATE_LIMIT_EXCEEDED','Too many requests.'));}
    next();
  });



  app.get('/health', (_req, res) => {
    ok(res, { status: 'ok', service: 'core-service' });
  });

  app.get('/ready', async (_req, res, next) => {
    try {
      await db.raw('select 1');
      ok(res, { status: 'ok', service: 'core-service' });
    } catch {
      next(new ApiError(503, 'SERVICE_UNAVAILABLE', 'Database is not ready.'));
    }
  });

  const routers = [createCinemasRouter(),createAuditoriumsRouter(),createMoviesRouter(),createCombosRouter(),createSeatsRouter(),createSeatPricesRouter(),createAuthRouter(),createShowtimesRouter(),createBookingsRouter(),createHoldsRouter(),createUsersRouter(),createReportsRouter()];
  const components=(openapiSpec.components??{}) as Record<string,unknown>;
  const securitySchemes={bearerAuth:{type:'http',scheme:'bearer',bearerFormat:'JWT'}};
  const paths={...(openapiSpec.paths as Record<string,unknown>),...specs};
  for(const key of ['/genres','/genres/{genreId}']) { const route=paths[key] as Record<string,Record<string,unknown>>; if(route) for(const method of ['post','patch','delete']) if(route[method]) route[method].security=[{bearerAuth:[]}]; }
  const spec={...openapiSpec,info:{title:'AbsoluteCinema Core API',version:'0.2.0'},paths,components:{...components,securitySchemes}};
  app.get('/openapi.json',(_req,res)=>res.json(spec));
  app.use('/api-docs',swaggerUi.serve,swaggerUi.setup(spec));
  app.use('/api/v1', createGenresRouter(createGenreRepository(db), [authenticate, authorize('genres:write')]));
  for(const router of routers)app.use('/api/v1',router);

  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new ApiError(404, 'RESOURCE_NOT_FOUND', `No route for ${req.method} ${req.path}.`));
  });
  app.use(errorHandler);

  return app;
}
