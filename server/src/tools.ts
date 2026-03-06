import { Hono } from 'hono';
import os from 'node:os';
import { serverToolSchemas } from '@local/shared';

export const toolsRouter = new Hono();

const toolHandlers: Record<string, (input: unknown) => unknown> = {
  getServerInfo: (_input) => ({
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    uptime: Math.floor(process.uptime()),
    nodeVersion: process.version,
    memoryUsage: process.memoryUsage().rss,
  }),
};

toolsRouter.post('/:name', async (c) => {
  const name = c.req.param('name') as keyof typeof serverToolSchemas;

  const schema = serverToolSchemas[name];
  if (!schema) {
    return c.json({ error: `Unknown tool: ${name}` }, 404);
  }

  const body = await c.req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.message }, 400);
  }

  const handler = toolHandlers[name];
  if (!handler) {
    return c.json({ error: `No handler for tool: ${name}` }, 500);
  }

  const result = handler(parsed.data);
  return c.json(result);
});
