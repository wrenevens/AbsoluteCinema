import postgres from 'npm:postgres@3.4.7';
import { runtime } from '../../../src/runtime.mjs';
Deno.serve(await runtime({ postgres, env: (name: string) => Deno.env.get(name), mode: 'worker' }));
