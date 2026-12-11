import { defineConfig } from 'vite';
import { createLocalBank } from './dev/local-bank.mjs';

export default defineConfig({
  plugins: [
    {
      name: 'ap-bank-local-simulation',
      configureServer(server) {
        let simulation;
        server.middlewares.use('/__ap_demo', async (req, res) => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          if (
            req.method !== 'POST' ||
            !req.headers['content-type']?.startsWith('application/json')
          ) {
            res.statusCode = 405;
            return res.end(JSON.stringify({ error: 'Send a JSON POST request' }));
          }
          try {
            let body = '';
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 16000) throw new Error('Request is too large');
            }
            const { persona, command, input } = JSON.parse(body);
            const bank = await (simulation ??= createLocalBank({ samples: true }));
            res.end(JSON.stringify({ data: await bank.call(persona, command, input) }));
          } catch (error) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: error.message, code: error.code }));
          }
        });
      },
    },
  ],
});
