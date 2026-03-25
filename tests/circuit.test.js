import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES } from './cases.js';

for (const [name, fn] of CASES) test(name, () => fn(assert));
