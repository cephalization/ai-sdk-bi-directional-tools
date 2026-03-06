import { useChat } from '@ai-sdk/react';
import {
  DirectChatTransport,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithToolCalls,
} from 'ai';
import { useRef, useState } from 'react';
import { agent } from './agent.js';

const transport = new DirectChatTransport({ agent });

export default function App() {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const chat = useChat({
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    onToolCall: async ({ toolCall }) => {
      // Only handle backend tools — frontend tools (setBackground, calculator)
      // are executed in-process by ToolLoopAgent and don't need server calls.
      const backendTools = new Set(['getServerInfo']);
      if (!backendTools.has(toolCall.toolName)) return;

      // onToolCall runs inside the SDK's SerialJobExecutor job.
      // Calling addToolOutput (which also uses the same executor) from here
      // would deadlock. Defer with setTimeout so the current job finishes first.
      fetch(`/api/tools/${toolCall.toolName}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(toolCall.input),
      })
        .then((r) => r.json())
        .then((output) => {
          setTimeout(() => {
            void chat.addToolOutput({
              tool: toolCall.toolName as 'getServerInfo',
              toolCallId: toolCall.toolCallId,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              output: output as any,
            });
          }, 0);
        })
        .catch((err) => {
          setTimeout(() => {
            void chat.addToolOutput({
              state: 'output-error',
              tool: toolCall.toolName as 'getServerInfo',
              toolCallId: toolCall.toolCallId,
              errorText: String(err),
            });
          }, 0);
        });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    void chat.sendMessage({ text: input });
    setInput('');
    setTimeout(
      () => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }),
      50,
    );
  };

  return (
    <div
      style={{
        maxWidth: 700,
        margin: '0 auto',
        padding: '1rem',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <h1 style={{ marginBottom: '0.5rem' }}>Bi-directional AI SDK Tools</h1>
      <p style={{ color: '#666', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
        Try: &quot;change background to lavender&quot;, &quot;what is 123 * 456?&quot;, &quot;get server info&quot;
      </p>

      <div
        style={{
          border: '1px solid #e0e0e0',
          borderRadius: 8,
          minHeight: 400,
          maxHeight: 500,
          overflowY: 'auto',
          padding: '1rem',
          marginBottom: '1rem',
          background: '#fafafa',
        }}
      >
        {chat.messages.length === 0 && (
          <p style={{ color: '#999', textAlign: 'center', marginTop: '2rem' }}>
            Send a message to get started
          </p>
        )}
        {chat.messages.map((msg) => (
          <div key={msg.id} style={{ marginBottom: '1rem' }}>
            <div
              style={{
                fontWeight: 600,
                marginBottom: '0.25rem',
                color: msg.role === 'user' ? '#0070f3' : '#333',
              }}
            >
              {msg.role === 'user' ? 'You' : 'Assistant'}
            </div>
            {msg.parts.map((part, i) => {
              if (part.type === 'text') {
                return (
                  <p key={i} style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                    {part.text}
                  </p>
                );
              }
              if (isToolUIPart(part)) {
                const toolName = part.type.replace(/^tool-/, '');
                return (
                  <div
                    key={i}
                    style={{
                      background: '#f0f4ff',
                      border: '1px solid #c7d7ff',
                      borderRadius: 6,
                      padding: '0.5rem 0.75rem',
                      fontSize: '0.8rem',
                      fontFamily: 'monospace',
                      margin: '0.25rem 0',
                    }}
                  >
                    <strong>Tool: {toolName}</strong>
                    {'input' in part && (
                      <div>Input: {JSON.stringify(part.input)}</div>
                    )}
                    {part.state === 'output-available' && (
                      <div>Output: {JSON.stringify(part.output)}</div>
                    )}
                    {part.state === 'output-error' && (
                      <div style={{ color: 'red' }}>Error: {part.errorText}</div>
                    )}
                    {(part.state === 'input-streaming' ||
                      part.state === 'input-available') && (
                      <div style={{ color: '#888' }}>Calling...</div>
                    )}
                  </div>
                );
              }
              return null;
            })}
          </div>
        ))}
        {chat.status === 'streaming' && (
          <div style={{ color: '#999', fontStyle: 'italic' }}>Thinking...</div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        style={{ display: 'flex', gap: '0.5rem' }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a message..."
          disabled={chat.status === 'streaming'}
          style={{
            flex: 1,
            padding: '0.6rem 0.75rem',
            border: '1px solid #ccc',
            borderRadius: 6,
            fontSize: '1rem',
          }}
        />
        <button
          type="submit"
          disabled={chat.status === 'streaming' || !input.trim()}
          style={{
            padding: '0.6rem 1.25rem',
            background: '#0070f3',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer',
            fontSize: '1rem',
          }}
        >
          Send
        </button>
      </form>
    </div>
  );
}
