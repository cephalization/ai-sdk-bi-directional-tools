import { createAnthropic } from '@ai-sdk/anthropic';
import { Hono } from 'hono';
import type { LanguageModelV3CallOptions } from '@ai-sdk/provider';

export const llmProxy = new Hono();

type RequestBody = {
  modelId: string;
  options: Omit<LanguageModelV3CallOptions, 'abortSignal'>;
};

function getModel(modelId: string) {
  const anthropic = createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
  return anthropic(modelId) as import('@ai-sdk/provider').LanguageModelV3;
}

llmProxy.post('/generate', async (c) => {
  const { modelId, options } = await c.req.json<RequestBody>();
  const model = getModel(modelId);
  const result = await model.doGenerate(
    options as LanguageModelV3CallOptions,
  );
  return c.json(result);
});

llmProxy.post('/stream', async (c) => {
  const { modelId, options } = await c.req.json<RequestBody>();
  const model = getModel(modelId);
  const { stream } = await model.doStream(
    options as LanguageModelV3CallOptions,
  );

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      const reader = stream.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          // Serialize timestamps to ISO strings so they survive JSON
          const serialized = JSON.stringify(value, (_key, val) =>
            val instanceof Date ? val.toISOString() : val,
          );
          controller.enqueue(encoder.encode(`data: ${serialized}\n\n`));
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      } catch (err) {
        controller.error(err);
      } finally {
        controller.close();
        reader.releaseLock();
      }
    },
  });

  return new Response(readable, {
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    },
  });
});
