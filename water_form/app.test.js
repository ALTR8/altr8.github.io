const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, 'app.js'), 'utf8');
const crypto = require('node:crypto').webcrypto;
const context = { window: { crypto }, console, URL, crypto };
vm.runInNewContext(source, context);
const utils = context.window.WaterFormUtils;

assert.equal(utils.normalizeText('  hello\n\tworld  ', 20), 'hello world');
assert.equal(utils.normalizeText('x'.repeat(5), 3), 'xxx');
assert.equal(utils.validateImage({ type: 'image/jpeg', size: 3 * 1024 * 1024 }), null);
assert.match(utils.validateImage({ type: 'application/pdf', size: 10 }), /JPG, PNG, WEBP, or GIF/);
assert.match(utils.validateImage({ type: 'image/png', size: 3 * 1024 * 1024 + 1 }), /3 MB/);
assert.match(utils.createSubmissionId(), /^[0-9a-f]{16}$/);

console.log('water form utilities pass');
