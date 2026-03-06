import { tool } from 'ai';
import { z } from 'zod';

export const setBackground = tool({
  description: 'Change the background color of the page',
  inputSchema: z.object({
    color: z.string().describe('CSS color value, e.g. "#ff0000" or "blue"'),
  }),
  execute: async ({ color }) => {
    document.body.style.backgroundColor = color;
    return { success: true, color };
  },
});

export const calculator = tool({
  description: 'Perform basic math operations',
  inputSchema: z.object({
    expression: z.string().describe('Math expression to evaluate, e.g. "2 + 2"'),
  }),
  execute: async ({ expression }) => {
    try {
      // Safe evaluation: only allow numbers and math operators
      if (!/^[\d\s+\-*/().]+$/.test(expression)) {
        return { error: 'Invalid expression' };
      }
      // eslint-disable-next-line no-new-func
      const result = Function(`"use strict"; return (${expression})`)() as number;
      return { result, expression };
    } catch {
      return { error: 'Failed to evaluate expression' };
    }
  },
});
