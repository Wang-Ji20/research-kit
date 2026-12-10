import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gate } from './gate.js';

const TOKEN = 'sec_test_0123456789abcdef';
const OPTIONS = { token: TOKEN };
const PAGE = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };
const serve = async () => new Response('secret page', { headers: { 'content-type': 'text/html' } });

function loginRequest(token: string, next: string): Request {
  const body = new URLSearchParams({ token, next });
  return new Request('https://docs.example/_auth/login', { method: 'POST', body, headers: PAGE });
}

function jsonLogin(token: string): Request {
  const body = JSON.stringify({ token });
  return new Request('https://app.example/_auth/login', { method: 'POST', body, headers: { 'content-type': 'application/json' } });
}

test('a browser without the token gets the login form, not the page', async () => {
  const response = await gate(new Request('https://docs.example/design/', { headers: PAGE }), OPTIONS, serve);
  const text = await response.text();
  assert.equal(response.status, 401);
  assert.match(text, /Sign in/);
  assert.doesNotMatch(text, /secret page/);
});

test('a script without the token gets a plain 401, not the form', async () => {
  const response = await gate(new Request('https://app.example/api/items', { headers: { accept: 'application/json' } }), OPTIONS, serve);
  const text = await response.text();
  assert.equal(response.status, 401);
  assert.match(response.headers.get('content-type') ?? '', /text\/plain/);
  assert.doesNotMatch(text, /Sign in|secret page/);
});

test('the right token sets a cookie and returns to a same-site page only', async () => {
  const good = await gate(loginRequest(TOKEN, '/design/'), OPTIONS, serve);
  assert.equal(good.status, 303);
  assert.equal(good.headers.get('location'), '/design/');
  assert.match(good.headers.get('set-cookie') ?? '', /auth_token=.*HttpOnly.*Secure/);
  const offsite = await gate(loginRequest(TOKEN, '//evil.example/'), OPTIONS, serve);
  assert.equal(offsite.headers.get('location'), '/');
});

test('a wrong token is refused', async () => {
  const response = await gate(loginRequest('wrong', '/'), OPTIONS, serve);
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('a JSON login answers 200 with the cookie, or 401 without one', async () => {
  const good = await gate(jsonLogin(TOKEN), OPTIONS, serve);
  assert.equal(good.status, 200);
  assert.match(good.headers.get('set-cookie') ?? '', /auth_token=.*HttpOnly/);
  const bad = await gate(jsonLogin('wrong'), OPTIONS, serve);
  assert.equal(bad.status, 401);
  assert.equal(bad.headers.get('set-cookie'), null);
});

test('the cookie or a bearer header opens the page, privately cached', async () => {
  const withCookie = new Request('https://docs.example/', { headers: { cookie: `a=b; auth_token=${TOKEN}` } });
  const withBearer = new Request('https://docs.example/', { headers: { authorization: `Bearer ${TOKEN}` } });
  for (const request of [withCookie, withBearer]) {
    const response = await gate(request, OPTIONS, serve);
    assert.equal(await response.text(), 'secret page');
    assert.equal(response.headers.get('cache-control'), 'private, no-cache');
  }
});

test('an open path passes without the token; others stay shut', async () => {
  const options = { token: TOKEN, open: ['/api/health'] };
  const health = await gate(new Request('https://app.example/api/health'), options, serve);
  assert.equal(health.status, 200);
  const below = await gate(new Request('https://app.example/api/health/more'), options, serve);
  assert.equal(below.status, 401);
});

test('logout clears the cookie', async () => {
  const response = await gate(new Request('https://app.example/_auth/logout', { method: 'POST' }), OPTIONS, serve);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie') ?? '', /auth_token=;.*Max-Age=0/);
});

test('a server without a token refuses everything', async () => {
  const response = await gate(new Request('https://docs.example/', { headers: { authorization: 'Bearer ' } }), { token: '' }, serve);
  assert.equal(response.status, 500);
});
