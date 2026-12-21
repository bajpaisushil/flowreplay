import type { ComponentEl, El } from '@/types';
import { link, makeComponent } from '@/lib/factory';
import { brandForName } from './brands';
import { makeFlowNode } from './flowNodes';

/** A ready-made, pre-connected snippet. `build()` returns fresh elements at local coordinates near 0,0. */
export interface Pattern {
  id: string;
  name: string;
  description: string;
  build(): El[];
}

// Component cards are 168×64 (see makeComponent). Pitches leave a ~112px horizontal / ~76px vertical gap
// and are multiples of the 20px canvas grid.
const COL = 280;
/** Wider pitch for rows whose connectors carry long labels. */
const WIDE = 320;
const ROW = 140;

function comp(kind: string, x: number, y: number, text: string, sub?: string): ComponentEl {
  const icon = brandForName(sub) ?? brandForName(text);
  return makeComponent(kind, x, y, { text, ...(sub ? { sub } : {}), ...(icon ? { icon } : {}) });
}

/** One node in the middle row fanning out to (or in from) three stacked nodes. */
const ROWS3 = [0, 1, 2];

export const PATTERNS: Pattern[] = [
  {
    id: 'three-tier',
    name: 'Three-tier web app',
    description: 'User, frontend, backend and database.',
    build() {
      const user = comp('user', 0, 0, 'User', 'Browser');
      const web = comp('frontend', COL, 0, 'Frontend', 'React SPA');
      const api = comp('backend', 2 * COL, 0, 'Backend', 'REST API');
      const db = comp('database', 3 * COL, 0, 'Database', 'PostgreSQL');
      return [
        user, web, api, db,
        link(user.id, web.id, { text: 'HTTPS' }),
        link(web.id, api.id, { text: 'REST' }),
        link(api.id, db.id, { text: 'SQL' }),
      ];
    },
  },
  {
    id: 'api-gateway',
    name: 'API gateway + microservices',
    description: 'One gateway, a database per service.',
    build() {
      const client = comp('frontend', 0, ROW, 'Client', 'Web / mobile');
      const gateway = comp('gateway', COL, ROW, 'API Gateway', 'Routing + auth');
      const services = [
        { name: 'Users', route: '/users', db: 'Users DB' },
        { name: 'Orders', route: '/orders', db: 'Orders DB' },
        { name: 'Payments', route: '/payments', db: 'Payments DB' },
      ];
      const nodes: El[] = [client, gateway];
      const links: El[] = [link(client.id, gateway.id, { text: 'HTTPS' })];
      services.forEach((s, row) => {
        const svc = comp('microservice', 2 * COL, row * ROW, s.name, 'Microservice');
        const db = comp('database', 3 * COL, row * ROW, s.db, 'PostgreSQL');
        nodes.push(svc, db);
        links.push(link(gateway.id, svc.id, { text: s.route }), link(svc.id, db.id));
      });
      return [...nodes, ...links];
    },
  },
  {
    id: 'cache-aside',
    name: 'Cache-aside read path',
    description: 'Check the cache, fall back to the DB.',
    build() {
      const client = comp('frontend', 0, 0, 'Client', 'Read request');
      const service = comp('backend', WIDE, 0, 'Service', 'Cache-aside logic');
      const cache = comp('cache', 2 * WIDE, 0, 'Cache', 'Redis');
      const db = comp('database', WIDE, ROW, 'Database', 'Source of truth');
      return [
        client, service, cache, db,
        link(client.id, service.id, { text: 'read' }),
        // Two connectors between the same pair would be routed on top of each other,
        // so the get and the set share one two-way link.
        link(service.id, cache.id, { text: '1. get · 3. set', startHead: 'triangle', endHead: 'triangle' }),
        link(service.id, db.id, { text: '2. miss → query' }),
      ];
    },
  },
  {
    id: 'pubsub-workers',
    name: 'Pub/Sub workers',
    description: 'Queue fan-out to asynchronous workers.',
    build() {
      const producer = comp('backend', 0, ROW, 'Producer', 'Publishes events');
      const queue = comp('queue', COL, ROW, 'Message Queue', 'Topic: orders');
      const workers = ROWS3.map((row) => comp('worker', 2 * COL, row * ROW, `Worker ${row + 1}`, 'Consumer'));
      const db = comp('database', 3 * COL, ROW, 'Database', 'Results');
      return [
        producer, queue, ...workers, db,
        link(producer.id, queue.id, { text: 'publish', strokeStyle: 'dashed' }),
        ...workers.map((w, row) => link(queue.id, w.id, { text: row === 1 ? 'consume' : '', strokeStyle: 'dashed' })),
        ...workers.map((w, row) => link(w.id, db.id, { text: row === 1 ? 'write' : '' })),
      ];
    },
  },
  {
    id: 'cdn-load-balancer',
    name: 'CDN + load balancer',
    description: 'Edge cache ahead of balanced servers.',
    build() {
      const user = comp('user', 0, ROW, 'User', 'Browser');
      const cdn = comp('cdn', COL, ROW, 'CDN', 'Edge cache');
      const lb = comp('loadbalancer', 2 * COL, ROW, 'Load Balancer', 'Round robin');
      const servers = ROWS3.map((row) => comp('server', 3 * COL, row * ROW, `Server ${row + 1}`, 'App instance'));
      const db = comp('database', 4 * COL, ROW, 'Database', 'Primary');
      return [
        user, cdn, lb, ...servers, db,
        link(user.id, cdn.id, { text: 'HTTPS' }),
        link(cdn.id, lb.id, { text: 'cache miss' }),
        ...servers.map((s) => link(lb.id, s.id)),
        ...servers.map((s) => link(s.id, db.id)),
      ];
    },
  },
  {
    id: 'auth-handshake',
    name: 'Auth handshake',
    description: 'Sign in, get a token, call the API.',
    build() {
      const user = comp('user', 0, 0, 'User', 'Browser');
      const web = comp('frontend', WIDE, 0, 'Frontend', 'Login form');
      const auth = comp('auth', 2 * WIDE, 0, 'Auth Service', 'OAuth 2.0 / OIDC');
      const api = comp('backend', WIDE, ROW, 'API', 'Verifies token');
      const db = comp('database', 2 * WIDE, ROW, 'Database', 'User data');
      return [
        user, web, auth, api, db,
        link(user.id, web.id, { text: '1. sign in' }),
        // Credentials go out and the token comes back along the same two-way link.
        link(web.id, auth.id, { text: '2. login · 3. token', startHead: 'triangle', endHead: 'triangle' }),
        link(web.id, api.id, { text: '4. Bearer token' }),
        link(api.id, db.id, { text: '5. query' }),
      ];
    },
  },
  {
    id: 'rag-query',
    name: 'RAG query pipeline',
    description: 'Embed, retrieve, rerank, generate.',
    build() {
      // Eight stages wrap into two rows: out along the top, back along the bottom to the user.
      const query = comp('user', 0, 0, 'User query', 'Question');
      const embed = comp('embedding', COL, 0, 'Embedding Model', 'Query → vector');
      const vectors = comp('vectordb', 2 * COL, 0, 'Vector Database', 'Similarity search');
      const retriever = comp('retriever', 3 * COL, 0, 'Retriever', 'Top-k chunks');
      const reranker = comp('reranker', 3 * COL, ROW, 'Reranker', 'Cross-encoder');
      const prompt = comp('prompt', 2 * COL, ROW, 'Prompt Builder', 'Context + question');
      const model = comp('llm', COL, ROW, 'AI Model', 'Generates answer');
      const response = comp('documents', 0, ROW, 'Response', 'Grounded answer');
      return [
        query, embed, vectors, retriever, reranker, prompt, model, response,
        link(query.id, embed.id, { text: 'question' }),
        link(embed.id, vectors.id, { text: 'vector' }),
        link(vectors.id, retriever.id, { text: 'matches' }),
        link(retriever.id, reranker.id, { text: 'top-k' }),
        link(reranker.id, prompt.id, { text: 'context' }),
        link(prompt.id, model.id, { text: 'prompt' }),
        link(model.id, response.id, { text: 'answer' }),
      ];
    },
  },
  {
    id: 'rag-ingestion',
    name: 'RAG ingestion',
    description: 'Chunk, embed and index documents.',
    build() {
      const docs = comp('documents', 0, 0, 'Documents', 'PDFs, wiki, tickets');
      const chunker = comp('chunker', COL, 0, 'Chunker', 'Split + overlap');
      const embed = comp('embedding', 2 * COL, 0, 'Embedding Model', 'Text → vectors');
      const vectors = comp('vectordb', 3 * COL, 0, 'Vector Database', 'Stores embeddings');
      return [
        docs, chunker, embed, vectors,
        link(docs.id, chunker.id, { text: 'raw text' }),
        link(chunker.id, embed.id, { text: 'chunks' }),
        link(embed.id, vectors.id, { text: 'vectors' }),
      ];
    },
  },
  {
    id: 'decision-flow',
    name: 'Decision flow',
    description: 'Flowchart with a yes / no branch.',
    build() {
      // 150-wide nodes: a centre column with one branch either side, ~70px between rows.
      const mid = 130;
      const start = makeFlowNode('start', mid, 0);
      const submit = makeFlowNode('action', mid, 130, 'Submit request');
      const check = makeFlowNode('decision', mid, 260, 'Approved?');
      const yes = makeFlowNode('action', 0, 426, 'Process request');
      const no = makeFlowNode('action', 2 * mid, 426, 'Send feedback');
      const end = makeFlowNode('end', mid, 556);
      return [
        start, submit, check, yes, no, end,
        link(start.id, submit.id),
        link(submit.id, check.id),
        link(check.id, yes.id, { text: 'Yes' }),
        link(check.id, no.id, { text: 'No' }),
        link(yes.id, end.id),
        link(no.id, end.id),
      ];
    },
  },
];
