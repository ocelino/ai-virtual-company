'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const loadTs = require('./load-ts.cjs');

const { COMPANY_ROLES, companyHires } = loadTs('src/shared/companyHires.ts');
const { validateHireManifest } = loadTs('src/shared/hire.ts');
const { EMPTY_HIRE_QUEUE, enqueueHires, finishCurrentHire } = loadTs('src/shared/hireQueue.ts');

test('company batch provides seven valid role briefs and keeps the selected model and isolation', () => {
  const hires = companyHires('sonnet', true);
  assert.deepEqual(hires.map(({ name }) => name), [
    'Project Manager',
    'Software Architect',
    'Technical Lead',
    'Developer',
    'QA Engineer',
    'DevOps Engineer',
    'Executive Assistant'
  ]);

  for (const [index, hire] of hires.entries()) {
    const result = validateHireManifest(hire);
    assert.equal(result.ok, true, `${hire.name}: ${result.errors.join(', ')}`);
    assert.equal(hire.goal, COMPANY_ROLES[index].goal);
    assert.match(hire.goal, /hive inbox/);
    assert.match(hire.goal, /orchestrator/);
    assert.equal(result.manifest.model, 'sonnet');
    assert.equal(result.manifest.isolate, true);
    assert.equal(result.manifest.provider, undefined);
    assert.equal(result.manifest.commandFlags, undefined);
    assert.equal(result.manifest.mcpServers, undefined);
    assert.ok(result.manifest.capabilities.length > 0);
  }
});

test('company briefs remain independent when one team member is edited or skipped', () => {
  const hires = companyHires(undefined, false);
  const initial = enqueueHires(EMPTY_HIRE_QUEUE, hires);
  const advanced = finishCurrentHire(initial);
  assert.equal(initial.pending[0].name, 'Project Manager');
  assert.equal(advanced.pending[0].name, 'Software Architect');
  assert.equal(advanced.pending.length, 6);

  hires[0].capabilities.push('extra');
  assert.equal(companyHires(undefined, false)[0].capabilities.includes('extra'), false);
});
