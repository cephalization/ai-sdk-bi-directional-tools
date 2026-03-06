import { z } from 'zod';

export const getServerInfoInputSchema = z.object({});

export const serverToolSchemas = {
  getServerInfo: getServerInfoInputSchema,
} as const;

export type ServerToolName = keyof typeof serverToolSchemas;
