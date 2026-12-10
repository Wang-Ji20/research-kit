# serve

Runs a Web handler, `(Request) => Promise<Response>`, as a plain Node server. It is the way out of Cloudflare for every part: a Worker's `fetch` runs here with its bindings replaced. Design: [`docs/design/shared-parts.md`](../../docs/design/shared-parts.md#serve).

```ts
import { gate } from 'research-kit/gate';
import { serveHandler, staticFiles } from 'research-kit/serve';

const files = staticFiles('dist');
serveHandler((request) => gate(request, { token: process.env.AUTH_TOKEN }, files), 8787, 'my site');
```

| Function | What it does |
|---|---|
| `serveHandler(handler, port, label?)` | Listens on `port`, hands each request to `handler` and writes its answer back. Request and response bodies stream. A handler that throws gets `500` and its error logged. Returns Node's `Server` |
| `staticFiles(root)` | A handler that serves the folder `root`: a folder's `index.html`, and its `404.html` for a missing file. Paths cannot leave `root` |

Put it behind a proxy that adds HTTPS, such as Caddy or nginx, on the open web.
