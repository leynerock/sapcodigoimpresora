const assert = require('node:assert/strict');
const {
  buildEntityPath,
  escapeODataString,
  normalizeEntitySet,
  requireIdentifier,
} = require('../src/sapServiceLayer');

assert.equal(normalizeEntitySet('RSDATAPSJ'), 'U_RSDATAPSJ');
assert.equal(normalizeEntitySet('U_RSDATAPSJ'), 'U_RSDATAPSJ');
assert.equal(normalizeEntitySet('RSDATAPSJ', false), 'RSDATAPSJ');
assert.equal(escapeODataString("A'B"), "A''B");
assert.equal(buildEntityPath('U_RSDATAPSJ', 'Code', "A'B"), "/U_RSDATAPSJ('A''B')");
assert.equal(buildEntityPath('U_RSDATAPSJ', 'Name', 'X'), "/U_RSDATAPSJ?$filter=Name eq 'X'&$top=1");
assert.throws(() => requireIdentifier('Bad-Name', 'Campo'));

console.log('validation tests passed');
