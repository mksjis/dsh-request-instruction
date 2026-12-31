// dsh-request-instruction — host half.
//
// Keeps one optional fixed instruction per Session, persisted in the profile's
// storage domain. Enabled instructions are registered as required runtime
// context on each Agent and wrapped in 【固定指令】 delimiters. Runtime context
// is delivered to the model as hidden prompt context, so it does not appear in
// the conversation UI and is not a system-role prompt section.
//
// A legacy system-prompt section stays registered as an empty string. This
// actively clears instructions committed by older versions after an upgrade
// without relying on registration disposal, whose retirement only takes effect
// at a later assembly. The registration is disposed only when the Agent or
// plugin goes away.
//
// The browser half reads/writes the setting through the authenticated
// same-origin route registered below.

export const name = 'request-instruction';
export const inject = ['storageDomain', 'webServer', 'agents', 'systemPrompt'];

const SECTION_NAME = 'request-instruction:fixed';
// After every shipped section (the last built-in is deployment persona suffix
// at 10200), so the instruction lands at the end of the system prompt.
const SECTION_ORDER = 20000;
const ROUTE_PATH = '/dsh-request-instruction/state';
const MAX_TEXT = 20000;
const MAX_BODY_BYTES = 256 * 1024;
const INSTRUCTION_HEADER = '【固定指令】\n以下是本会话持续适用的固定指令，用于约束每次回复的方式与边界。它不是本轮的新任务，无需复述或确认；请在本次及后续回复中始终遵守。若与本轮用户明确的新要求冲突，以本轮要求为准，但本固定指令中明确禁止的事项除外。\n\n';
const INSTRUCTION_FOOTER = '\n\n【固定指令】';
const CONTEXT_ORDER = 1000;

function wrapFixedInstruction(text) {
  return `${INSTRUCTION_HEADER}${text.trim()}${INSTRUCTION_FOOTER}`;
}

function parseRecord(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const { enabled, text, updatedAt } = value;
  if (typeof enabled !== 'boolean' || typeof text !== 'string') return null;
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return null;
  return { enabled, text, updatedAt };
}

const recordSchema = {
  safeParse(value) {
    const data = parseRecord(value);
    return data === null
      ? { success: false, error: new Error('invalid request-instruction record') }
      : { success: true, data };
  },
  parse(value) {
    const result = this.safeParse(value);
    if (!result.success) throw result.error;
    return result.data;
  },
};

const DOMAIN_SPEC = {
  name: 'request_instruction',
  version: 1,
  tables: {
    instructions: { valueSchema: recordSchema },
  },
};

function validSessionId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 200;
}

function sendJson(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  response.end(body);
}

function sameHostOrigin(request) {
  const origin = request.headers.origin;
  if (origin === undefined) return true;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error('request body too large');
      error.code = 'body_too_large';
      throw error;
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (text.trim() === '') {
    const error = new Error('empty request body');
    error.code = 'body_empty';
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch {
    const error = new Error('invalid JSON body');
    error.code = 'body_invalid';
    throw error;
  }
}

export async function apply(ctx) {
  const domain = await ctx.storageDomain.open(DOMAIN_SPEC);
  const table = domain.table('instructions');
  const attached = new Map(); // sessionId -> { agent, dispose }
  const conversationRoots = new Map(); // sessionId -> root conversation sessionId

  function resolveConversationRoot(sessionId) {
    const visited = new Set();
    let current = sessionId;
    while (!visited.has(current)) {
      visited.add(current);
      const known = conversationRoots.get(current);
      if (known !== undefined) {
        current = known;
        break;
      }
      const agent = ctx.agents.get(current);
      const header = agent?.session?.header;
      if (header === undefined || header.origin !== 'subagent') break;
      if (header.parentSession === undefined) break;
      current = header.parentSession;
    }
    return current;
  }

  function detach(sessionId, agent) {
    const current = attached.get(sessionId);
    if (current === undefined || (agent !== undefined && current.agent !== agent)) return;
    attached.delete(sessionId);
    try {
      current.dispose();
    } catch (error) {
      ctx.logger.warn(`[request-instruction] failed to dispose prompt section: ${String(error)}`);
    }
  }

  function sync(agent) {
    const current = attached.get(agent.id);
    if (current !== undefined && current.agent === agent) return;
    if (current !== undefined) detach(agent.id);
    const rootSessionId = resolveConversationRoot(agent.id);
    conversationRoots.set(agent.id, rootSessionId);

    const disposeSection = agent.ctx.effect(
      () =>
        agent.ctx.systemPrompt.section({
          name: SECTION_NAME,
          order: SECTION_ORDER,
          interpolate: false,
          replacement: 'The fixed instruction for this session is no longer part of the system prompt. It is now attached to each user prompt inside the 【固定指令】 markers; follow only the version in the current user prompt.',
          retirement: 'The fixed instruction for this session no longer applies.',
          text: () => '',
        }),
      'request-instruction: retire legacy system-prompt section',
    );
    let disposeContext;
    try {
      disposeContext = agent.ctx.systemPrompt.context({
        name: 'request-instruction:fixed',
        order: CONTEXT_ORDER,
        interpolate: false,
        required: true,
        text: () => {
          const latest = table.get(rootSessionId);
          if (latest === undefined || !latest.enabled) return '';
          const text = latest.text.trim();
          return text.length === 0 ? '' : wrapFixedInstruction(text);
        },
      });
    } catch (error) {
      disposeSection();
      throw error;
    }
    const dispose = () => {
      try {
        disposeContext();
      } finally {
        disposeSection();
      }
    };
    attached.set(agent.id, { agent, dispose });
  }

  // New and resumed Agents.
  ctx.effect(
    () =>
      ctx.on('agent/created', ({ agent }) => {
        try {
          sync(agent);
        } catch (error) {
          ctx.logger.warn(`[request-instruction] failed to attach to agent: ${String(error)}`);
        }
      }),
    'request-instruction: agent created',
  );
  ctx.effect(
    () =>
      ctx.on('agent/disposed', ({ agent }) => {
        const current = attached.get(agent.id);
        if (current !== undefined && current.agent === agent) attached.delete(agent.id);
      }),
    'request-instruction: agent disposed',
  );

  // Agents that already existed before this plugin was applied/reloaded.
  for (const agent of ctx.agents.list()) {
    try {
      sync(agent);
    } catch (error) {
      ctx.logger.warn(`[request-instruction] failed to attach to existing agent: ${String(error)}`);
    }
  }

  // Tear down all sections on plugin unload, then release the storage handle.
  ctx.effect(
    () => async () => {
      for (const [sessionId, current] of [...attached.entries()]) {
        attached.delete(sessionId);
        try {
          current.dispose();
        } catch (error) {
          ctx.logger.warn(`[request-instruction] failed to dispose prompt section: ${String(error)}`);
        }
      }
      await domain.close().catch((error) => {
        ctx.logger.warn(`[request-instruction] failed to close storage domain: ${String(error)}`);
      });
    },
    'request-instruction: storage domain',
  );

  // Browser-facing read/write route (webserver routes require auth by default).
  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: ROUTE_PATH,
        handler: async (request, response) => {
          try {
            if (request.method === 'GET') {
              const url = new URL(request.url ?? '/', 'http://127.0.0.1');
              const sessionId = url.searchParams.get('sessionId') ?? '';
              if (!validSessionId(sessionId)) {
                sendJson(response, 400, { error: 'invalid_session', message: 'invalid sessionId' });
                return;
              }
              const rootSessionId = resolveConversationRoot(sessionId);
              const record = table.get(rootSessionId);
              sendJson(response, 200, {
                enabled: record?.enabled === true,
                text: record?.text ?? '',
                updatedAt: record?.updatedAt ?? 0,
                rootSessionId,
                inherited: rootSessionId !== sessionId,
              });
              return;
            }

            if (request.method !== 'POST') {
              response.writeHead(405, { allow: 'GET, POST' });
              response.end();
              return;
            }
            if (!sameHostOrigin(request)) {
              sendJson(response, 403, { error: 'untrusted_origin', message: 'untrusted origin' });
              return;
            }
            const contentType = String(request.headers['content-type'] ?? '');
            if (!contentType.toLowerCase().startsWith('application/json')) {
              sendJson(response, 415, { error: 'unsupported_media_type', message: 'use application/json' });
              return;
            }

            const body = await readJsonBody(request);
            if (body === null || typeof body !== 'object' || Array.isArray(body)) {
              sendJson(response, 400, { error: 'invalid_body', message: 'body must be an object' });
              return;
            }
            const sessionId = body.sessionId;
            if (!validSessionId(sessionId)) {
              sendJson(response, 400, { error: 'invalid_session', message: 'invalid sessionId' });
              return;
            }
            if (typeof body.enabled !== 'boolean' || typeof body.text !== 'string') {
              sendJson(response, 400, { error: 'invalid_body', message: 'enabled must be boolean and text must be string' });
              return;
            }
            const text = body.text.trim();
            if (text.length > MAX_TEXT) {
              sendJson(response, 400, { error: 'text_too_long', message: `text exceeds ${MAX_TEXT} characters` });
              return;
            }
            if (body.enabled && text.length === 0) {
              sendJson(response, 400, { error: 'empty_text', message: 'cannot enable an empty instruction' });
              return;
            }

            const rootSessionId = resolveConversationRoot(sessionId);
            const record = { enabled: body.enabled, text, updatedAt: Date.now() };
            await table.put(rootSessionId, record);
            const agent = ctx.agents.get(rootSessionId);
            if (agent !== undefined) {
              try {
                sync(agent);
              } catch (error) {
                ctx.logger.warn(`[request-instruction] failed to sync agent after save: ${String(error)}`);
              }
            }
            sendJson(response, 200, {
              ...record,
              rootSessionId,
              inherited: rootSessionId !== sessionId,
            });
          } catch (error) {
            if (error?.code === 'body_too_large') {
              sendJson(response, 413, { error: 'body_too_large', message: 'request body too large' });
              return;
            }
            if (error?.code === 'body_empty' || error?.code === 'body_invalid') {
              sendJson(response, 400, { error: error.code, message: error.message });
              return;
            }
            ctx.logger.warn(`[request-instruction] route failed: ${String(error)}`);
            if (!response.headersSent) {
              sendJson(response, 500, { error: 'internal_error', message: 'failed to update instruction' });
            } else {
              response.end();
            }
          }
        },
      }),
    'request-instruction: state route',
  );
}
