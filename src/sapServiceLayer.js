const https = require('node:https');

const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function requireIdentifier(value, label) {
  const normalized = String(value || '').trim();
  if (!IDENTIFIER_PATTERN.test(normalized)) {
    throw new Error(`${label} inválido. Usa solo letras, números y guion bajo; no puede iniciar con número.`);
  }
  return normalized;
}

function normalizeEntitySet(tableName, prependUserTablePrefix = true) {
  const table = requireIdentifier(tableName, 'Tabla');
  if (prependUserTablePrefix && !table.startsWith('U_')) {
    return `U_${table}`;
  }
  return table;
}

function escapeODataString(value) {
  return String(value).replaceAll("'", "''");
}

function buildKeyPredicate(keyField, keyValue) {
  const safeKeyField = requireIdentifier(keyField, 'Campo llave');
  const escapedValue = escapeODataString(keyValue);
  return safeKeyField === 'Code' ? `('${escapedValue}')` : `?$filter=${safeKeyField} eq '${escapedValue}'&$top=1`;
}

function buildEntityPath(entitySet, keyField, keyValue) {
  const safeEntitySet = requireIdentifier(entitySet, 'Entidad/tabla');
  return `/${safeEntitySet}${buildKeyPredicate(keyField, keyValue)}`;
}

function createHttpsAgent() {
  const rejectUnauthorized = String(process.env.SAP_TLS_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'false';
  if (!rejectUnauthorized) {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  }
  return new https.Agent({ rejectUnauthorized });
}

class SapServiceLayerClient {
  constructor(options = {}) {
    this.baseUrl = String(options.baseUrl || process.env.SAP_SERVICE_LAYER_URL || '').replace(/\/$/, '');
    this.companyDb = options.companyDb || process.env.SAP_COMPANY_DB;
    this.username = options.username || process.env.SAP_USERNAME;
    this.password = options.password || process.env.SAP_PASSWORD;
    this.agent = options.agent || createHttpsAgent();
    this.cookies = '';
    this.sessionId = '';
    this.routeId = '';
  }

  assertConfigured() {
    const missing = [];
    if (!this.baseUrl) missing.push('SAP_SERVICE_LAYER_URL');
    if (!this.companyDb) missing.push('SAP_COMPANY_DB');
    if (!this.username) missing.push('SAP_USERNAME');
    if (!this.password) missing.push('SAP_PASSWORD');
    if (missing.length) {
      throw new Error(`Faltan variables de ambiente: ${missing.join(', ')}`);
    }
  }

  async login() {
    this.assertConfigured();
    const response = await this.request('/Login', {
      method: 'POST',
      skipAuth: true,
      body: {
        CompanyDB: this.companyDb,
        UserName: this.username,
        Password: this.password,
      },
    });

    const setCookie = response.headers.getSetCookie ? response.headers.getSetCookie() : response.headers.get('set-cookie');
    const cookies = Array.isArray(setCookie) ? setCookie : String(setCookie || '').split(/,(?=\s*\w+=)/);
    this.cookies = cookies
      .map((cookie) => cookie.split(';')[0])
      .filter(Boolean)
      .join('; ');
    this.sessionId = response.data.SessionId || '';
    this.routeId = cookies.find((cookie) => cookie.startsWith('ROUTEID=')) || '';
    return response.data;
  }

  async ensureSession() {
    if (!this.cookies) {
      await this.login();
    }
  }

  async request(path, options = {}) {
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };

    if (!options.skipAuth) {
      await this.ensureSession();
      headers.Cookie = this.cookies;
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      agent: this.agent,
    });

    const text = await response.text();
    const data = text ? JSON.parse(text) : {};

    if (response.status === 401 && !options.skipAuth && !options.retried) {
      this.cookies = '';
      await this.login();
      return this.request(path, { ...options, retried: true });
    }

    if (!response.ok) {
      const sapMessage = data?.error?.message?.value || data?.error?.message || text || response.statusText;
      const error = new Error(`SAP Service Layer respondió ${response.status}: ${sapMessage}`);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return { status: response.status, data, headers: response.headers };
  }

  async getByKey({ entitySet, keyField = 'Code', keyValue }) {
    const path = buildEntityPath(entitySet, keyField, keyValue);
    const response = await this.request(path);
    if (keyField === 'Code') {
      return response.data;
    }
    return response.data.value?.[0] || null;
  }

  async updateField({ entitySet, keyField = 'Code', keyValue, fieldName, newValue }) {
    const safeField = requireIdentifier(fieldName, 'Campo a modificar');
    const current = await this.getByKey({ entitySet, keyField, keyValue });
    if (!current) {
      throw new Error(`No se encontró registro en ${entitySet} con ${keyField}=${keyValue}`);
    }

    const effectiveCode = current.Code || keyValue;
    const path = buildEntityPath(entitySet, 'Code', effectiveCode);
    await this.request(path, {
      method: 'PATCH',
      body: { [safeField]: newValue },
    });

    const updated = await this.getByKey({ entitySet, keyField: 'Code', keyValue: effectiveCode });
    return {
      before: current,
      after: updated,
      oldValue: current[safeField] ?? null,
      newValue: updated?.[safeField] ?? newValue,
      effectiveCode,
    };
  }
}

module.exports = {
  SapServiceLayerClient,
  buildEntityPath,
  buildKeyPredicate,
  escapeODataString,
  normalizeEntitySet,
  requireIdentifier,
};
