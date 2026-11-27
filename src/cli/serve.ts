import http from 'node:http';
import { redactSecrets } from '../observability/redact.js';
import { Router } from '../router.js';
import { ChatCompletionCreateParams, ChatCompletionResponse, ChatMessage } from '../types.js';

const DEFAULT_MODELS = ['openai/gpt-5-mini', 'anthropic/claude-sonnet-5-5', 'ollama/llama3.3'];

function json(res: http.ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

async function readBody(req: http.IncomingMessage, redact: boolean): Promise<any> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 10 * 1024 * 1024) throw new Error('Request body exceeds 10 MiB limit');
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return JSON.parse(redact ? redactSecrets(raw) : raw);
}

function asChatRequest(body: any): ChatCompletionCreateParams {
  return {
    ...body,
    messages: Array.isArray(body.messages) ? body.messages : []
  };
}

function asAnthropicRequest(body: any): ChatCompletionCreateParams {
  const messages: ChatMessage[] = [];
  if (typeof body.system === 'string') messages.push({ role: 'system', content: body.system });
  for (const message of Array.isArray(body.messages) ? body.messages : []) {
    const blocks = Array.isArray(message.content) ? message.content : [{ type: 'text', text: String(message.content ?? '') }];
    const text = blocks
      .filter((block: any) => block.type === 'text')
      .map((block: any) => block.text)
      .join('\n');
    messages.push({ role: message.role === 'assistant' ? 'assistant' : 'user', content: text });
  }
  return {
    messages,
    model: body.model,
    max_tokens: body.max_tokens,
    temperature: body.temperature,
    top_p: body.top_p,
    stream: body.stream,
    tools: Array.isArray(body.tools)
      ? body.tools.map((tool: any) => ({
          type: 'function',
          function: { name: tool.name, description: tool.description, parameters: tool.input_schema }
        }))
      : undefined
  };
}

function anthropicResponse(response: ChatCompletionResponse): Record<string, unknown> {
  const choice = response.choices[0];
  const content: Array<Record<string, unknown>> = [];
  if (choice?.message.content) content.push({ type: 'text', text: choice.message.content });
  for (const tool of choice?.message.tool_calls ?? []) {
    let input: unknown = {};
    try { input = JSON.parse(tool.function.arguments); } catch { input = { _raw: tool.function.arguments }; }
    content.push({ type: 'tool_use', id: tool.id, name: tool.function.name, input });
  }
  return {
    id: response.id,
    type: 'message',
    role: 'assistant',
    model: response.model,
    content,
    stop_reason: choice?.finish_reason === 'tool_calls' ? 'tool_use' : choice?.finish_reason ?? 'end_turn',
    stop_sequence: null,
    usage: {
      input_tokens: response.usage?.prompt_tokens ?? 0,
      output_tokens: response.usage?.completion_tokens ?? 0
    }
  };
}

async function writeOpenAIStream(res: http.ServerResponse, stream: AsyncGenerator<any, void, unknown>): Promise<void> {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  for await (const chunk of stream) res.write(`data: ${JSON.stringify(chunk)}\n\n`);
  res.end('data: [DONE]\n\n');
}

async function writeAnthropicStream(res: http.ServerResponse, stream: AsyncGenerator<any, void, unknown>): Promise<void> {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  let started = false;
  for await (const chunk of stream) {
    if (!started) {
      started = true;
      res.write(`event: message_start\ndata: ${JSON.stringify({ type: 'message_start', message: { id: chunk.id, type: 'message', role: 'assistant', content: [], model: chunk.model } })}\n\n`);
      res.write(`event: content_block_start\ndata: ${JSON.stringify({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })}\n\n`);
    }
    const text = chunk.choices?.[0]?.delta?.content;
    if (text) res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })}\n\n`);
  }
  res.write(`event: content_block_stop\ndata: ${JSON.stringify({ type: 'content_block_stop', index: 0 })}\n\n`);
  res.write(`event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`);
  res.end();
}

export function startServer(options: { port?: number; host?: string; redact?: boolean; models?: string[] } = {}): http.Server {
  const models = options.models ?? (process.env.LLMROUTER_MODELS?.split(',').map(s => s.trim()).filter(Boolean) || DEFAULT_MODELS);
  const router = new Router({ models, strategy: 'balanced' });
  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/health') return json(res, 200, { ok: true });
      if (req.method === 'GET' && req.url === '/v1/models') return json(res, 200, { object: 'list', data: models.map(id => ({ id, object: 'model', owned_by: 'llmrouter' })) });
      if (req.method !== 'POST' || !['/v1/chat/completions', '/v1/messages'].includes(req.url ?? '')) return json(res, 404, { error: { message: 'Not found', type: 'invalid_request_error' } });

      const anthropic = req.url === '/v1/messages';
      const body = await readBody(req, Boolean(options.redact));
      const params = anthropic ? asAnthropicRequest(body) : asChatRequest(body);
      const selected = typeof body.model === 'string' && body.model && body.model !== 'auto'
        ? [body.model.includes('/') ? body.model : `${anthropic ? 'anthropic' : 'openai'}/${body.model}`]
        : undefined;
      const result = await router.chat.completions.create(params, { models: selected });
      if (body.stream) {
        if (anthropic) await writeAnthropicStream(res, result as AsyncGenerator<any, void, unknown>);
        else await writeOpenAIStream(res, result as AsyncGenerator<any, void, unknown>);
      } else {
        const response = result as ChatCompletionResponse;
        json(res, 200, anthropic ? anthropicResponse(response) : response);
      }
    } catch (error) {
      json(res, 502, { error: { message: error instanceof Error ? error.message : 'Gateway request failed', type: 'llmrouter_error' } });
    }
  });
  server.listen(options.port ?? 4040, options.host ?? '127.0.0.1', () => {
    console.log(`LLMRouter gateway listening on http://${options.host ?? '127.0.0.1'}:${options.port ?? 4040}`);
    console.log(`Configured targets: ${models.join(', ')}`);
  });
  return server;
}
