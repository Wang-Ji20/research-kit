/**
 * The docs collection Starlight renders. The content.config.ts that adapter/sync-docs.ts writes
 * into the generated Starlight project re-exports it, so its imports resolve from the kit's
 * folder, where Astro and Starlight are installed.
 */

/// <reference types="astro/client" />

import { defineCollection } from 'astro:content';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

export const collections = {
  docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),
};
