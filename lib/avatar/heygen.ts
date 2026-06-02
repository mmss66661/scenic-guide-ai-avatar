const HEYGEN_API_BASE = "https://api.heygen.com";

function getProxyAgent(): { agent: unknown } | Record<string, never> {
  const proxyUrl = process.env.HEYGEN_PROXY_URL || process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  if (!proxyUrl) return {};

  try {
    const { HttpsProxyAgent } = require("https-proxy-agent") as {
      HttpsProxyAgent: new (url: string) => unknown;
    };
    return { agent: new HttpsProxyAgent(proxyUrl) };
  } catch {
    return {};
  }
}

type HeygenTokenResponse = {
  data?: {
    token: string;
  };
  code?: number;
  message?: string;
};

type HeygenSessionResponse = {
  code: number;
  message?: string;
  data?: {
    session_id: string;
    access_token: string;
    url: string;
    ice_servers?: Array<{
      urls: string;
      username?: string;
      credential?: string;
    }>;
    ice_servers2?: Array<{
      urls: string;
      username?: string;
      credential?: string;
    }>;
    sdp?: string;
  };
};

type HeygenTaskResponse = {
  code: number;
  message?: string;
  data?: {
    task_id: string;
    duration_ms?: number;
  };
};

export type HeygenSession = {
  sessionId: string;
  accessToken: string;
  iframeUrl: string;
  iceServers: Array<{
    urls: string;
    username?: string;
    credential?: string;
  }>;
  sdp: string | null;
};

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  const proxyConfig = getProxyAgent();

  try {
    const response = await fetch(url, {
      ...init,
      ...proxyConfig,
      signal: controller.signal,
    });
    return response;
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      throw new Error(`请求超时 (${timeoutMs / 1000}s)`);
    }
    const message = (err as Error).message || String(err);
    throw new Error(`网络请求失败: ${message}`);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function createAccessToken(apiKey: string): Promise<string> {
  const response = await fetchWithTimeout(
    `${HEYGEN_API_BASE}/v1/streaming.create_token`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
    },
    10000,
  );

  const rawText = await response.text();
  let payload: HeygenTokenResponse;

  try {
    payload = JSON.parse(rawText) as HeygenTokenResponse;
  } catch {
    throw new Error(
      `HeyGen token 创建返回非 JSON (HTTP ${response.status}): ${rawText.slice(0, 200)}`,
    );
  }

  if (!payload.data?.token) {
    throw new Error(
      `HeyGen token 创建失败: ${payload.message ?? "unknown"} (HTTP ${response.status})`,
    );
  }

  return payload.data.token;
}

export async function createHeygenSession(options: {
  avatarId: string;
  voiceId?: string;
  language?: string;
}): Promise<HeygenSession> {
  const apiKey = process.env.HEYGEN_API_KEY;
  const avatarId = options.avatarId || process.env.HEYGEN_AVATAR_ID;

  if (!apiKey) {
    throw new Error("HEYGEN_API_KEY is not configured");
  }

  if (!avatarId) {
    throw new Error("HEYGEN_AVATAR_ID is not configured");
  }

  const accessToken = await createAccessToken(apiKey);

  const body: Record<string, unknown> = {
    avatar_id: avatarId,
    quality: "high",
  };

  if (options.voiceId) {
    body.voice = {
      voice_id: options.voiceId,
    };
  }

  if (options.language) {
    body.language = options.language;
  }

  const response = await fetchWithTimeout(
    `${HEYGEN_API_BASE}/v1/streaming.new`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    },
    12000,
  );

  const rawText = await response.text();
  let payload: HeygenSessionResponse;

  try {
    payload = JSON.parse(rawText) as HeygenSessionResponse;
  } catch {
    throw new Error(
      `HeyGen 返回非 JSON 响应 (HTTP ${response.status}): ${rawText.slice(0, 200)}`,
    );
  }

  if (payload.code !== 100 || !payload.data) {
    throw new Error(
      `HeyGen 会话创建失败: ${payload.message ?? "unknown"} (code=${payload.code ?? response.status})`,
    );
  }

  const iceServers = payload.data.ice_servers2 ?? payload.data.ice_servers ?? [];

  return {
    sessionId: payload.data.session_id,
    accessToken: payload.data.access_token || accessToken,
    iframeUrl: payload.data.url,
    iceServers,
    sdp: payload.data.sdp ?? null,
  };
}

export async function sendHeygenText(
  sessionId: string,
  text: string,
  taskType: "talk" | "repeat" = "repeat",
): Promise<{ taskId: string; durationMs: number }> {
  const apiKey = process.env.HEYGEN_API_KEY;
  if (!apiKey) {
    throw new Error("HEYGEN_API_KEY is not configured");
  }

  const accessToken = await createAccessToken(apiKey);

  const response = await fetchWithTimeout(
    `${HEYGEN_API_BASE}/v1/streaming.task`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        session_id: sessionId,
        text,
        task_type: taskType,
      }),
    },
    12000,
  );

  const payload = (await response.json()) as HeygenTaskResponse;

  if (payload.code !== 100 || !payload.data) {
    throw new Error(
      `HeyGen task failed: ${payload.message ?? "unknown"} (code=${payload.code ?? response.status})`,
    );
  }

  return {
    taskId: payload.data.task_id,
    durationMs: payload.data.duration_ms ?? 0,
  };
}

export async function closeHeygenSession(sessionId: string): Promise<void> {
  const apiKey = process.env.HEYGEN_API_KEY;
  if (!apiKey) return;

  const accessToken = await createAccessToken(apiKey);

  await fetch(`${HEYGEN_API_BASE}/v1/streaming.stop`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ session_id: sessionId }),
  });
}

export function isHeygenConfigured(): boolean {
  return Boolean(process.env.HEYGEN_API_KEY && process.env.HEYGEN_AVATAR_ID);
}

type DiagnosticResult = {
  stage: string;
  success: boolean;
  detail: string;
  durationMs: number;
};

export async function runHeygenDiagnostics(): Promise<{
  results: DiagnosticResult[];
  passed: boolean;
}> {
  const results: DiagnosticResult[] = [];
  const apiKey = process.env.HEYGEN_API_KEY;
  const avatarId = process.env.HEYGEN_AVATAR_ID;

  if (!apiKey) {
    results.push({
      stage: "env-check",
      success: false,
      detail: "HEYGEN_API_KEY 未配置",
      durationMs: 0,
    });
    return { results, passed: false };
  }

  if (!avatarId) {
    results.push({
      stage: "env-check",
      success: false,
      detail: "HEYGEN_AVATAR_ID 未配置",
      durationMs: 0,
    });
    return { results, passed: false };
  }

  results.push({
    stage: "env-check",
    success: true,
    detail: `API Key (${apiKey.slice(0, 8)}...) + Avatar ID (${avatarId.slice(0, 8)}...)`,
    durationMs: 0,
  });

  // DNS resolve test
  let dnsStart = Date.now();
  try {
    const dnsCtrl = new AbortController();
    setTimeout(() => {
      dnsCtrl.abort();
    }, 5000);
    const proxyConfig = getProxyAgent();
    await fetch(`https://api.heygen.com`, {
      method: "HEAD",
      signal: dnsCtrl.signal,
      ...proxyConfig,
    });
    results.push({
      stage: "dns-tcp",
      success: true,
      detail: "api.heygen.com 可访问",
      durationMs: Date.now() - dnsStart,
    });
  } catch (err) {
    results.push({
      stage: "dns-tcp",
      success: false,
      detail: `无法连接 api.heygen.com: ${(err as Error).message.slice(0, 100)}`,
      durationMs: Date.now() - dnsStart,
    });
    return { results, passed: false };
  }

  // API auth test
  let authStart = Date.now();
  try {
    const authResp = await fetchWithTimeout(
      `${HEYGEN_API_BASE}/v2/avatars?limit=1`,
      {
        method: "GET",
        headers: { "X-Api-Key": apiKey },
      },
      8000,
    );

    if (authResp.ok) {
      results.push({
        stage: "api-auth",
        success: true,
        detail: `API Key 验证通过 (HTTP ${authResp.status})`,
        durationMs: Date.now() - authStart,
      });
    } else {
      const errBody = await authResp.text().catch(() => "");
      results.push({
        stage: "api-auth",
        success: false,
        detail: `API Key 验证失败 (HTTP ${authResp.status}): ${errBody.slice(0, 100)}`,
        durationMs: Date.now() - authStart,
      });
      return { results, passed: false };
    }
  } catch (err) {
    results.push({
      stage: "api-auth",
      success: false,
      detail: `API Key 验证异常: ${(err as Error).message.slice(0, 100)}`,
      durationMs: Date.now() - authStart,
    });
    return { results, passed: false };
  }

  // Token creation test
  let tokenStart = Date.now();
  let accessToken: string;
  try {
    accessToken = await createAccessToken(apiKey);
    results.push({
      stage: "token-creation",
      success: true,
      detail: `Token 创建成功 (${accessToken.slice(0, 12)}...)`,
      durationMs: Date.now() - tokenStart,
    });
  } catch (err) {
    results.push({
      stage: "token-creation",
      success: false,
      detail: `Token 创建失败: ${(err as Error).message.slice(0, 150)}`,
      durationMs: Date.now() - tokenStart,
    });
    return { results, passed: false };
  }

  // Streaming session test
  let sessStart = Date.now();
  try {
    const sessResp = await fetchWithTimeout(
      `${HEYGEN_API_BASE}/v1/streaming.new`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ avatar_id: avatarId, quality: "high" }),
      },
      12000,
    );

    const sessBody = await sessResp.text();
    const sessPayload: HeygenSessionResponse = JSON.parse(sessBody);

    if (sessPayload.code === 100 && sessPayload.data) {
      results.push({
        stage: "streaming-session",
        success: true,
        detail: `会话创建成功 (session: ${sessPayload.data.session_id.slice(0, 12)}...)`,
        durationMs: Date.now() - sessStart,
      });
    } else {
      results.push({
        stage: "streaming-session",
        success: false,
        detail: `会话创建失败 (code=${sessPayload.code ?? sessResp.status}): ${sessPayload.message ?? sessBody.slice(0, 200)}`,
        durationMs: Date.now() - sessStart,
      });
      return { results, passed: false };
    }
  } catch (err) {
    results.push({
      stage: "streaming-session",
      success: false,
      detail: `会话创建异常: ${(err as Error).message.slice(0, 200)}`,
      durationMs: Date.now() - sessStart,
    });
    return { results, passed: false };
  }

  return {
    results,
    passed: results.every((r) => r.success),
  };
}