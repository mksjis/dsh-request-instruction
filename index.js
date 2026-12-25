// dsh-request-instruction — host half.
//
// Keeps one optional fixed instruction per Session, persisted in the profile's
// storage domain, and registers one system-prompt section per live Agent.
// The section stays registered (returning an empty string while disabled or
// absent) so that turning an instruction off writes a real system-prompt
// update on the next assembly instead of relying on registration disposal,
// which would leave a previously committed instruction in force after a
// restart. The registration is disposed only when the Agent or plugin goes
// away.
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

    const dispose = agent.ctx.effect(
      () =>
        agent.ctx.systemPrompt.section({
          name: SECTION_NAME,
          order: SECTION_ORDER,
          interpolate: false,
          replacement: 'The fixed instruction for this session has changed or been turned off. Only the latest instruction below (if any) applies.',
          retirement: 'The fixed instruction for this session no longer applies.',
          text: () => {
            const latest = table.get(agent.id);
            if (latest === undefined || !latest.enabled) return '';
            return latest.text.trim();
          },
        }),
      'request-instruction: fixed instruction',
    );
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
              if (ctx.agents.get(sessionId) === undefined) {
                sendJson(response, 404, { error: 'unknown_session', message: 'unknown session' });
                return;
              }
              const record = table.get(sessionId);
              sendJson(response, 200, {
                enabled: record?.enabled === true,
                text: record?.text ?? '',
                updatedAt: record?.updatedAt ?? 0,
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
            if (ctx.agents.get(sessionId) === undefined) {
              sendJson(response, 404, { error: 'unknown_session', message: 'unknown session' });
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

            const record = { enabled: body.enabled, text, updatedAt: Date.now() };
            await table.put(sessionId, record);
            const agent = ctx.agents.get(sessionId);
            if (agent !== undefined) {
              try {
                sync(agent);
              } catch (error) {
                ctx.logger.warn(`[request-instruction] failed to sync agent after save: ${String(error)}`);
              }
            }
            sendJson(response, 200, record);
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
