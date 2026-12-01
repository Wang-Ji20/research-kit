import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gate } from './gate.js';

const TOKEN = 'sec_test_0123456789abcdef';
const serve = async () => new Response('secret page', { headers: { 'content-type': 'text/html' } });

function loginRequest(token: string, next: string): Request {
  const body = new URLSearchParams({ token, next });
  return new Request('https://docs.example/_auth/login', { method: 'POST', body });
}

test('a request without the token gets the login form, not the page', async () => {
  const response = await gate(new Request('https://docs.example/design/'), TOKEN, serve);
  const text = await response.text();
  assert.equal(response.status, 401);
  assert.match(text, /Sign in/);
  assert.doesNotMatch(text, /secret page/);
});

test('the right token sets a cookie and returns to a same-site page only', async () => {
  const good = await gate(loginRequest(TOKEN, '/design/'), TOKEN, serve);
  assert.equal(good.status, 303);
  assert.equal(good.headers.get('location'), '/design/');
  assert.match(good.headers.get('set-cookie') ?? '', /auth_token=.*HttpOnly.*Secure/);
  const offsite = await gate(loginRequest(TOKEN, '//evil.example/'), TOKEN, serve);
  assert.equal(offsite.headers.get('location'), '/');
});

test('a wrong token is refused', async () => {
  const response = await gate(loginRequest('wrong', '/'), TOKEN, serve);
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('the cookie or a bearer header opens the page, privately cached', async () => {
  const withCookie = new Request('https://docs.example/', { headers: { cookie: `a=b; auth_token=${TOKEN}` } });
  const withBearer = new Request('https://docs.example/', { headers: { authorization: `Bearer ${TOKEN}` } });
  for (const request of [withCookie, withBearer]) {
    const response = await gate(request, TOKEN, serve);
    assert.equal(await response.text(), 'secret page');
    assert.equal(response.headers.get('cache-control'), 'private, no-cache');
  }
});

test('a server without a token refuses everything', async () => {
  const response = await gate(new Request('https://docs.example/', { headers: { authorization: 'Bearer ' } }), '', serve);
  assert.equal(response.status, 500);
});
