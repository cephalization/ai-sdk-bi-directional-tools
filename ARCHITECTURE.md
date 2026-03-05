# Bi-directional AI SDK Tools - Architecture

This proof of concept demonstrates running a `ToolLoopAgent` in the browser while proxying LLM requests to a backend server, with tools that can execute in either environment.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────┐
│                    BROWSER (React/Vite)                  │
│                                                         │
│  useChat() ──► DirectChatTransport ──► ToolLoopAgent    │
│                                            │            │
│                                     ┌──────┴──────┐    │
│                                     │   model:     │    │
│                            ┌────────│ ProxyModel   │    │
│                            │        └──────────────┘    │
│                            │              │             │
│                      Frontend Tools  Backend Tools      │
│                      (execute in     (no execute fn,    │
│                       browser)       schema only)       │
│                            │              │             │
│                            ▼              │             │
│                    - setBackground()      │             │
│                    - calculator()         │             │
│                                           │             │
│  onToolCall() ◄───────────────────────────┘             │
│       │                                                 │
│       │  fetch('/api/tools/:name')                      │
│       ▼                                                 │
│  addToolOutput()                                        │
│                                                         │
└─────────────────────┬───────────────────────────────────┘
                      │
            ProxyModel sends                    
         POST /api/llm/generate                 
         POST /api/llm/stream (SSE)            
                      │
┌─────────────────────▼───────────────────────────────────┐
│                  SERVER (Hono + Node)                    │
│                                                         │
│  POST /api/llm/generate ──► anthropic.doGenerate()      │
│  POST /api/llm/stream   ──► anthropic.doStream() ──► SSE│
│  POST /api/tools/:name  ──► execute server tool         │
│                                                         │
│  Server-only tools:                                     │
│    - getServerInfo (reads process.env, os.hostname, etc)│
│                                                         │
└─────────────────────────────────────────────────────────┘
```

## Key Design Decisions

### 1. ProxyLanguageModel (client-side)

A custom `LanguageModelV3` implementation modeled after `GatewayLanguageModel` from `@ai-sdk/gateway`. It:

- Posts the full `LanguageModelV3CallOptions` as JSON to our Hono backend
- For `doGenerate()`: receives JSON response matching `LanguageModelV3GenerateResult`
- For `doStream()`: receives SSE events, transforms them to `LanguageModelV3StreamPart` stream

This allows the agent to run entirely in the browser while keeping the API key secure on the server.

### 2. Hono backend as LLM proxy

The server receives `LanguageModelV3CallOptions` from the browser, creates an Anthropic provider instance, and calls `doGenerate()`/`doStream()` on it. The wire protocol is:

**Endpoint:** `POST /api/llm/generate` or `POST /api/llm/stream`

**Headers:**
- `content-type: application/json`
- `x-streaming: true` (for stream endpoint)

**Body:** The full `LanguageModelV3CallOptions` object (minus `abortSignal`), including:
- `prompt` — array of messages
- LLM parameters — `temperature`, `maxOutputTokens`, etc.
- `tools` — tool definitions
- `toolChoice`
- `providerOptions`

**Response:**
- Generate endpoint: JSON `LanguageModelV3GenerateResult`
- Stream endpoint: SSE stream of `LanguageModelV3StreamPart` events

### 3. Three tool categories demonstrated

| Tool | Location | Description |
|------|----------|-------------|
| `setBackground` | Frontend only | Changes the page background color via DOM access |
| `calculator` | Frontend only | Math operations, runs in browser |
| `getServerInfo` | Backend only | Returns server hostname, uptime, Node version — requires server access |

**Frontend tools**: Have `execute` functions in the `ToolLoopAgent` definition. They run in the browser as part of the agent loop.

**Backend tools**: Defined with schema only in the agent (no `execute` fn). When the LLM calls them, `onToolCall` fires in the browser. The handler makes `fetch('/api/tools/:name')` to the server, gets the result, and calls `addToolOutput()`.

## File Structure

```
├── package.json             (root - pnpm workspace)
├── pnpm-workspace.yaml
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts         (Hono server entry)
│       ├── llm-proxy.ts     (POST /api/llm/* - forwards to Anthropic)
│       └── tools.ts         (POST /api/tools/* - server-side tool execution)
├── client/
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx           (Chat UI using useChat)
│       ├── proxy-model.ts    (ProxyLanguageModel - LanguageModelV3 impl)
│       ├── agent.ts          (ToolLoopAgent definition with all tools)
│       └── tools/
│           ├── frontend.ts   (setBackground, calculator)
│           └── shared.ts     (tool schemas shared between client/server)
└── shared/
    └── tool-schemas.ts       (shared Zod schemas for backend tools)
```

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Runtime | Node.js (server), Browser (client) |
| Package manager | pnpm with workspaces |
| Client framework | React 19 + Vite 7 |
| Server framework | Hono 4 on Node |
| AI SDK | `ai@6`, `@ai-sdk/react@3`, `@ai-sdk/anthropic` |
| Schema validation | Zod 4 (bundled with ai-sdk) |
| LLM Provider | Anthropic Claude |

## Implementation Steps

1. **Set up pnpm workspace** with `client/` and `server/` packages
2. **Build `ProxyLanguageModel`** — the `LanguageModelV3` that HTTP-proxies to the backend (modeled after `GatewayLanguageModel`)
3. **Build Hono server** with:
   - `/api/llm/generate` — receive options, forward to `@ai-sdk/anthropic`
   - `/api/llm/stream` — streaming version with SSE
   - `/api/tools/:name` — execute server tools
4. **Build the agent** — `ToolLoopAgent` with frontend tools (with `execute`) and backend tool schemas (without `execute`)
5. **Build React chat UI** — `useChat` + `DirectChatTransport` + `onToolCall` handler for backend tools
6. **Configure Vite proxy** to forward `/api/*` to Hono server in dev
7. **Wire everything together** and test

## Environment Variables

```bash
# Server (.env in server/)
ANTHROPIC_API_KEY=sk-ant-...
PORT=3001
```

## Development

```bash
# Install dependencies
pnpm install

# Start development servers (in parallel)
pnpm --filter server dev    # Hono server on :3001
pnpm --filter client dev    # Vite dev server on :5173

# Or run both with turbo/concurrently (optional)
pnpm dev
```

## Key Learnings

1. **`LanguageModelV3` interface** is the core abstraction — any object implementing `doGenerate()` and `doStream()` can be used as a model
2. **Wire protocol** is simple — the `LanguageModelV3CallOptions` object is the request body, and `LanguageModelV3GenerateResult` or stream of `LanguageModelV3StreamPart` is the response
3. **Tool execution location** is determined by whether the tool has an `execute` function:
   - With `execute`: runs in the agent's environment (browser in this case)
   - Without `execute`: requires manual handling via `onToolCall` callback
4. **`DirectChatTransport`** allows the agent to run in-process (in the browser) while still using HTTP to proxy the LLM calls
