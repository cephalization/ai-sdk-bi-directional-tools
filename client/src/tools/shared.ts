import { tool } from 'ai';
import { getServerInfoInputSchema } from '@local/shared';
import { z } from 'zod';

// outputSchema defines the return type without an execute function.
// When the model calls this tool, onToolCall fires and we fetch the
// result from /api/tools/getServerInfo.
export const getServerInfo = tool({
  description:
    'Get information about the server: hostname, platform, uptime, Node.js version, etc.',
  inputSchema: getServerInfoInputSchema,
  outputSchema: z.object({
    hostname: z.string(),
    platform: z.string(),
    arch: z.string(),
    uptime: z.number(),
    nodeVersion: z.string(),
    memoryUsage: z.number(),
  }),
});
