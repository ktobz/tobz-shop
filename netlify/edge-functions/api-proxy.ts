// Netlify Edge proxy: keeps the storefront and API on the same origin.
// Set API_ORIGIN in Netlify → Site configuration → Environment variables,
// e.g. API_ORIGIN=https://tobzshop-api.onrender.com
// The backend keeps its /api/* routes; this function forwards cookies/headers.

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });

export default async (request: Request): Promise<Response> => {
  const origin =
    (globalThis as any).Netlify?.env?.get?.('API_ORIGIN') ??
    (globalThis as any).Deno?.env?.get?.('API_ORIGIN');

  if (!origin) {
    return json(
      {
        success: false,
        error: {
          code: 'API_ORIGIN_MISSING',
          message:
            'Set API_ORIGIN in Netlify environment variables to the deployed backend URL.',
        },
      },
      503,
    );
  }

  const incoming = new URL(request.url);
  const target = new URL(
    `${incoming.pathname}${incoming.search}`,
    origin.replace(/\/$/, ''),
  );

  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.delete('content-length');

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: 'manual',
  };
  if (!['GET', 'HEAD'].includes(request.method)) {
    init.body = await request.arrayBuffer();
  }

  let response: Response;
  try {
    response = await fetch(target, init);
  } catch (error) {
    return json(
      {
        success: false,
        error: {
          code: 'API_UNREACHABLE',
          message: `The backend could not be reached: ${(error as Error).message}`,
        },
      },
      502,
    );
  }

  const output = new Headers(response.headers);
  output.delete('content-encoding');
  output.delete('transfer-encoding');
  output.delete('content-length');

  const cookies = (response.headers as any).getSetCookie?.() ?? [];
  if (cookies.length) {
    output.delete('set-cookie');
    for (const cookie of cookies) output.append('set-cookie', cookie);
  }
  output.set('cache-control', 'no-store');

  return new Response(response.body, { status: response.status, headers: output });
};

export const config = { path: '/api/*' };
