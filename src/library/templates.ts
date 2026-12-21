import type { JSONContent } from '@tiptap/core';
import {
  Boxes, Database, File as FileIcon, GitBranch, Network, Route, ShieldCheck, Sparkles, Split, Waypoints, type LucideIcon,
} from 'lucide-react';
import { link, makeBoard, makeComponent, makeDoc, makeFrame, makeShape, makeSticky, makeText } from '@/lib/factory';
import { uid } from '@/lib/utils';
import type { Board, Color, ConnectorEl, Doc, El, ShapeKind, TextEl } from '@/types';
import { brandForName } from './brands';

export interface Template {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  /** Returns a brand-new document (fresh ids) on every call. */
  build(): Doc;
}

/* ------------------------------------------------------------------ */
/* Board builder                                                       */
/* ------------------------------------------------------------------ */

type Ref = El | string;
interface StepSpec { title: string; body: string; targets: Ref[] }

const step = (title: string, body: string, ...targets: Ref[]): StepSpec => ({ title, body, targets });

function board(name: string) {
  const bd = makeBoard(name);
  const frames: string[] = [];
  const nodes: string[] = [];
  const conns: string[] = [];
  return {
    add<T extends El>(el: T): T {
      bd.elements[el.id] = el;
      (el.type === 'frame' ? frames : nodes).push(el.id);
      return el;
    },
    /** Connector attached to both elements. A string is shorthand for `{ text }`. */
    link(a: El, z: El, o: Partial<ConnectorEl> | string = {}): ConnectorEl {
      const conn = link(a.id, z.id, typeof o === 'string' ? { text: o } : o);
      conn.from.x = a.x + a.w / 2; conn.from.y = a.y + a.h / 2;
      conn.to.x = z.x + z.w / 2; conn.to.y = z.y + z.h / 2;
      bd.elements[conn.id] = conn;
      conns.push(conn.id);
      return conn;
    },
    flow(flowName: string, steps: StepSpec[]): void {
      bd.flows.push({
        id: uid('fl'),
        name: flowName,
        steps: steps.map((s) => ({
          id: uid('st'),
          title: s.title,
          body: s.body,
          targets: [...new Set(s.targets.map((t) => (typeof t === 'string' ? t : t.id)))].filter((id) => id in bd.elements),
        })),
      });
    },
    /** z-order back → front: frames, then nodes, then connectors. */
    done(): Board {
      bd.order = [...frames, ...nodes, ...conns];
      return bd;
    },
  };
}
type B = ReturnType<typeof board>;

function finish(title: string, b: B): Doc {
  const doc = makeDoc(title);
  doc.boards = [b.done()];
  return doc;
}

/* ------------------------------------------------------------------ */
/* Rich text helpers (Tiptap JSON)                                     */
/* ------------------------------------------------------------------ */

type J = JSONContent;
type Inline = string | J;
type Item = Inline | Inline[];

const txt = (text: string): J => ({ type: 'text', text });
const bold = (text: string): J => ({ type: 'text', text, marks: [{ type: 'bold' }] });
const c = (text: string): J => ({ type: 'text', text, marks: [{ type: 'code' }] });
const p = (...parts: Inline[]): J => {
  const content = parts.filter((x) => x !== '').map((x) => (typeof x === 'string' ? txt(x) : x));
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
};
const h = (level: 1 | 2 | 3, text: string): J => ({ type: 'heading', attrs: { level }, content: [txt(text)] });
const li = (item: Item): J => ({ type: 'listItem', content: [Array.isArray(item) ? p(...item) : p(item)] });
const ul = (items: Item[]): J => ({ type: 'bulletList', content: items.map(li) });
const ol = (items: Item[]): J => ({ type: 'orderedList', attrs: { start: 1 }, content: items.map(li) });
const code = (language: string, src: string): J => ({ type: 'codeBlock', attrs: { language }, content: [txt(src)] });
const cell = (type: 'tableHeader' | 'tableCell', v: Inline): J => ({ type, content: [p(v)] });
const table = (headers: string[], rows: Inline[][]): J => ({
  type: 'table',
  content: [
    { type: 'tableRow', content: headers.map((x) => cell('tableHeader', x)) },
    ...rows.map((r) => ({ type: 'tableRow', content: r.map((x) => cell('tableCell', x)) })),
  ],
});

/** Fixed-width rich-text block. `hEst` is an estimate; the real height is measured at runtime. */
function note(x: number, y: number, w: number, hEst: number, blocks: J[], o: Partial<TextEl> = {}): TextEl {
  return makeText(x, y, { doc: { type: 'doc', content: blocks }, autoWidth: false, w, h: hEst, ...o });
}

/** Left text column: title block on top, explanation below. The diagram starts at x ≥ 460. */
const TEXT_W = 340;
function intro(b: B, title: string, summary: string) {
  return b.add(note(0, 40, TEXT_W, 190, [h(1, title), p(summary)]));
}
function notes(b: B, hEst: number, blocks: J[]) {
  return b.add(note(0, 300, TEXT_W, hEst, blocks));
}

/* ------------------------------------------------------------------ */
/* Layout helpers                                                      */
/* ------------------------------------------------------------------ */

/** Component grid: 168×64 cards, 300px column pitch, 130px row pitch. */
const X = (col: number) => 500 + col * 300;
const Y = (row: number) => 80 + row * 130;

/** A product named in the label or sublabel ("PostgreSQL", "Stripe") brings its logo. */
const comp = (b: B, kind: string, col: number, row: number, text: string, sub?: string) => {
  const icon = brandForName(sub) ?? brandForName(text);
  return b.add(makeComponent(kind, X(col), Y(row), { text, ...(sub ? { sub } : {}), ...(icon ? { icon } : {}) }));
};

/** Frame enclosing grid cells [c0..c1] × [r0..r1] with 40px padding. */
const frameCells = (b: B, text: string, c0: number, r0: number, c1: number, r1: number) =>
  b.add(makeFrame(X(c0) - 40, Y(r0) - 40, X(c1) - X(c0) + 168 + 80, Y(r1) - Y(r0) + 64 + 80, { text }));

const SHAPE_SIZE: Record<ShapeKind, [number, number]> = {
  pill: [150, 56], rect: [160, 64], diamond: [160, 100], parallelogram: [170, 64],
  hexagon: [170, 72], cylinder: [150, 90], ellipse: [150, 80],
};

/** Workflow shape centred on (cx, cy). */
function shape(b: B, kind: ShapeKind, cx: number, cy: number, text: string, color: Color, size?: [number, number]) {
  const [w, hh] = size ?? SHAPE_SIZE[kind];
  return b.add(makeShape(kind, cx - w / 2, cy - hh / 2, w, hh, { text, color, fill: 'tint' }));
}

const dashed = (text: string): Partial<ConnectorEl> => ({ text, strokeStyle: 'dashed' });

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

function systemArchitecture(): Doc {
  const b = board('Architecture');
  intro(b, 'System architecture',
    'A classic three-tier web system: an edge layer absorbs traffic, stateless app servers scale out, and a data layer holds all state. Press play to follow one request end to end.');
  notes(b, 500, [
    h(2, 'Design notes'),
    ul([
      [bold('Edge'), ' — the CDN serves static assets and shields the origin.'],
      [bold('App tier'), ' — servers keep no session state, so any instance can answer.'],
      [bold('Data'), ' — writes go to the primary; reads use the cache and the replica.'],
      [bold('Async'), ' — slow work is queued and picked up by workers.'],
    ]),
    p('The web app calls the API over HTTPS:'),
    code('typescript', [
      "const res = await fetch('/api/orders', {",
      "  method: 'POST',",
      '  headers: { Authorization: `Bearer ${jwt}` },',
      "  body: JSON.stringify({ sku: 'A-100' }),",
      '});',
      'const order = await res.json();',
    ].join('\n')),
  ]);

  frameCells(b, 'Edge', 1, 1, 2, 1);
  frameCells(b, 'Application tier', 3, 0, 3, 2);
  frameCells(b, 'Data layer', 4, 1, 5, 4);

  const users = comp(b, 'user', 0, 1, 'Users', 'Browser & mobile');
  const cdn = comp(b, 'cdn', 1, 1, 'CDN', 'Static assets, TLS');
  const lb = comp(b, 'loadbalancer', 2, 1, 'Load balancer', 'L7, health checks');
  const web = comp(b, 'frontend', 3, 0, 'Web app', 'Server-rendered UI');
  const api = comp(b, 'backend', 3, 2, 'API servers', 'Stateless REST');
  const cache = comp(b, 'cache', 4, 1, 'Cache', 'Redis');
  const db = comp(b, 'database', 4, 2, 'Primary DB', 'PostgreSQL');
  const queue = comp(b, 'queue', 4, 3, 'Job queue', 'SQS');
  const replica = comp(b, 'database', 5, 2, 'Read replica', 'Async replication');
  const worker = comp(b, 'worker', 5, 3, 'Worker', 'Background jobs');
  const storage = comp(b, 'storage', 5, 4, 'Object storage', 'S3 bucket');
  const mon = comp(b, 'monitoring', 3, 4, 'Monitoring', 'Metrics & traces');

  const e1 = b.link(users, cdn, 'HTTPS');
  const e2 = b.link(cdn, lb, 'miss');
  const e3 = b.link(lb, web, 'pages');
  const e4 = b.link(lb, api, '/api/*');
  const e5 = b.link(web, api, 'REST');
  const e6 = b.link(api, cache, 'get / set');
  const e7 = b.link(api, db, 'SQL');
  const e8 = b.link(api, queue, dashed('enqueue'));
  const e9 = b.link(db, replica, dashed('replicate'));
  const e10 = b.link(queue, worker, dashed('consume'));
  const e11 = b.link(worker, storage, 'write');
  const e12 = b.link(api, mon, dashed('metrics'));

  b.flow('Request walkthrough', [
    step('A user opens the app', 'The browser requests the page over HTTPS. The request lands on the nearest CDN edge location first.', users, e1, cdn),
    step('Edge cache miss', 'Static assets are answered straight from the edge. Anything dynamic is forwarded to the load balancer.', cdn, e2, lb),
    step('Pick a healthy server', 'The load balancer routes page requests to the web app and /api calls to the API servers, skipping unhealthy instances.', lb, e3, e4, web, api),
    step('Web app calls the API', 'While rendering, the web app fetches the data it needs from the API over REST.', web, e5, api),
    step('Check the cache', 'The API looks for a cached result in Redis before doing any expensive work.', api, e6, cache),
    step('Read and write the database', 'On a cache miss the API queries PostgreSQL. Writes go to the primary and are replicated to the read replica.', api, e7, db, e9, replica),
    step('Hand off slow work', 'Emails, exports and image processing are enqueued so the request can return immediately.', api, e8, queue, e10, worker),
    step('Workers finish the job', 'A worker consumes the job and writes the generated files to object storage.', worker, e11, storage),
    step('Observe everything', 'Every hop emits metrics, logs and traces so the team can spot regressions quickly.', api, e12, mon),
  ]);
  return finish('System architecture', b);
}

function microservices(): Doc {
  const b = board('Microservices');
  intro(b, 'Microservices',
    'Each service owns one business capability and its own datastore. Clients talk to a single gateway; services talk to each other through events instead of direct calls.');
  notes(b, 520, [
    h(2, 'Rules of the road'),
    ul([
      [bold('One database per service'), ' — no shared tables, no cross-service joins.'],
      [bold('Sync at the edge'), ' — the gateway fans requests out over HTTP.'],
      [bold('Async in the core'), ' — orders publish events; payments and notifications react.'],
    ]),
    p('An ', c('order.created'), ' event on the bus:'),
    code('json', [
      '{',
      '  "type": "order.created",',
      '  "id": "evt_01HZX4",',
      '  "data": {',
      '    "orderId": "ord_7421",',
      '    "userId": "usr_118",',
      '    "totalCents": 4599',
      '  }',
      '}',
    ].join('\n')),
  ]);

  frameCells(b, 'Request / response services', 0, 3, 2, 4.4);
  frameCells(b, 'Event-driven services', 3, 3, 4, 5.8);

  const web = comp(b, 'frontend', 0, 0, 'Web client', 'React SPA');
  const mobile = comp(b, 'mobile', 2, 0, 'Mobile app', 'iOS & Android');
  const gw = comp(b, 'gateway', 1, 1, 'API gateway', 'Routing & limits');
  const auth = comp(b, 'auth', 0, 3, 'Auth service', 'Tokens & sessions');
  const users = comp(b, 'microservice', 1, 3, 'User service', 'Profiles');
  const orders = comp(b, 'microservice', 2, 3, 'Order service', 'Checkout');
  const bus = comp(b, 'queue', 3, 3, 'Event bus', 'Kafka topics');
  const pay = comp(b, 'microservice', 4, 3, 'Payment service', 'Charges & refunds');
  const provider = comp(b, 'external', 5, 3, 'Stripe', 'Payment provider');
  const sessions = comp(b, 'cache', 0, 4.4, 'Session store', 'Redis');
  const usersDb = comp(b, 'database', 1, 4.4, 'Users DB', 'PostgreSQL');
  const ordersDb = comp(b, 'database', 2, 4.4, 'Orders DB', 'PostgreSQL');
  const notif = comp(b, 'microservice', 3, 4.4, 'Notifications', 'Email, push, SMS');
  const payDb = comp(b, 'database', 4, 4.4, 'Payments DB', 'Ledger');
  const notifDb = comp(b, 'database', 3, 5.8, 'Delivery log', 'DynamoDB');

  const e1 = b.link(web, gw, 'HTTPS');
  const e2 = b.link(mobile, gw, 'HTTPS');
  const e3 = b.link(gw, auth, 'verify');
  const e4 = b.link(gw, users, '/users');
  const e5 = b.link(gw, orders, '/orders');
  const e6 = b.link(gw, pay, '/payments');
  const e7 = b.link(auth, sessions, 'sessions');
  const e8 = b.link(users, usersDb, 'SQL');
  const e9 = b.link(orders, ordersDb, 'SQL');
  const e10 = b.link(orders, bus, dashed('publish'));
  const e11 = b.link(bus, pay, dashed('consume'));
  const e12 = b.link(bus, notif, dashed('consume'));
  const e13 = b.link(pay, provider, 'charge');
  const e14 = b.link(pay, payDb, 'SQL');
  const e15 = b.link(notif, notifDb, 'log');

  b.flow('Placing an order', [
    step('The client sends a request', 'The web or mobile app calls a single public endpoint: the API gateway.', web, mobile, e1, e2, gw),
    step('Authenticate at the edge', 'The gateway asks the auth service to verify the access token against its session store.', gw, e3, auth, e7, sessions),
    step('Load the customer', 'The user service returns the profile and shipping details from its own database.', gw, e4, users, e8, usersDb),
    step('Create the order', 'The order service validates the cart and stores a pending order in the orders database.', gw, e5, orders, e9, ordersDb),
    step('Publish order.created', 'Instead of calling other services directly, the order service publishes an event to the bus.', orders, e10, bus),
    step('Charge the card', 'The payment service consumes the event, charges the card through Stripe and records the result in its ledger.', bus, e11, pay, e13, provider, e14, payDb),
    step('Notify the customer', 'The notification service reacts to the same event and sends a confirmation, logging every delivery.', bus, e12, notif, e15, notifDb),
    step('Check payment status', 'Clients can still query payments directly through the gateway when they need the latest status.', gw, e6, pay),
  ]);
  return finish('Microservices', b);
}

function ragPipeline(): Doc {
  const b = board('RAG pipeline');
  intro(b, 'RAG pipeline',
    'Retrieval-augmented generation grounds an AI model in your own documents. Content is indexed ahead of time; at question time the most relevant chunks are retrieved and added to the prompt.');
  notes(b, 520, [
    h(2, 'Two phases'),
    ul([
      [bold('Ingestion'), ' runs offline whenever documents change.'],
      [bold('Query'), ' runs on every question and must stay fast.'],
      ['Both phases must use the ', bold('same embedding model'), '.'],
    ]),
    p('Retrieval in a few lines:'),
    code('typescript', [
      'const [vector] = await embed([question]);',
      'const hits = await index.query({',
      '  vector,',
      '  topK: 20,',
      "  filter: { workspace: 'docs' },",
      '});',
      'const top = await rerank(question, hits);',
      'const context = top.slice(0, 5)',
      '  .map((h) => h.text)',
      "  .join('\\n---\\n');",
    ].join('\n')),
  ]);

  frameCells(b, 'Ingestion (offline)', 0, 0, 3, 0);
  frameCells(b, 'Query (online)', 0, 2.2, 3, 3.6);

  const docs = comp(b, 'documents', 0, 0, 'Documents', 'PDF, wiki, tickets');
  const chunker = comp(b, 'chunker', 1, 0, 'Chunker', '500-token windows');
  const embed = comp(b, 'embedding', 2, 0, 'Embedding model', 'Text → vector');
  const vdb = comp(b, 'vectordb', 3, 0, 'Vector DB', 'HNSW index');
  const user = comp(b, 'user', 1, 2.2, 'User', 'Asks a question');
  const qembed = comp(b, 'embedding', 2, 2.2, 'Query embedding', 'Same model');
  const retriever = comp(b, 'retriever', 3, 2.2, 'Retriever', 'Top-k similarity');
  const reranker = comp(b, 'reranker', 3, 3.6, 'Reranker', 'Cross-encoder');
  const prompt = comp(b, 'prompt', 2, 3.6, 'Prompt builder', 'Context + question');
  const llm = comp(b, 'llm', 1, 3.6, 'AI model', 'Generates answer');
  const answer = b.add(makeShape('pill', X(0), Y(3.6), 168, 64, { text: 'Answer', color: 'green', fill: 'tint' }));

  const e1 = b.link(docs, chunker, 'parse');
  const e2 = b.link(chunker, embed, 'chunks');
  const e3 = b.link(embed, vdb, 'upsert');
  const e4 = b.link(user, qembed, 'question');
  const e5 = b.link(qembed, retriever, 'vector');
  const e6 = b.link(retriever, vdb, { text: 'top-k search', startHead: 'triangle' });
  const e7 = b.link(retriever, reranker, 'top 20');
  const e8 = b.link(reranker, prompt, 'top 5');
  const e9 = b.link(prompt, llm, 'prompt');
  const e10 = b.link(llm, answer, 'stream');

  b.flow('From question to answer', [
    step('Split the documents', 'Source documents are parsed and cut into overlapping chunks small enough to embed.', docs, e1, chunker),
    step('Embed and index', 'Each chunk becomes a vector and is upserted into the vector database with its metadata.', chunker, e2, embed, e3, vdb),
    step('A user asks a question', 'The question is embedded with the same model so it lives in the same vector space as the chunks.', user, e4, qembed),
    step('Retrieve candidates', 'The retriever runs a nearest-neighbour search and pulls back the 20 most similar chunks.', qembed, e5, retriever, e6, vdb),
    step('Rerank for relevance', 'A cross-encoder scores every candidate against the question and keeps the best five.', retriever, e7, reranker),
    step('Build the prompt', 'The winning chunks are stitched into the prompt as context, together with instructions and the question.', reranker, e8, prompt),
    step('Generate the answer', 'The AI model answers using only the supplied context and cites the chunks it used.', prompt, e9, llm),
    step('Stream it back', 'Tokens are streamed to the user as they are generated.', llm, e10, answer),
  ]);
  return finish('RAG pipeline', b);
}

function authFlow(): Doc {
  const b = board('Auth flow');
  intro(b, 'Authentication flow',
    'Token-based login for a single-page app: credentials are exchanged for a short-lived JWT, which the gateway verifies on every request before it reaches a protected API.');
  notes(b, 540, [
    h(2, 'What gets issued'),
    ul([
      [bold('Access token'), ' — a signed JWT, valid for 15 minutes.'],
      [bold('Refresh token'), ' — opaque, stored in the session cache, sent as an ', c('HttpOnly'), ' cookie.'],
      ['Logging out deletes the session, so refresh stops working.'],
    ]),
    p('Decoded access-token payload:'),
    code('json', [
      '{',
      '  "sub": "user_8f2c1a",',
      '  "email": "ada@example.com",',
      '  "roles": ["customer"],',
      '  "iss": "https://auth.example.com",',
      '  "iat": 1767225600,',
      '  "exp": 1767226500',
      '}',
    ].join('\n')),
  ]);

  frameCells(b, 'Client', 0, 0, 1, 0);
  frameCells(b, 'Identity', 3, 0, 4, 1.5);

  const user = comp(b, 'user', 0, 0, 'User', 'Browser');
  const fe = comp(b, 'frontend', 1, 0, 'Frontend', 'Single-page app');
  const gw = comp(b, 'gateway', 2, 0, 'API gateway', 'Validates JWT');
  const auth = comp(b, 'auth', 3, 0, 'Auth service', 'Login & refresh');
  const userDb = comp(b, 'database', 4, 0, 'User DB', 'Password hashes');
  const api = comp(b, 'backend', 2, 1.5, 'Protected API', 'Orders service');
  const cache = comp(b, 'cache', 3, 1.5, 'Session cache', 'Redis, 7-day TTL');
  const appDb = comp(b, 'database', 2, 3, 'App database', 'PostgreSQL');

  const e1 = b.link(user, fe, 'credentials');
  const e2 = b.link(fe, gw, 'POST /login');
  const e3 = b.link(gw, auth, 'forward');
  const e4 = b.link(auth, userDb, 'verify hash');
  const e5 = b.link(auth, cache, 'store session');
  const e6 = b.link(gw, api, 'JWT');
  const e7 = b.link(api, cache, dashed('check session'));
  const e8 = b.link(api, appDb, 'SQL');

  b.flow('Login and authenticated request', [
    step('Enter credentials', 'The user types an email and password into the login form.', user, e1, fe),
    step('Call the login endpoint', 'The frontend posts the credentials over TLS. They are never stored in the browser.', fe, e2, gw),
    step('Route to the auth service', 'Login is a public route, so the gateway forwards it without requiring a token.', gw, e3, auth),
    step('Verify the password', 'The auth service loads the user record and compares the password with the stored hash.', auth, e4, userDb),
    step('Create a session', 'A refresh token is saved in the session cache and a short-lived JWT is signed.', auth, e5, cache),
    step('Tokens return to the browser', 'The JWT travels back through the gateway. The frontend keeps it in memory; the refresh token sits in an HttpOnly cookie.', auth, e3, gw, e2, fe),
    step('Make an authenticated request', 'Later calls carry the JWT as a Bearer token. The gateway checks its signature and expiry before forwarding.', fe, e2, gw, e6, api),
    step('Authorise and respond', 'The API confirms the session has not been revoked, checks the roles in the token and reads the data.', api, e7, cache, e8, appDb),
  ]);
  return finish('Authentication flow', b);
}

function apiLifecycle(): Doc {
  const b = board('API lifecycle');
  intro(b, 'API request lifecycle',
    'Everything that happens between a client calling an endpoint and the response arriving: name resolution, the edge, the gateway checks, your service and its data stores.');
  notes(b, 460, [
    h(2, 'Stages'),
    ol([
      [bold('DNS'), ' resolves the hostname to an edge address.'],
      [bold('CDN'), ' terminates TLS and answers cacheable requests.'],
      [bold('Load balancer'), ' picks a healthy gateway instance.'],
      [bold('Gateway'), ' verifies the token and enforces rate limits.'],
      [bold('Service'), ' runs the business logic.'],
      [bold('Cache'), ' is checked before the ', bold('database'), '.'],
      ['The ', bold('response'), ' retraces the same hops.'],
    ]),
    code('bash', [
      'curl https://api.example.com/v1/orders/42 \\',
      '  -H "Authorization: Bearer $TOKEN"',
    ].join('\n')),
  ]);

  frameCells(b, 'Edge', 1, 1.5, 2, 1.5);
  frameCells(b, 'Backend', 3, 0, 5, 3);

  const client = comp(b, 'user', 0, 1.5, 'Client', 'Browser or app');
  const dns = comp(b, 'external', 0, 3, 'DNS', 'Resolves hostname');
  const cdn = comp(b, 'cdn', 1, 1.5, 'CDN', 'TLS, edge cache');
  const lb = comp(b, 'loadbalancer', 2, 1.5, 'Load balancer', 'Health checks');
  const gw = comp(b, 'gateway', 3, 1.5, 'API gateway', 'Auth, rate limit');
  const limiter = comp(b, 'cache', 3, 0, 'Rate limiter', 'Token bucket');
  const authn = comp(b, 'auth', 3, 3, 'Auth', 'Verifies JWT');
  const svc = comp(b, 'backend', 4, 1.5, 'Service', 'Business logic');
  const cache = comp(b, 'cache', 4, 3, 'Cache', 'Redis');
  const db = comp(b, 'database', 5, 1.5, 'Database', 'PostgreSQL');
  b.add(makeSticky(X(1), Y(3), { text: 'Response path: the reply retraces every hop, and the CDN may cache it.', color: 'amber' }));

  const e1 = b.link(client, dns, dashed('resolve'));
  const e2 = b.link(client, cdn, 'HTTPS');
  const e3 = b.link(cdn, lb, 'miss');
  const e4 = b.link(lb, gw, 'forward');
  const e5 = b.link(gw, limiter, 'quota');
  const e6 = b.link(gw, authn, 'verify');
  const e7 = b.link(gw, svc, 'route');
  const e8 = b.link(svc, cache, 'get / set');
  const e9 = b.link(svc, db, 'SQL');

  b.flow('Life of a request', [
    step('Resolve the hostname', 'The client asks DNS where api.example.com lives and gets the address of the nearest edge.', client, e1, dns),
    step('Connect to the edge', 'A TLS connection is opened to the CDN, which answers immediately if it holds a fresh cached copy.', client, e2, cdn),
    step('Balance the load', 'On a cache miss the request goes to the load balancer, which picks a healthy instance.', cdn, e3, lb),
    step('Enter the gateway', 'The gateway is the single front door for every API route.', lb, e4, gw),
    step('Authenticate and rate limit', 'The token is verified and the caller is checked against its quota. Failures return 401 or 429 here.', gw, e5, limiter, e6, authn),
    step('Route to the service', 'The gateway forwards the request, with the caller identity attached, to the owning service.', gw, e7, svc),
    step('Check the cache', 'The service looks for a cached result first to avoid hitting the database.', svc, e8, cache),
    step('Query the database', 'On a miss it runs the SQL query and writes the result back to the cache.', svc, e9, db),
    step('Send the response', 'The JSON response travels back through the gateway, load balancer and CDN to the client.', svc, e7, gw, e4, lb, e3, cdn, e2, client),
  ]);
  return finish('API request lifecycle', b);
}

function dbSchema(): Doc {
  const b = board('Schema');
  b.add(note(0, 40, 360, 190, [
    h(1, 'Database schema'),
    p('An e-commerce data model. Each block is a table; arrows point from the "one" side to the "many" side of a relationship.'),
  ]));
  b.add(note(0, 300, 360, 520, [
    h(2, 'Sample DDL'),
    ul([
      ['Money is stored as integer ', bold('cents'), ', never floats.'],
      ['Every foreign key gets an index.'],
    ]),
    code('sql', [
      'CREATE TABLE orders (',
      '  id uuid PRIMARY KEY,',
      '  user_id uuid NOT NULL',
      '    REFERENCES users (id),',
      "  status text NOT NULL DEFAULT 'pending',",
      '  total_cents integer NOT NULL,',
      '  placed_at timestamptz DEFAULT now()',
      ');',
      '',
      'CREATE INDEX orders_user_idx',
      '  ON orders (user_id, placed_at DESC);',
    ].join('\n')),
  ]));

  // Table grid: 280px-wide blocks, 440px column pitch, 420px row pitch (heights are measured at runtime).
  const TW = 280;
  const TH = 300;
  const tx = (col: number) => 540 + col * 440;
  const ty = (row: number) => 80 + row * 420;
  const tbl = (col: number, row: number, name: string, cols: Array<[string, string, string]>) =>
    b.add(note(tx(col), ty(row), TW, 60 + (cols.length + 1) * 38, [
      h(3, name),
      table(['Column', 'Type', 'Key'], cols.map(([n, t, k]) => [c(n), t, k])),
    ], { fontSize: 14 }));
  const group = (text: string, c0: number, c1: number) =>
    b.add(makeFrame(tx(c0) - 40, ty(0) - 40, tx(c1) - tx(c0) + TW + 80, ty(1) - ty(0) + TH + 80, { text }));

  group('Customers', 0, 0);
  group('Orders', 1, 2);
  group('Catalog', 3, 3);

  const users = tbl(0, 0, 'users', [
    ['id', 'uuid', 'PK'], ['email', 'text', 'UQ'], ['name', 'text', ''], ['created_at', 'timestamptz', ''],
  ]);
  const addresses = tbl(0, 1, 'addresses', [
    ['id', 'uuid', 'PK'], ['user_id', 'uuid', 'FK'], ['line1', 'text', ''], ['city', 'text', ''], ['country', 'char(2)', ''],
  ]);
  const orders = tbl(1, 0, 'orders', [
    ['id', 'uuid', 'PK'], ['user_id', 'uuid', 'FK'], ['status', 'text', ''], ['total_cents', 'integer', ''], ['placed_at', 'timestamptz', ''],
  ]);
  const payments = tbl(1, 1, 'payments', [
    ['id', 'uuid', 'PK'], ['order_id', 'uuid', 'FK'], ['provider', 'text', ''], ['amount_cents', 'integer', ''], ['status', 'text', ''],
  ]);
  const items = tbl(2, 0, 'order_items', [
    ['id', 'uuid', 'PK'], ['order_id', 'uuid', 'FK'], ['product_id', 'uuid', 'FK'], ['quantity', 'integer', ''], ['unit_cents', 'integer', ''],
  ]);
  const products = tbl(3, 0, 'products', [
    ['id', 'uuid', 'PK'], ['category_id', 'uuid', 'FK'], ['sku', 'text', 'UQ'], ['name', 'text', ''], ['price_cents', 'integer', ''],
  ]);
  const categories = tbl(3, 1, 'categories', [
    ['id', 'uuid', 'PK'], ['parent_id', 'uuid', 'FK'], ['name', 'text', ''],
  ]);

  const oneToMany: Partial<ConnectorEl> = { text: '1 — N', endHead: 'arrow', routing: 'elbow' };
  b.link(users, orders, oneToMany);
  b.link(users, addresses, oneToMany);
  b.link(orders, items, oneToMany);
  b.link(orders, payments, oneToMany);
  b.link(products, items, oneToMany);
  b.link(categories, products, oneToMany);
  return finish('Database schema', b);
}

function cicd(): Doc {
  const b = board('Pipeline');
  intro(b, 'CI/CD pipeline',
    'From a pushed commit to a monitored production release. Automated gates stop bad builds early; a manual approval guards production.');
  notes(b, 600, [
    h(2, 'Pipeline as code'),
    ul([
      ['Every image is tagged with the commit ', bold('SHA'), ' so any build can be redeployed.'],
      ['Production deploys wait for a ', bold('reviewer'), '.'],
    ]),
    code('yaml', [
      'name: ci',
      'on:',
      '  push:',
      '    branches: [main]',
      'jobs:',
      '  build-test:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '      - run: npm ci && npm test',
      '      - run: docker build -t app:$SHA .',
      '      - run: docker push app:$SHA',
      '  deploy:',
      '    needs: build-test',
      '    environment: production',
      '    steps:',
      '      - run: ./deploy.sh $SHA',
    ].join('\n')),
  ]);

  const cx = (col: number) => 600 + col * 290;
  const cy = (row: number) => 130 + row * 210;
  b.add(makeFrame(cx(0) - 125, cy(0) - 90, 3 * 290 + 250, 180, { text: 'Continuous integration' }));
  b.add(makeFrame(cx(4) - 125, cy(0) - 90, 290 + 250, 2 * 210 + 180, { text: 'Continuous delivery' }));

  const commit = shape(b, 'pill', cx(0), cy(0), 'Commit pushed', 'gray');
  const build = shape(b, 'rect', cx(1), cy(0), 'Build', 'blue');
  const tests = shape(b, 'rect', cx(2), cy(0), 'Unit tests', 'blue');
  const gate1 = shape(b, 'diamond', cx(3), cy(0), 'Tests pass?', 'amber');
  const image = shape(b, 'rect', cx(4), cy(0), 'Build image', 'violet');
  const registry = shape(b, 'rect', cx(5), cy(0), 'Push to registry', 'violet');
  const notify = shape(b, 'rect', cx(3), cy(1), 'Notify developer', 'red');
  const gate2 = shape(b, 'diamond', cx(4), cy(1), 'Approved?', 'amber');
  const staging = shape(b, 'rect', cx(5), cy(1), 'Deploy to staging', 'teal');
  const prod = shape(b, 'rect', cx(4), cy(2), 'Deploy production', 'green');
  const monitor = shape(b, 'pill', cx(5), cy(2), 'Monitor', 'green');

  const e1 = b.link(commit, build, 'webhook');
  const e2 = b.link(build, tests, 'artifact');
  const e3 = b.link(tests, gate1, 'report');
  const e4 = b.link(gate1, image, 'Yes');
  const e5 = b.link(gate1, notify, { text: 'No', color: 'red' });
  const e6 = b.link(image, registry, 'tag :sha');
  const e7 = b.link(registry, staging, 'deploy');
  const e8 = b.link(staging, gate2, 'smoke tests');
  const e9 = b.link(gate2, notify, { text: 'No', color: 'red' });
  const e10 = b.link(gate2, prod, 'Yes');
  const e11 = b.link(prod, monitor, 'observe');

  b.flow('Pipeline run', [
    step('A commit is pushed', 'Pushing to main fires a webhook that starts a new pipeline run.', commit, e1, build),
    step('Build', 'Dependencies are installed and the project is compiled into a build artifact.', build, e2, tests),
    step('Run the tests', 'Unit tests run against the fresh build and publish a report.', tests, e3, gate1),
    step('Fail fast', 'If any test fails the run stops here and the author is notified straight away.', gate1, e5, notify),
    step('Package the image', 'Passing builds are packaged as a container image, tagged with the commit SHA and pushed to the registry.', gate1, e4, image, e6, registry),
    step('Deploy to staging', 'The new image is rolled out to staging, an environment that mirrors production.', registry, e7, staging),
    step('Wait for approval', 'Smoke tests run automatically, then a reviewer approves or rejects the release.', staging, e8, gate2, e9),
    step('Ship to production', 'An approved release is rolled out gradually to production.', gate2, e10, prod),
    step('Watch the rollout', 'Dashboards and alerts are watched after the deploy; a spike in errors triggers a rollback.', prod, e11, monitor),
  ]);
  return finish('CI/CD pipeline', b);
}

function userJourney(): Doc {
  const b = board('Journey');
  intro(b, 'User journey',
    'How a new customer moves from first hearing about the product to using it every week. Each column is a stage; notes capture pain points and opportunities.');
  notes(b, 330, [
    h(2, 'Reading the map'),
    ul([
      [bold('Boxes'), ' are what the user does, top to bottom, then on to the next stage.'],
      [bold('Pink notes'), ' are pain points to fix.'],
      [bold('Green notes'), ' are opportunities to test.'],
    ]),
    h(3, 'Metrics to watch'),
    ol(['Visitor → sign-up rate', 'Time to first diagram', 'Week-4 retention']),
  ]);

  const stages: Array<{ name: string; color: Color; a: string; z: string; noteColor: Color; note: string; next: string }> = [
    { name: 'Discover', color: 'blue', a: 'Sees a launch post', z: 'Visits landing page', noteColor: 'green', note: 'Opportunity: show a 60-second demo above the fold.', next: 'signs up' },
    { name: 'Sign up', color: 'violet', a: 'Clicks "Start free"', z: 'Verifies email', noteColor: 'pink', note: 'Pain point: 30% drop off waiting for the verification email.', next: 'confirmed' },
    { name: 'Onboard', color: 'teal', a: 'Picks a template', z: 'Builds first diagram', noteColor: 'green', note: 'Opportunity: start from a sample so the canvas is never empty.', next: 'first value' },
    { name: 'Activate', color: 'green', a: 'Records a walkthrough', z: 'Shares the link', noteColor: 'green', note: 'Aha moment: a teammate replays the flow without a meeting.', next: 'comes back' },
    { name: 'Retain', color: 'amber', a: 'Opens weekly digest', z: 'Invites the team', noteColor: 'pink', note: 'Pain point: no reminder when a diagram goes stale.', next: '' },
  ];

  const fx = (i: number) => 480 + i * 300;
  const steps: StepSpec[] = [];
  let prev: { z: El; label: string } | null = null;
  for (const [i, s] of stages.entries()) {
    b.add(makeFrame(fx(i), 70, 240, 520, { text: s.name, color: s.color }));
    const a = b.add(makeShape('rect', fx(i) + 30, 110, 180, 64, { text: s.a, color: s.color, fill: 'tint' }));
    const z = b.add(makeShape('rect', fx(i) + 30, 250, 180, 64, { text: s.z, color: s.color, fill: 'tint' }));
    const sticky = b.add(makeSticky(fx(i) + 30, 380, { text: s.note, color: s.noteColor }));
    const targets: Ref[] = [];
    if (prev) targets.push(b.link(prev.z, a, prev.label));
    targets.push(a, b.link(a, z), z, sticky);
    steps.push({ title: s.name, body: `${s.a}, then ${s.z.charAt(0).toLowerCase()}${s.z.slice(1)}. ${s.note}`, targets });
    prev = { z, label: s.next };
  }
  b.flow('Customer journey', steps);
  return finish('User journey', b);
}

function decisionTree(): Doc {
  const b = board('Decision tree');
  intro(b, 'Decision tree',
    'Which datastore should I use? Answer each question from the top and follow the Yes / No branch until you reach a recommendation.');
  notes(b, 380, [
    h(2, 'How to use it'),
    ol([
      'Start with how the data is shaped, not with a product name.',
      'Stop at the first recommendation you reach.',
      'When in doubt, pick the relational default and revisit later.',
    ]),
    h(3, 'Good to know'),
    ul([
      [bold('Diamonds'), ' are questions, ', bold('pills'), ' are answers.'],
      ['Most systems end up with two stores: one source of truth plus a cache or index.'],
    ]),
  ]);

  const cx = (col: number) => 620 + col * 290;
  const L = [110, 290, 500, 710, 920] as const;
  const Q: [number, number] = [220, 120];
  const A: [number, number] = [200, 60];
  b.add(makeFrame(cx(0) - 140, L[2] - 100, 290 + 280, L[3] - L[2] + 170, { text: 'Relational' }));
  b.add(makeFrame(cx(3) - 140, L[2] - 100, 1.5 * 290 + 280, L[4] - L[2] + 170, { text: 'Non-relational' }));

  const start = shape(b, 'pill', cx(2), L[0], 'Choosing a datastore', 'gray', [220, 56]);
  const q1 = shape(b, 'diamond', cx(2), L[1], 'Relational data with joins?', 'blue', Q);
  const q2 = shape(b, 'diamond', cx(0.5), L[2], 'Analytics over huge tables?', 'blue', Q);
  const q3 = shape(b, 'diamond', cx(3.5), L[2], 'Lookups by a single key?', 'violet', Q);
  const warehouse = shape(b, 'pill', cx(0), L[3], 'ClickHouse / BigQuery', 'green', A);
  const postgres = shape(b, 'pill', cx(1), L[3], 'PostgreSQL / MySQL', 'green', A);
  const keyValue = shape(b, 'pill', cx(3), L[3], 'Redis / DynamoDB', 'green', A);
  const q4 = shape(b, 'diamond', cx(4), L[3], 'Text or semantic search?', 'violet', Q);
  const search = shape(b, 'pill', cx(3.5), L[4], 'Search / vector index', 'green', A);
  const documents = shape(b, 'pill', cx(4.5), L[4], 'Document store', 'green', A);

  b.link(start, q1);
  b.link(q1, q2, 'Yes');
  b.link(q1, q3, 'No');
  b.link(q2, warehouse, 'Yes');
  b.link(q2, postgres, 'No');
  b.link(q3, keyValue, 'Yes');
  b.link(q3, q4, 'No');
  b.link(q4, search, 'Yes');
  b.link(q4, documents, 'No');
  return finish('Decision tree', b);
}

export const TEMPLATES: Template[] = [
  { id: 'blank', name: 'Blank canvas', description: 'Start from an empty board.', icon: FileIcon, build: () => makeDoc('Untitled') },
  { id: 'system-architecture', name: 'System architecture', description: 'Three-tier web system with cache, queue and workers.', icon: Network, build: systemArchitecture },
  { id: 'microservices', name: 'Microservices', description: 'Gateway, services with their own data, and an event bus.', icon: Boxes, build: microservices },
  { id: 'rag-pipeline', name: 'RAG pipeline', description: 'Ingestion and query paths for retrieval-augmented AI.', icon: Sparkles, build: ragPipeline },
  { id: 'auth-flow', name: 'Authentication flow', description: 'Login, token issue and an authenticated request.', icon: ShieldCheck, build: authFlow },
  { id: 'api-lifecycle', name: 'API request lifecycle', description: 'Every hop from client to database and back.', icon: Waypoints, build: apiLifecycle },
  { id: 'db-schema', name: 'Database schema', description: 'E-commerce tables with relationships and DDL.', icon: Database, build: dbSchema },
  { id: 'cicd', name: 'CI/CD pipeline', description: 'Commit to production with test and approval gates.', icon: GitBranch, build: cicd },
  { id: 'user-journey', name: 'User journey', description: 'Stages, actions, pain points and opportunities.', icon: Route, build: userJourney },
  { id: 'decision-tree', name: 'Decision tree', description: 'Yes / no questions leading to a recommendation.', icon: Split, build: decisionTree },
];
