const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { AuditLog } = require('./auditLog');
const { SapServiceLayerClient, normalizeEntitySet, requireIdentifier } = require('./sapServiceLayer');

loadDotEnv();

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(process.cwd(), 'public');
const auditLog = new AuditLog(process.env.AUDIT_LOG_PATH);
const sapClient = new SapServiceLayerClient();

function loadDotEnv() {
  const envPath = path.join(process.cwd(), '.env');
  try {
    const content = require('node:fs').readFileSync(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const separator = trimmed.indexOf('=');
      if (separator === -1) continue;
      const key = trimmed.slice(0, separator).trim();
      const value = trimmed.slice(separator + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[key]) process.env[key] = value;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload, null, 2));
}

function sendError(res, error) {
  const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 500;
  sendJson(res, status, {
    error: error.message,
    details: error.data || undefined,
  });
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function parseQuery(req) {
  const parsed = new URL(req.url, `http://${req.headers.host}`);
  return parsed;
}

function normalizeRequestTarget(input) {
  const table = input.table || input.entitySet || 'RSDATAPSJ';
  const prependPrefix = input.prependUserTablePrefix !== false;
  return {
    entitySet: normalizeEntitySet(table, prependPrefix),
    fieldName: requireIdentifier(input.fieldName || 'U_rslote', 'Campo a modificar'),
    keyField: requireIdentifier(input.keyField || 'Code', 'Campo llave'),
    keyValue: String(input.keyValue || '').trim(),
  };
}

async function handleApi(req, res) {
  const url = parseQuery(req);

  if (req.method === 'GET' && url.pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      configured: Boolean(process.env.SAP_SERVICE_LAYER_URL && process.env.SAP_COMPANY_DB && process.env.SAP_USERNAME && process.env.SAP_PASSWORD),
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/login') {
    const login = await sapClient.login();
    sendJson(res, 200, { ok: true, sessionTimeout: login.SessionTimeout, version: login.Version });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/audit') {
    const limit = Number(url.searchParams.get('limit') || 100);
    sendJson(res, 200, { value: await auditLog.list(limit) });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/record') {
    const target = normalizeRequestTarget({
      table: url.searchParams.get('table'),
      keyField: url.searchParams.get('keyField'),
      keyValue: url.searchParams.get('keyValue'),
      fieldName: url.searchParams.get('fieldName'),
      prependUserTablePrefix: url.searchParams.get('prependUserTablePrefix') !== 'false',
    });

    if (!target.keyValue) {
      sendJson(res, 400, { error: 'keyValue es obligatorio.' });
      return;
    }

    const record = await sapClient.getByKey(target);
    sendJson(res, 200, { entitySet: target.entitySet, record });
    return;
  }

  if (req.method === 'PATCH' && url.pathname === '/api/field') {
    const body = await readJson(req);
    const target = normalizeRequestTarget(body);
    const requestedBy = String(body.requestedBy || '').trim() || 'usuario-local';
    const reason = String(body.reason || '').trim();

    if (!target.keyValue) {
      sendJson(res, 400, { error: 'keyValue es obligatorio.' });
      return;
    }

    if (!Object.prototype.hasOwnProperty.call(body, 'newValue')) {
      sendJson(res, 400, { error: 'newValue es obligatorio.' });
      return;
    }

    const result = await sapClient.updateField({ ...target, newValue: body.newValue });
    const audit = await auditLog.append({
      action: 'UPDATE_FIELD',
      requestedBy,
      reason,
      table: body.table || body.entitySet || 'RSDATAPSJ',
      entitySet: target.entitySet,
      keyField: target.keyField,
      keyValue: target.keyValue,
      effectiveCode: result.effectiveCode,
      fieldName: target.fieldName,
      oldValue: result.oldValue,
      newValue: result.newValue,
      status: 'SUCCESS',
    });

    sendJson(res, 200, {
      ok: true,
      audit,
      oldValue: result.oldValue,
      newValue: result.newValue,
      record: result.after,
    });
    return;
  }

  sendJson(res, 404, { error: 'Ruta API no encontrada.' });
}

async function serveStatic(req, res) {
  const url = parseQuery(req);
  const requestedPath = url.pathname === '/' ? '/index.html' : url.pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requestedPath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Acceso denegado.' });
    return;
  }

  const contentTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
  };

  try {
    const content = await fs.readFile(filePath);
    res.writeHead(200, { 'Content-Type': contentTypes[path.extname(filePath)] || 'application/octet-stream' });
    res.end(content);
  } catch (error) {
    if (error.code === 'ENOENT') {
      sendJson(res, 404, { error: 'Archivo no encontrado.' });
      return;
    }
    throw error;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/api/')) {
      await handleApi(req, res);
      return;
    }
    await serveStatic(req, res);
  } catch (error) {
    sendError(res, error);
  }
});

server.listen(PORT, () => {
  console.log(`SAP Código Impresora listo en http://localhost:${PORT}`);
});
