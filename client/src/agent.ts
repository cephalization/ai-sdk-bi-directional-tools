import { ToolLoopAgent } from 'ai';
import { ProxyLanguageModel } from './proxy-model.js';
import { setBackground, calculator } from './tools/frontend.js';
import { getServerInfo } from './tools/shared.js';

const model = new ProxyLanguageModel('claude-sonnet-4-6');

export const agent = new ToolLoopAgent({
  model,
  instructions:
    'You are a helpful assistant. You can change the page background color, do math calculations, and get server information. Use tools when appropriate.',
  tools: {
    setBackground,
    calculator,
    getServerInfo,
  },
});
