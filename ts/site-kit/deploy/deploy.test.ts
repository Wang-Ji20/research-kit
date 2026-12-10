import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wranglerConfig } from './deploy.js';

type Config = { main?: string; assets: { run_worker_first?: boolean; binding?: string } };

test('a gated site deploys the gate Worker in front of every file', () => {
  const config = wranglerConfig('docs', '/site/dist', true) as Config;
  assert.match(config.main ?? '', /worker\.js$/);
  assert.equal(config.assets.run_worker_first, true);
  assert.equal(config.assets.binding, 'ASSETS');
});

test('a public site deploys its files alone, with no Worker to run', () => {
  const config = wranglerConfig('docs', '/site/dist', false) as Config;
  assert.equal(config.main, undefined);
  assert.equal(config.assets.run_worker_first, undefined);
});
