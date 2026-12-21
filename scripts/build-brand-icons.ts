// Builds src/library/brandIcons.ts: the logos shown for named services and AI providers.
// `npm run brands:build` after adding a service to SERVICES in src/library/catalog.ts.
// Sources (dev dependencies, only the logos used are copied into the app):
//   logos:  @iconify-json/logos (Gil Barbara's SVG Logos, CC0)
//   si:     @iconify-json/simple-icons (Simple Icons, CC0; single-colour, tinted with the brand colour given)
//   lobe:   @lobehub/icons-static-svg (LobeHub AI icons, MIT)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { SERVICES } from '../src/library/catalog.ts';
import { brandId } from '../src/library/brandId.ts';

const require = createRequire(import.meta.url);
interface IconSet { width?: number; height?: number; icons: Record<string, { body: string; width?: number; height?: number }>; aliases?: Record<string, { parent: string }> }
const logos: IconSet = require('@iconify-json/logos/icons.json');
const simple: IconSet = require('@iconify-json/simple-icons/icons.json');
const lobeDir = new URL('../node_modules/@lobehub/icons-static-svg/icons/', import.meta.url);

/** Services whose logo is not found by name. `null` keeps the generic icon of their kind. */
const OVERRIDES: Record<string, string | null> = {
  'Amazon SES': 'logos:aws-ses', 'Amazon SNS': 'logos:aws-sns', 'Amazon S3': 'logos:aws-s3', 'Amazon SQS': 'logos:aws-sqs',
  'Amazon EC2': 'logos:aws-ec2', 'Amazon ECS': 'logos:aws-ecs', 'Amazon EKS': 'logos:aws-eks', 'Amazon RDS': 'logos:aws-rds',
  'Amazon Aurora': 'logos:aws-aurora', 'Amazon EventBridge': 'logos:aws-eventbridge', 'Amazon Kinesis': 'logos:aws-kinesis',
  'Amazon ElastiCache': 'logos:aws-elasticache', 'Amazon Cognito': 'logos:aws-cognito', 'Amazon Bedrock': 'logos:aws-bedrock',
  'AWS Lambda': 'logos:aws-lambda', 'AWS Fargate': 'logos:aws-fargate', 'AWS API Gateway': 'logos:aws-api-gateway',
  'AWS Step Functions': 'logos:aws-step-functions', 'AWS Secrets Manager': 'logos:aws-secrets-manager', 'AWS WAF': 'logos:aws-waf',
  'AWS ALB': 'logos:aws-elb', 'CloudFront': 'logos:aws-cloudfront', 'Route 53': 'logos:aws-route53', 'CloudWatch': 'logos:aws-cloudwatch',
  'DynamoDB': 'logos:aws-dynamodb', 'Redshift': 'logos:aws-redshift', 'AWS': 'logos:aws',
  'Firebase': 'logos:firebase-icon', 'Firestore': 'logos:firebase-icon', 'Firebase Auth': 'logos:firebase-icon', 'Firebase Cloud Messaging': 'logos:firebase-icon',
  'Cloudflare': 'logos:cloudflare-icon', 'Cloudflare R2': 'logos:cloudflare-icon', 'Cloudflare DNS': 'logos:cloudflare-icon',
  'Cloudflare WAF': 'logos:cloudflare-icon', 'Cloudflare Workers': 'logos:cloudflare-workers-icon',
  'Azure': 'logos:microsoft-azure', 'Azure Functions': 'logos:azure-icon', 'Azure Service Bus': 'logos:azure-icon',
  'Azure Blob Storage': 'logos:azure-icon', 'Azure OpenAI': 'logos:azure-icon', 'Cosmos DB': 'logos:azure-icon',
  'Microsoft Entra ID': 'logos:microsoft-icon', 'Microsoft Teams': 'logos:microsoft-teams',
  'Outlook': 'si:microsoftoutlook#0078D4', 'SharePoint': 'si:microsoftsharepoint#0078D4', 'SQL Server': 'si:microsoftsqlserver#CC2927',
  'CockroachDB': 'si:cockroachlabs#6933FF', 'TimescaleDB': 'si:timescale#FDB515', 'BigQuery': 'si:googlebigquery#669DF6',
  'Hugging Face': 'lobe:huggingface-color', 'Jenkins': 'si:jenkins#D24939', 'Flask': 'si:flask#3BABC3', 'Oracle Database': 'logos:oracle', 'pgvector': 'logos:postgresql',
  'Google Cloud': 'logos:google-cloud', 'Google Cloud Storage': 'logos:google-cloud', 'Google Cloud Functions': 'logos:google-cloud-functions',
  'Google Cloud Run': 'logos:google-cloud-run', 'Google Pub/Sub': 'logos:google-cloud', 'Google Analytics': 'logos:google-analytics',
  'Google Sheets': 'si:googlesheets#34A853', 'Google Maps': 'logos:google-maps', 'Google Drive': 'logos:google-drive', 'Gmail': 'logos:google-gmail',
  'ASP.NET': 'logos:dotnet', 'GraphQL API': 'logos:graphql', 'gRPC Service': 'logos:grpc', 'Node.js': 'logos:nodejs-icon',
  'Express': 'logos:express', 'Next.js': 'logos:nextjs-icon', 'Vue': 'logos:vue', 'Ruby on Rails': 'logos:rails', 'Spring Boot': 'logos:spring-icon',
  'iOS App': 'logos:apple', 'Android App': 'logos:android-icon', 'React Native': 'logos:react', 'Flutter': 'logos:flutter',
  'Vercel': 'logos:vercel-icon', 'Vercel Functions': 'logos:vercel-icon', 'Traefik': 'logos:traefik-proxy-icon', 'NGINX': 'logos:nginx',
  'GitHub': 'logos:github-icon', 'GitHub Actions': 'logos:github-actions', 'GitLab': 'logos:gitlab-icon', 'GitLab CI': 'logos:gitlab-icon',
  'Argo CD': 'logos:argo-icon', 'HashiCorp Vault': 'logos:vault-icon', 'Terraform': 'logos:terraform-icon',
  'Gemini': 'logos:google-gemini-icon', 'Claude': 'logos:claude-icon', 'OpenAI': 'logos:openai-icon', 'Mistral': 'logos:mistral-ai-icon',
  'Llama': 'logos:meta-icon', 'LangGraph': 'logos:langchain-icon', 'Socket.IO': 'logos:socket-io',
  'Apache Flink': 'si:apacheflink#E6526F', 'Apache Spark': 'logos:apache-spark', 'Kafka': 'logos:kafka-icon', 'Kubernetes': 'logos:kubernetes',
  'Postmark': null, 'Plaid': null, 'Varnish': null, 'BullMQ': null, 'Ably': null,
};

/** Logos for AI model providers, by brand id (model slugs map to these in src/library/brands.ts). */
const AI_BRANDS: [id: string, name: string, source: string][] = [
  ['grok', 'Grok', 'logos:grok-icon'], ['deepseek', 'DeepSeek', 'logos:deepseek-icon'], ['qwen', 'Qwen', 'logos:qwen-icon'],
  ['kimi', 'Kimi', 'logos:kimi-icon-clean'], ['zhipu', 'Z.ai (GLM)', 'lobe:zhipu-color'], ['minimax', 'MiniMax', 'logos:minimax-icon'],
  ['nvidia', 'NVIDIA', 'logos:nvidia'], ['perplexity', 'Perplexity', 'logos:perplexity-icon'], ['meta', 'Meta AI', 'logos:meta-icon'],
  ['microsoft', 'Microsoft', 'logos:microsoft-icon'], ['ibm', 'IBM', 'logos:ibm'], ['baidu', 'Baidu', 'lobe:baidu-color'],
  ['tencent', 'Tencent', 'lobe:tencent-color'], ['bytedance', 'ByteDance', 'lobe:bytedance-color'], ['stepfun', 'StepFun', 'lobe:stepfun-color'],
  ['xiaomi', 'Xiaomi MiMo', 'lobe:xiaomimimo'], ['upstage', 'Upstage', 'lobe:upstage-color'], ['sakana', 'Sakana AI', 'lobe:sakana-color'],
  ['nous', 'Nous Research', 'lobe:nousresearch'], ['reka', 'Reka', 'lobe:reka'], ['liquid', 'Liquid AI', 'lobe:liquid'],
  ['morph', 'Morph', 'lobe:morph-color'], ['gemma', 'Gemma', 'lobe:gemma-color'],
];

interface Glyph { w: number; h: number; body: string; color?: string }

function fromSet(set: IconSet, name: string): Glyph | null {
  const icon = set.icons[name] ?? (set.aliases?.[name] && set.icons[set.aliases[name].parent]);
  if (!icon) return null;
  return { w: icon.width ?? set.width ?? 16, h: icon.height ?? set.height ?? 16, body: icon.body };
}

function fromLobe(name: string): Glyph | null {
  let svg: string;
  try {
    svg = readFileSync(new URL(`${name}.svg`, lobeDir), 'utf8');
  } catch {
    return null;
  }
  const open = svg.match(/<svg([^>]*)>/);
  const box = open?.[1].match(/viewBox="([\d.\s-]+)"/)?.[1].trim().split(/\s+/).map(Number);
  if (!open || !box || box.length !== 4) return null;
  const fill = open[1].match(/\sfill="([^"]+)"/)?.[1];
  let body = svg.slice(open.index! + open[0].length, svg.lastIndexOf('</svg>')).replace(/<title>[\s\S]*?<\/title>/, '');
  if (fill) body = `<g fill="${fill}">${body}</g>`;
  if (box[0] || box[1]) body = `<g transform="translate(${-box[0]} ${-box[1]})">${body}</g>`;
  return { w: box[2], h: box[3], body };
}

function load(source: string): Glyph | null {
  const [, prefix, rest] = source.match(/^(\w+):(.+)$/) ?? [];
  const [name, color] = (rest ?? '').split('#');
  const glyph = prefix === 'logos' ? fromSet(logos, name) : prefix === 'si' ? fromSet(simple, name) : prefix === 'lobe' ? fromLobe(name) : null;
  if (glyph && color) glyph.color = `#${color}`;
  return glyph;
}

/** Look a service up by name: the square "-icon" mark first, then the full logo, then Simple Icons. */
function guess(name: string): string | null {
  const dash = name.toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const flat = name.toLowerCase().replace(/\./g, 'dot').replace(/[^a-z0-9]+/g, '');
  for (const n of [`${dash}-icon`, dash, `${flat}-icon`, flat]) if (fromSet(logos, n)) return `logos:${n}`;
  for (const n of [flat, flat.replace(/dot/g, '')]) if (fromSet(simple, n)) return `si:${n}`;
  return null;
}

const glyphs: Glyph[] = [];
const glyphIndex = new Map<string, number>();
const entries: [id: string, name: string, glyph: number][] = [];
const missing: string[] = [];

function add(id: string, name: string, source: string | null) {
  if (!source) return void missing.push(name);
  let i = glyphIndex.get(source);
  if (i === undefined) {
    const g = load(source);
    if (!g) return void missing.push(`${name} (${source} not found)`);
    i = glyphs.push(g) - 1;
    glyphIndex.set(source, i);
  }
  entries.push([id, name, i]);
}

for (const s of SERVICES) add(brandId(s.name), s.name, s.name in OVERRIDES ? OVERRIDES[s.name] : guess(s.name));
for (const [id, name, source] of AI_BRANDS) if (!entries.some((e) => e[0] === id)) add(id, name, source);

const out = new URL('../src/library/brandIcons.ts', import.meta.url);
writeFileSync(
  out,
  `// Generated by \`npm run brands:build\` (scripts/build-brand-icons.ts). Do not edit by hand.
// Logos: SVG Logos and Simple Icons (CC0), LobeHub icons (MIT). Trademarks belong to their owners.

export interface BrandGlyph { w: number; h: number; body: string; color?: string }
export interface Brand { name: string; glyph: BrandGlyph }

const G: BrandGlyph[] = [
${glyphs.map((g) => `  ${JSON.stringify(g)},`).join('\n')}
];

export const BRANDS: Record<string, Brand> = {
${entries.map(([id, name, i]) => `  ${JSON.stringify(id)}: { name: ${JSON.stringify(name)}, glyph: G[${i}] },`).join('\n')}
};
`,
);
const bytes = glyphs.reduce((n, g) => n + g.body.length, 0);
console.log(`Wrote ${entries.length} brands, ${glyphs.length} logos (${Math.round(bytes / 1024)} KB of SVG).`);
if (missing.length) console.log(`No logo (generic icon kept): ${missing.join(', ')}`);
