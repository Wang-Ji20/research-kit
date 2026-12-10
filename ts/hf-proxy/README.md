# hf-proxy

One file of a private Hugging Face repository, read through the server with the server's token, so a page (a `<video>` in a viewer) can show it without ever holding the token. Design: [`docs/design/shared-parts.md`](../../docs/design/shared-parts.md#hf-proxy).

```ts
import { gate } from 'research-kit/gate';
import { hfFile } from 'research-kit/hf-proxy';

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return gate(request, { token: env.AUTH_TOKEN }, async (passed) => {
      const url = new URL(passed.url);
      if (!url.pathname.startsWith('/hf/')) return env.ASSETS.fetch(passed);
      const path = decodeURIComponent(url.pathname.slice('/hf/'.length));
      return hfFile(passed, { repo: 'owner/dataset', path, token: env.HF_TOKEN });
    });
  },
};
```

| Option | Meaning |
|---|---|
| `repo` | `owner/name`. **The site fixes it; never take it from the request**, or a signed-in reader could read any repository the token can |
| `kind` | `datasets` (default), `models` or `spaces` |
| `revision` | A branch, tag or commit. Default `main` |
| `path` | The file inside the repository. Empty paths and `..` get `400` |
| `token` | The server's Hugging Face token |

What it does:

- **GET and HEAD only**, with `Range` passed through, so a video can seek. Other methods get `405`.
- **Up to two redirects**, followed by hand: large files redirect to signed storage URLs. The token goes to `huggingface.co` only, never to the storage host.
- **Only `content-type`, `content-length`, `content-range`, `accept-ranges`, `etag` and `last-modified` come back.** Hugging Face's `cache-control` is dropped, so the gate's `private` holds.
- A video that storage labels `application/octet-stream` gets its type from its extension (`.mp4`, `.webm`, `.mov`, `.mkv`, `.m4v`), so browsers play it.
- Hugging Face's own errors pass through with their status; no answer at all gives `502`.

Listing a repository's files stays in the site that needs it (aidwalk) until a second one does.
