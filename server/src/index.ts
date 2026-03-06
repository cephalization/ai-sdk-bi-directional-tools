import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { llmProxy } from './llm-proxy.js';
import { toolsRouter } from './tools.js';

const app = new Hono();

app.route('/api/llm', llmProxy);
app.route('/api/tools', toolsRouter);

const port = Number(process.env.PORT ?? 3001);
serve({ fetch: app.fetch, port }, () => {
  console.log(`Server running on http://localhost:${port}`);
});
