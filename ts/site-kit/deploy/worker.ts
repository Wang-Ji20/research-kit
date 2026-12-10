/**
 * The gate as a Cloudflare Worker in front of the site's static files. deploy/deploy.ts sets
 * `run_worker_first`, so every request, pictures and search index included, passes the gate.
 * A site with `gate: false` deploys without this Worker.
 * Set the secret once per Worker: `wrangler secret put AUTH_TOKEN -c .site-kit/wrangler.json`.
 */

import { gate } from '../../gate/gate.js';

/** What Cloudflare hands the Worker: the secret, and the site's files. */
type Env = { AUTH_TOKEN?: string; ASSETS: { fetch: (request: Request) => Promise<Response> } };

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const token = (env.AUTH_TOKEN ?? '').trim();
    const serve = (gated: Request): Promise<Response> => env.ASSETS.fetch(gated);
    return gate(request, { token }, serve);
  },
};
