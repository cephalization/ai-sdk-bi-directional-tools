import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3GenerateResult,
  LanguageModelV3StreamPart,
  LanguageModelV3StreamResult,
} from '@ai-sdk/provider';

export class ProxyLanguageModel implements LanguageModelV3 {
  readonly specificationVersion = 'v3' as const;
  readonly provider = 'proxy';
  readonly supportedUrls: Record<string, RegExp[]> = {};
  readonly modelId: string;

  constructor(modelId: string) {
    this.modelId = modelId;
  }

  async doGenerate(
    options: LanguageModelV3CallOptions,
  ): Promise<LanguageModelV3GenerateResult> {
    const { abortSignal, ...rest } = options;
    const response = await fetch('/api/llm/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ modelId: this.modelId, options: rest }),
      signal: abortSignal,
    });
    if (!response.ok) {
      throw new Error(`LLM proxy generate failed: ${response.status}`);
    }
    return response.json() as Promise<LanguageModelV3GenerateResult>;
  }

  async doStream(
    options: LanguageModelV3CallOptions,
  ): Promise<LanguageModelV3StreamResult> {
    const { abortSignal, ...rest } = options;
    const response = await fetch('/api/llm/stream', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ modelId: this.modelId, options: rest }),
      signal: abortSignal,
    });
    if (!response.ok) {
      throw new Error(`LLM proxy stream failed: ${response.status}`);
    }

    return { stream: parseSSE(response) };
  }
}

function parseSSE(response: Response): ReadableStream<LanguageModelV3StreamPart> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();

  return new ReadableStream<LanguageModelV3StreamPart>({
    async start(controller) {
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            return;
          }
          buffer += decoder.decode(value, { stream: true });
          let pos: number;
          while ((pos = buffer.indexOf('\n\n')) !== -1) {
            const event = buffer.slice(0, pos);
            buffer = buffer.slice(pos + 2);
            for (const line of event.split('\n')) {
              if (!line.startsWith('data: ')) continue;
              const data = line.slice(6).trim();
              if (data === '[DONE]') {
                controller.close();
                return;
              }
              try {
                const part = JSON.parse(data) as LanguageModelV3StreamPart;
                // Restore Date objects from ISO strings
                if (
                  part.type === 'response-metadata' &&
                  part.timestamp &&
                  typeof part.timestamp === 'string'
                ) {
                  (part as { timestamp: Date }).timestamp = new Date(
                    part.timestamp,
                  );
                }
                controller.enqueue(part);
              } catch {
                // Ignore malformed events
              }
            }
          }
        }
      } catch (err) {
        controller.error(err);
      } finally {
        reader.releaseLock();
      }
    },
  });
}
