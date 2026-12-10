# gate

The login in front of a site or an app, on Web `Request` and `Response`, so it runs in a Cloudflare Worker and on Node ([`../serve/`](../serve/README.md)). Design: [`docs/design/shared-parts.md`](../../docs/design/shared-parts.md#gate).

```ts
import { gate } from 'research-kit/gate';

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return gate(request, { token: env.AUTH_TOKEN, open: ['/api/health'] }, (passed) => env.ASSETS.fetch(passed));
  },
};
```

| Option | Meaning |
|---|---|
| `token` | The site's shared secret. Without one, every request gets `500`. Use a long random string |
| `open` | Exact paths that pass without the token. Default: none |

What a request gets:

| Request | Answer |
|---|---|
| With the token, in the `auth_token` cookie or `Authorization: Bearer` | The site's answer, with `cache-control: private, no-cache` |
| Without it, `Accept` naming `text/html` (a browser opening a page) | `401` and a login form |
| Without it, anything else (`fetch()`, a script) | `401` and a one-line plain-text body |
| `POST /_auth/login`, a form with `token` and `next` | `303` to `next` (same site only) with the cookie, or the form again |
| `POST /_auth/login`, JSON `{"token": "..."}` | `200` with the cookie, or `401` |
| `/_auth/logout` | The cookie cleared: `303` to `/` for a browser, `200` otherwise |

The cookie is HttpOnly and lasts 30 days. **A page in a browser keeps no token itself:** it signs in once, and its own requests carry the cookie. Keep `Authorization: Bearer` for scripts and apps outside a browser.
