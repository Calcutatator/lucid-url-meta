import { createAgent } from '@lucid-agents/core';
import { createAgentApp } from '@lucid-agents/hono';
import { http } from '@lucid-agents/http';
import { payments, paymentsFromEnv } from '@lucid-agents/payments';
import { z } from 'zod';
import { extractMetaFromUrl, extractMetaBatch } from './extract';

export { extractFromHtml, extractMetaFromUrl, extractMetaBatch } from './extract';

const ogSchema = z.object({
  title: z.string().nullable(),
  description: z.string().nullable(),
  image: z.string().nullable(),
  type: z.string().nullable(),
  siteName: z.string().nullable(),
});

const twitterSchema = z.object({
  card: z.string().nullable(),
  site: z.string().nullable(),
});

const metaOutputSchema = z.object({
  url: z.string(),
  canonical: z.string().nullable(),
  title: z.string().nullable(),
  description: z.string().nullable(),
  og: ogSchema,
  twitter: twitterSchema,
  favicon: z.string().nullable(),
  language: z.string().nullable(),
  charset: z.string().nullable(),
  techStack: z.array(z.string()),
  responseTime: z.number(),
  statusCode: z.number(),
  freshness: z.string(),
});

const agent = await createAgent({
  name: 'url-meta',
  version: '1.0.0',
  description:
    'URL Metadata extraction API. Fetches any URL and returns structured metadata including Open Graph, Twitter Card, favicon, tech stack, and freshness information.',
})
  .use(http())
  .use(payments({ config: paymentsFromEnv() }))
  .build();

const { app, addEntrypoint } = await createAgentApp(agent);

// Health check - free
addEntrypoint({
  key: 'health',
  description: 'Health check endpoint (free)',
  input: z.object({}),
  output: z.object({
    status: z.string(),
    agent: z.string(),
    version: z.string(),
  }),
  handler: async (_ctx) => {
    return { output: { status: 'ok', agent: 'url-meta', version: '1.0.0' } };
  },
});

// Single URL metadata extraction - $0.001/call
addEntrypoint({
  key: 'meta',
  description: 'Extract metadata from a single URL ($0.001/call)',
  price: '0.001',
  input: z.object({
    url: z.string().url().describe('The URL to extract metadata from'),
  }),
  output: metaOutputSchema,
  handler: async (ctx) => {
    const meta = await extractMetaFromUrl(ctx.input.url);
    return { output: meta };
  },
});

// Batch URL metadata extraction - $0.006/call
addEntrypoint({
  key: 'meta-batch',
  description: 'Extract metadata from up to 10 URLs ($0.006/call)',
  price: '0.006',
  input: z.object({
    urls: z
      .array(z.string().url())
      .min(1)
      .max(10)
      .describe('Array of URLs to extract metadata from (max 10)'),
  }),
  output: z.object({
    results: z.array(metaOutputSchema),
  }),
  handler: async (ctx) => {
    const results = await extractMetaBatch(ctx.input.urls);
    return { output: { results } };
  },
});

const port = Number(process.env.PORT ?? 3000);
const server = Bun.serve({ port, fetch: app.fetch });

console.log(`URL Metadata API agent running at http://${server.hostname}:${server.port}`);
console.log(`  POST /entrypoints/meta/invoke      - $0.001/call`);
console.log(`  POST /entrypoints/meta-batch/invoke - $0.006/call`);
console.log(`  POST /entrypoints/health/invoke     - free`);
console.log(`  GET  /health                        - free`);
