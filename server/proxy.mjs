import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv() {
  const values = {};
  const envPath = path.join(root, '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
      if (match) values[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
  return { ...values, ...process.env };
}

const env = loadEnv();
const API_KEY = env.VISION_API_KEY || '';
const API_URL = env.VISION_API_URL || 'https://api.deepseek.com/chat/completions';
const MODEL = env.VISION_MODEL || 'deepseek-flash';
const PORT = Number(env.PORT || env.PROXY_PORT || 8787);
const HOST = env.HOST || '0.0.0.0';
const ACCESS_TOKEN = env.PROXY_ACCESS_TOKEN || '';
const ALLOWED_ORIGINS = (env.ALLOWED_ORIGINS || '').split(',').map((item) => item.trim()).filter(Boolean);
const MAX_BODY_BYTES = 8 * 1024 * 1024;

const SYSTEM_PROMPT = `你是咖啡豆袋识别助手。仔细看这张豆袋照片，尽量提取以下字段，只输出 JSON，不要任何其他文字。
字段：name(豆名), country(国家), process(处理法), region(区域), estate(庄园/处理站), roaster(烘焙商), roastDate(烘焙日期 YYYY-MM-DD), roastLevel(烘焙度), variety(豆种), altitude(海拔), flavor(风味描述，如花香、柑橘、巧克力等，多个用逗号分隔)。
不要编造。读不到的字段输出空字符串。示例：{"name":"","country":"","process":"","region":"","estate":"","roaster":"","roastDate":"","roastLevel":"","variety":"","altitude":"","flavor":""}`;

function send(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.length > 0 && !ALLOWED_ORIGINS.includes(origin)) {
    send(res, 403, { error: '该网站不在识别服务允许列表中' });
    return;
  }
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS.length > 0 ? origin || ALLOWED_ORIGINS[0] : '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Coffee-Log-Key');
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method === 'GET' && req.url === '/health') {
    send(res, 200, { ok: true });
    return;
  }
  if (req.method !== 'POST' || req.url !== '/recognize') {
    send(res, 404, { error: 'not found' });
    return;
  }
  if (ACCESS_TOKEN && req.headers['x-coffee-log-key'] !== ACCESS_TOKEN) {
    send(res, 401, { error: '识别服务访问口令不正确' });
    return;
  }
  if (!API_KEY || API_KEY.startsWith('请')) {
    send(res, 503, { error: '识别服务尚未配置 VISION_API_KEY' });
    return;
  }

  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        send(res, 413, { error: '照片数据超过 8MB，请压缩后重试' });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    }
    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      send(res, 400, { error: '请求体不是合法 JSON' });
      return;
    }
    const image = body.image;
    if (typeof image !== 'string' || !/^data:image\/[a-z0-9.+-]+;base64,/i.test(image)) {
      send(res, 400, { error: '缺少有效的 image（图片 data URL）' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 40000);
    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: [
              { type: 'text', text: '请识别这张咖啡豆袋照片。' },
              { type: 'image_url', image_url: { url: image } },
            ] },
          ],
          max_tokens: 2000,
          temperature: 0.1,
          thinking: { type: 'disabled' },
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error?.message || `上游返回 ${response.status}`);
      const content = result?.choices?.[0]?.message?.content ?? '';
      const parsed = JSON.parse(content.replace(/```json|```/g, '').trim());
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('识别结果不是 JSON 对象');
      send(res, 200, { fields: parsed });
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    const message = error instanceof Error && error.name === 'AbortError'
      ? '上游识别超时，请重试'
      : `识别失败：${error instanceof Error ? error.message : String(error)}`;
    if (!res.headersSent) send(res, 502, { error: message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`视觉识别代理已启动：http://${HOST}:${PORT}`);
  console.log(`模型：${MODEL} · key ${API_KEY ? '已配置' : '未配置'} · 访问口令 ${ACCESS_TOKEN ? '已启用' : '未启用'}`);
});
