const $ = (id) => document.getElementById(id);

const fields = {
  table: $('table'),
  prependPrefix: $('prependPrefix'),
  keyField: $('keyField'),
  keyValue: $('keyValue'),
  fieldName: $('fieldName'),
  oldValue: $('oldValue'),
  newValue: $('newValue'),
  requestedBy: $('requestedBy'),
  reason: $('reason'),
};

function payload() {
  return {
    table: fields.table.value.trim(),
    prependUserTablePrefix: fields.prependPrefix.checked,
    keyField: fields.keyField.value.trim(),
    keyValue: fields.keyValue.value.trim(),
    fieldName: fields.fieldName.value.trim(),
  };
}

function showOutput(value) {
  $('output').textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Error inesperado');
  return data;
}

async function withButton(button, action) {
  button.disabled = true;
  try {
    await action();
  } catch (error) {
    showOutput({ error: error.message });
  } finally {
    button.disabled = false;
  }
}

async function queryRecord() {
  const params = new URLSearchParams(payload());
  params.set('prependUserTablePrefix', String(fields.prependPrefix.checked));
  const result = await api(`/api/record?${params.toString()}`);
  const fieldName = fields.fieldName.value.trim();
  fields.oldValue.value = result.record?.[fieldName] ?? '';
  fields.newValue.value = result.record?.[fieldName] ?? '';
  showOutput(result);
}

async function updateField() {
  const result = await api('/api/field', {
    method: 'PATCH',
    body: JSON.stringify({
      ...payload(),
      newValue: fields.newValue.value,
      requestedBy: fields.requestedBy.value.trim(),
      reason: fields.reason.value.trim(),
    }),
  });
  fields.oldValue.value = result.newValue ?? '';
  showOutput(result);
  await loadAudit();
}

async function loadAudit() {
  const result = await api('/api/audit?limit=20');
  const container = $('auditList');
  if (!result.value.length) {
    container.innerHTML = '<p class="audit-meta">Todavía no hay cambios auditados.</p>';
    return;
  }

  container.innerHTML = result.value.map((item) => `
    <article class="audit-item">
      <strong>${item.fieldName}</strong>: ${escapeHtml(item.oldValue)} → ${escapeHtml(item.newValue)}
      <div class="audit-meta">
        ${item.timestamp} · ${item.entitySet} · ${item.keyField}=${escapeHtml(item.keyValue)} · ${escapeHtml(item.requestedBy)}
      </div>
      ${item.reason ? `<div class="audit-meta">Motivo: ${escapeHtml(item.reason)}</div>` : ''}
    </article>
  `).join('');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

$('queryButton').addEventListener('click', () => withButton($('queryButton'), queryRecord));
$('updateButton').addEventListener('click', () => withButton($('updateButton'), updateField));
$('refreshAuditButton').addEventListener('click', () => withButton($('refreshAuditButton'), loadAudit));

loadAudit().catch((error) => showOutput({ error: error.message }));
