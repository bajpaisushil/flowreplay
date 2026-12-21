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
/** Simple Icons metadata: brand colours, and titles to find a product whose slug differs from its name. */
const siData: { title: string; slug: string; hex: string; aliases?: { aka?: string[] } }[] = JSON.parse(readFileSync(new URL('../node_modules/simple-icons/data/simple-icons.json', import.meta.url), 'utf8'));
const siHex = new Map(siData.map((d) => [d.slug, d.hex]));
const siByTitle = new Map<string, string>();
for (const d of siData) for (const t of [d.title, ...(d.aliases?.aka ?? [])]) siByTitle.set(t.toLowerCase(), d.slug);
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
  'DynamoDB': 'logos:aws-dynamodb', 'Redshift': 'logos:aws-redshift', 'AWS': 'si:amazonwebservices',
  'Firebase': 'logos:firebase-icon', 'Firestore': 'logos:firebase-icon', 'Firebase Auth': 'logos:firebase-icon', 'Firebase Cloud Messaging': 'logos:firebase-icon',
  'Cloudflare': 'logos:cloudflare-icon', 'Cloudflare R2': 'logos:cloudflare-icon', 'Cloudflare DNS': 'logos:cloudflare-icon',
  'Cloudflare WAF': 'logos:cloudflare-icon', 'Cloudflare Workers': 'logos:cloudflare-workers-icon',
  'Azure': 'logos:microsoft-azure', 'Azure Functions': 'logos:azure-icon', 'Azure Service Bus': 'logos:azure-icon',
  'Azure Blob Storage': 'logos:azure-icon', 'Azure OpenAI': 'logos:azure-icon', 'Cosmos DB': 'logos:azure-icon',
  'Microsoft Entra ID': 'logos:microsoft-icon', 'Microsoft Teams': 'logos:microsoft-teams',
  'Outlook': 'si:microsoftoutlook#0078D4', 'SharePoint': 'si:microsoftsharepoint#0078D4', 'SQL Server': 'si:microsoftsqlserver#CC2927',
  'CockroachDB': 'si:cockroachlabs#6933FF', 'TimescaleDB': 'si:timescale#FDB515', 'BigQuery': 'si:googlebigquery#669DF6',
  'Hugging Face': 'lobe:huggingface-color', 'Jenkins': 'si:jenkins#D24939', 'Flask': 'si:flask#3BABC3', 'Oracle Database': 'si:oracle', 'pgvector': 'logos:postgresql',
  'Google Cloud': 'logos:google-cloud', 'Google Cloud Storage': 'logos:google-cloud', 'Google Cloud Functions': 'logos:google-cloud-functions',
  'Google Cloud Run': 'logos:google-cloud-run', 'Google Pub/Sub': 'logos:google-cloud', 'Google Analytics': 'logos:google-analytics',
  'Google Sheets': 'si:googlesheets#34A853', 'Google Maps': 'logos:google-maps', 'Google Drive': 'logos:google-drive', 'Gmail': 'logos:google-gmail',
  'ASP.NET': 'logos:dotnet', 'GraphQL API': 'logos:graphql', 'gRPC Service': 'logos:grpc', 'Node.js': 'logos:nodejs-icon',
  'Express': 'si:express', 'Next.js': 'logos:nextjs-icon', 'Vue': 'logos:vue', 'Ruby on Rails': 'si:rubyonrails', 'Spring Boot': 'logos:spring-icon',
  'iOS App': 'logos:apple', 'Android App': 'logos:android-icon', 'React Native': 'logos:react', 'Flutter': 'si:flutter',
  'Vercel': 'logos:vercel-icon', 'Vercel Functions': 'logos:vercel-icon', 'Traefik': 'logos:traefik-proxy-icon', 'NGINX': 'logos:nginx',
  'GitHub': 'logos:github-icon', 'GitHub Actions': 'logos:github-actions', 'GitLab': 'logos:gitlab-icon', 'GitLab CI': 'logos:gitlab-icon',
  'Argo CD': 'logos:argo-icon', 'HashiCorp Vault': 'logos:vault-icon', 'Terraform': 'logos:terraform-icon',
  'Gemini': 'logos:google-gemini-icon', 'Claude': 'logos:claude-icon', 'OpenAI': 'logos:openai-icon', 'Mistral': 'logos:mistral-ai-icon',
  'Llama': 'logos:meta-icon', 'LangGraph': 'logos:langchain-icon', 'Socket.IO': 'logos:socket-io',
  'Apache Flink': 'si:apacheflink#E6526F', 'Apache Spark': 'si:apachespark', 'Kafka': 'logos:kafka-icon', 'Kubernetes': 'logos:kubernetes',
  'Postmark': null, 'Plaid': null, 'Varnish': null, 'BullMQ': null, 'Ably': null,
  // products of a larger platform use the platform's mark
  'Azure SQL Database': 'logos:azure-icon', 'Azure Event Hubs': 'logos:azure-icon', 'Azure Synapse': 'logos:azure-icon',
  'Azure IoT Hub': 'logos:azure-icon', 'Azure Kubernetes Service': 'logos:azure-icon', 'Azure Virtual Machines': 'logos:azure-icon',
  'Azure API Management': 'logos:azure-icon', 'Azure Machine Learning': 'logos:azure-icon', 'Azure App Service': 'logos:azure-icon',
  'Azure Key Vault': 'logos:azure-icon', 'Cloud SQL': 'logos:google-cloud', 'Google Kubernetes Engine': 'logos:google-cloud',
  'Google Compute Engine': 'logos:google-cloud', 'Google App Engine': 'logos:google-cloud', 'Google Cloud Build': 'logos:google-cloud',
  'Google Secret Manager': 'logos:google-cloud', 'Cloud Spanner': 'si:googlecloudspanner', 'Looker Studio': 'si:googledatastudio',
  'Google Search': 'logos:google-icon', 'AWS IoT Core': 'si:amazonwebservices', 'Amazon SageMaker': 'si:amazonwebservices', 'AWS CDK': 'si:amazonwebservices',
  'Amazon ECR': 'si:amazonwebservices', 'Amazon Neptune': 'logos:aws-neptune', 'Amazon MQ': 'logos:aws-mq', 'Amazon Athena': 'logos:aws-athena',
  'Amazon Lightsail': 'logos:aws-lightsail', 'Microsoft 365': 'logos:microsoft-icon', 'OneDrive': 'logos:microsoft-onedrive',
  'Windows Server': 'logos:microsoft-windows-icon', 'Microsoft Dynamics 365': 'si:dynamics365', 'Adobe Analytics': 'logos:adobe-icon',
  'IBM Db2': 'si:ibm', 'Oracle Cloud': 'si:oracle', 'Tencent Cloud': 'lobe:tencent-color', 'OVHcloud': 'si:ovh',
  'Firebase Hosting': 'logos:firebase-icon', 'Supabase Auth': 'logos:supabase-icon', 'Supabase Edge Functions': 'logos:supabase-icon',
  'Netlify Functions': 'logos:netlify-icon', 'DigitalOcean Spaces': 'si:digitalocean', 'Docker Hub': 'logos:docker-icon',
  'GitHub Packages': 'logos:github-icon', 'JFrog Artifactory': 'logos:jfrog', 'crates.io': 'logos:rust', 'LangSmith': 'logos:langchain-icon',
  'Grafana Loki': 'logos:grafana', 'Argo Workflows': 'logos:argo-icon', 'SvelteKit': 'logos:svelte-icon', 'SwiftUI': 'logos:swift',
  '.NET MAUI': 'logos:dotnet', 'Kotlin Multiplatform': 'logos:kotlin-icon',
  // listed under another name
  'Plausible': 'si:plausibleanalytics', 'RapidAPI': 'si:rapid', 'DEV Community': 'si:devdotto', 'Hacker News': 'logos:ycombinator',
  'monday.com': 'logos:monday-icon', 'Lucidchart': 'si:lucid', 'YugabyteDB': 'logos:yugabyte-icon', 'Mosquitto': 'si:eclipsemosquitto',
  'Brave Search': 'logos:brave', 'Vertex AI': 'lobe:vertexai-color', 'LlamaIndex': 'logos:llama-index-icon', 'Mastra': 'lobe:mastra',
  'JUnit': 'si:junit5', 'SolidJS': 'si:solid', 'Google Workspace': 'logos:google-icon', 'Cassandra': 'si:apachecassandra', 'Maven': 'si:apachemaven', 'Groq': 'lobe:groq',
  'Fireworks AI': 'lobe:fireworks-color', 'Langfuse': 'lobe:langfuse-color', 'Vercel AI SDK': 'logos:vercel-icon', 'Uptime Kuma': 'si:uptimekuma', 'Apache HTTP Server': 'logos:apache',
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

/** `tile` is the background the logo sits on (white unless set); `color` fills single-colour logos. */
interface Glyph { w: number; h: number; body: string; color?: string; tile?: string }

/** Single-colour logos go on a tile of the brand colour, in white or black, whichever reads better. */
function onBrand(hex: string): Pick<Glyph, 'color' | 'tile'> {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return { tile: `#${hex}`, color: lum > 0.45 ? '#000000' : '#ffffff' };
}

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
  if (glyph && prefix === 'si') {
    const hex = color ?? siHex.get(name);
    Object.assign(glyph, hex ? onBrand(hex) : { color: '#1f2328' });
  }
  return glyph;
}

/** Very detailed artwork weighs too much for a 64px icon; the Simple Icons mark is used instead when there is one. */
const MAX_LOGO = 8_000;

/** Look a service up by name: the full-colour square "-icon" mark first, then the full logo, then Simple Icons. */
function guess(name: string): string | null {
  const dash = name.toLowerCase().replace(/\./g, '').replace(/\+/g, 'plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const flat = name.toLowerCase().replace(/\+/g, 'plus').replace(/\./g, 'dot').replace(/[^a-z0-9]+/g, '');
  const si = [siByTitle.get(name.toLowerCase()), flat, flat.replace(/dot/g, '')].find((n) => n && fromSet(simple, n));
  const logo = [`${dash}-icon`, dash, `${flat}-icon`, flat].find((n) => fromSet(logos, n));
  const art = logo ? fromSet(logos, logo)! : null;
  // a wide wordmark is unreadable at icon size: the square Simple Icons mark is used instead when there is one
  if (art && (!si || (art.body.length <= MAX_LOGO && art.w / art.h <= 1.5))) return `logos:${logo}`;
  return si ? `si:${si}` : null;
}

const glyphs: Glyph[] = [];
const glyphIndex = new Map<string, number>();
const entries: [id: string, name: string, glyph: number][] = [];
const missing: string[] = [];

function add(id: string, name: string, source: string | null) {
  if (entries.some((e) => e[0] === id)) throw new Error(`Two brands share the id "${id}" (${name})`);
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

export interface BrandGlyph { w: number; h: number; body: string; color?: string; tile?: string }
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
