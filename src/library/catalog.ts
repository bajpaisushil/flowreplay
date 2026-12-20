import {
  AppWindow, Server, Waypoints, Database, Zap, ListOrdered, Globe, ShieldCheck, Boxes, HardDrive,
  User, Cpu, Network, Radio, Sparkles, Shapes, FileText, Scissors, Binary, Search, ArrowDownWideNarrow,
  MessageSquareText, Smartphone, Cog, Activity, Cloud, GitBranch, Container, MessagesSquare, Mail, BellRing,
  Webhook, CreditCard, FolderGit2, ChartColumn, SquareFunction, CalendarClock, TextSearch, Warehouse, Waves,
  Signpost, BrickWall, KeyRound, Box, Bot, Wrench, Cable, type LucideIcon,
} from 'lucide-react';
import type { Color } from '@/types';

export interface CatalogItem {
  id: string;
  label: string;
  icon: LucideIcon;
  color: Color;
  category: 'Clients' | 'Compute' | 'Data' | 'Networking' | 'Integrations' | 'AI & RAG' | 'Platform';
  /** Extra search terms: synonyms and well-known products of this kind. */
  keywords?: string;
}

/** Architecture component catalogue. `id` is stored on ComponentEl.kind. */
export const CATALOG: CatalogItem[] = [
  { id: 'user', label: 'User', icon: User, color: 'gray', category: 'Clients', keywords: 'client person actor customer' },
  { id: 'frontend', label: 'Frontend App', icon: AppWindow, color: 'blue', category: 'Clients', keywords: 'web spa react next vue angular svelte browser ui website' },
  { id: 'mobile', label: 'Mobile App', icon: Smartphone, color: 'blue', category: 'Clients', keywords: 'ios android phone flutter react native' },

  { id: 'backend', label: 'Backend Service', icon: Server, color: 'violet', category: 'Compute', keywords: 'api app server node express django rails spring fastapi' },
  { id: 'microservice', label: 'Microservice', icon: Boxes, color: 'violet', category: 'Compute', keywords: 'service' },
  { id: 'server', label: 'Server', icon: Cpu, color: 'gray', category: 'Compute', keywords: 'vm host machine instance ec2' },
  { id: 'worker', label: 'Worker', icon: Cog, color: 'violet', category: 'Compute', keywords: 'job background consumer processor' },
  { id: 'function', label: 'Serverless Function', icon: SquareFunction, color: 'orange', category: 'Compute', keywords: 'lambda cloud function edge faas workers' },
  { id: 'scheduler', label: 'Scheduler', icon: CalendarClock, color: 'gray', category: 'Compute', keywords: 'cron timer schedule airflow orchestrator' },
  { id: 'container', label: 'Container', icon: Container, color: 'teal', category: 'Compute', keywords: 'docker pod kubernetes k8s' },

  { id: 'database', label: 'Database', icon: Database, color: 'green', category: 'Data', keywords: 'sql postgres postgresql mysql mongodb mongo dynamodb nosql sqlite db store supabase firebase' },
  { id: 'cache', label: 'Cache', icon: Zap, color: 'amber', category: 'Data', keywords: 'redis memcached valkey' },
  { id: 'queue', label: 'Message Queue', icon: ListOrdered, color: 'orange', category: 'Data', keywords: 'kafka rabbitmq sqs pubsub nats broker events bus' },
  { id: 'storage', label: 'Cloud Storage', icon: HardDrive, color: 'teal', category: 'Data', keywords: 's3 gcs r2 blob bucket files object' },
  { id: 'search', label: 'Search Engine', icon: TextSearch, color: 'amber', category: 'Data', keywords: 'elasticsearch opensearch algolia meilisearch full-text index' },
  { id: 'warehouse', label: 'Data Warehouse', icon: Warehouse, color: 'blue', category: 'Data', keywords: 'snowflake bigquery redshift clickhouse olap lake analytics' },
  { id: 'stream', label: 'Stream Processor', icon: Waves, color: 'teal', category: 'Data', keywords: 'flink spark kinesis streaming etl pipeline' },

  { id: 'gateway', label: 'API Gateway', icon: Waypoints, color: 'pink', category: 'Networking', keywords: 'ingress router proxy kong apigee' },
  { id: 'loadbalancer', label: 'Load Balancer', icon: Network, color: 'pink', category: 'Networking', keywords: 'lb nginx alb elb haproxy traefik' },
  { id: 'cdn', label: 'CDN', icon: Radio, color: 'teal', category: 'Networking', keywords: 'edge cloudfront cloudflare fastly akamai cache static' },
  { id: 'realtime', label: 'Realtime Server', icon: Cable, color: 'teal', category: 'Networking', keywords: 'websocket socket.io pusher ably sse live push stream' },
  { id: 'dns', label: 'DNS', icon: Signpost, color: 'gray', category: 'Networking', keywords: 'route53 domain resolver nameserver' },
  { id: 'firewall', label: 'Firewall / WAF', icon: BrickWall, color: 'red', category: 'Networking', keywords: 'waf security shield ddos' },
  { id: 'auth', label: 'Auth Service', icon: ShieldCheck, color: 'red', category: 'Networking', keywords: 'authentication oauth identity login jwt sso okta auth0 cognito clerk keycloak' },
  { id: 'external', label: 'External API', icon: Globe, color: 'gray', category: 'Networking', keywords: 'third party saas partner vendor' },

  { id: 'chat', label: 'Team Chat', icon: MessagesSquare, color: 'violet', category: 'Integrations', keywords: 'slack teams discord messaging channel chatops alerts' },
  { id: 'email', label: 'Email Service', icon: Mail, color: 'blue', category: 'Integrations', keywords: 'sendgrid ses mailgun postmark resend smtp mail' },
  { id: 'sms', label: 'SMS / Push', icon: BellRing, color: 'amber', category: 'Integrations', keywords: 'twilio notification push fcm apns text message' },
  { id: 'webhook', label: 'Webhook', icon: Webhook, color: 'teal', category: 'Integrations', keywords: 'callback event http hook' },
  { id: 'payment', label: 'Payment Provider', icon: CreditCard, color: 'green', category: 'Integrations', keywords: 'stripe paypal razorpay adyen billing checkout' },
  { id: 'repo', label: 'Git Repository', icon: FolderGit2, color: 'gray', category: 'Integrations', keywords: 'github gitlab bitbucket source code vcs' },
  { id: 'analytics', label: 'Analytics', icon: ChartColumn, color: 'orange', category: 'Integrations', keywords: 'segment mixpanel amplitude posthog tracking events ga' },

  { id: 'llm', label: 'AI Model', icon: Sparkles, color: 'violet', category: 'AI & RAG', keywords: 'llm gpt openai claude anthropic gemini inference model' },
  { id: 'agent', label: 'AI Agent', icon: Bot, color: 'violet', category: 'AI & RAG', keywords: 'assistant orchestrator planner bot' },
  { id: 'tools', label: 'Tools / MCP', icon: Wrench, color: 'gray', category: 'AI & RAG', keywords: 'tool function calling mcp plugins actions' },
  { id: 'vectordb', label: 'Vector Database', icon: Shapes, color: 'green', category: 'AI & RAG', keywords: 'pinecone pgvector qdrant weaviate chroma milvus embeddings index' },
  { id: 'documents', label: 'Documents', icon: FileText, color: 'gray', category: 'AI & RAG', keywords: 'source knowledge base files corpus' },
  { id: 'chunker', label: 'Chunker', icon: Scissors, color: 'orange', category: 'AI & RAG', keywords: 'split text ingestion' },
  { id: 'embedding', label: 'Embedding Model', icon: Binary, color: 'blue', category: 'AI & RAG', keywords: 'embed encoder vectors' },
  { id: 'retriever', label: 'Retriever', icon: Search, color: 'teal', category: 'AI & RAG', keywords: 'search similarity top-k' },
  { id: 'reranker', label: 'Reranker', icon: ArrowDownWideNarrow, color: 'amber', category: 'AI & RAG', keywords: 'rank relevance cross-encoder' },
  { id: 'prompt', label: 'Prompt Builder', icon: MessageSquareText, color: 'pink', category: 'AI & RAG', keywords: 'context template augment' },

  { id: 'cloud', label: 'Cloud / Region', icon: Cloud, color: 'blue', category: 'Platform', keywords: 'aws gcp azure vercel netlify provider' },
  { id: 'cicd', label: 'CI/CD', icon: GitBranch, color: 'orange', category: 'Platform', keywords: 'pipeline build deploy actions jenkins circleci' },
  { id: 'monitoring', label: 'Monitoring', icon: Activity, color: 'red', category: 'Platform', keywords: 'logs metrics tracing observability alerts datadog grafana prometheus sentry' },
  { id: 'secrets', label: 'Secrets Manager', icon: KeyRound, color: 'amber', category: 'Platform', keywords: 'vault kms keys credentials' },
  { id: 'custom', label: 'Custom Component', icon: Box, color: 'gray', category: 'Platform', keywords: 'generic other blank service' },
];

export const CATALOG_BY_ID: Record<string, CatalogItem> = Object.fromEntries(CATALOG.map((c) => [c.id, c]));
export const CATEGORIES = ['Clients', 'Compute', 'Data', 'Networking', 'Integrations', 'AI & RAG', 'Platform'] as const;

/** A well-known product, offered by name in library search and inserted as a component of `kind`. */
export interface NamedService {
  name: string;
  kind: string;
}

const service = (kind: string, ...names: string[]): NamedService[] => names.map((name) => ({ name, kind }));

/**
 * Products people search for by name. They carry no logos: each one is inserted as the matching
 * generic component, labelled with the product name.
 */
export const SERVICES: NamedService[] = [
  ...service('chat', 'Slack', 'Microsoft Teams', 'Discord', 'Telegram', 'WhatsApp'),
  ...service('email', 'SendGrid', 'Amazon SES', 'Mailgun', 'Postmark', 'Resend', 'Gmail', 'Outlook'),
  ...service('sms', 'Twilio', 'Firebase Cloud Messaging', 'Amazon SNS', 'OneSignal'),
  ...service('payment', 'Stripe', 'PayPal', 'Razorpay', 'Adyen', 'Square', 'Braintree', 'Paddle'),
  ...service('repo', 'GitHub', 'GitLab', 'Bitbucket'),
  ...service('analytics', 'Segment', 'PostHog', 'Mixpanel', 'Amplitude', 'Google Analytics'),
  ...service('external', 'Salesforce', 'HubSpot', 'Shopify', 'Zendesk', 'Intercom', 'Jira', 'Zapier', 'Airtable', 'Google Sheets', 'Google Maps', 'Mapbox', 'Plaid'),
  ...service('documents', 'Notion', 'Confluence', 'Google Drive', 'SharePoint'),

  ...service('database', 'PostgreSQL', 'MySQL', 'MariaDB', 'MongoDB', 'DynamoDB', 'SQLite', 'Cassandra', 'CockroachDB', 'Oracle Database', 'SQL Server',
    'Neo4j', 'InfluxDB', 'TimescaleDB', 'Supabase', 'Firebase', 'Firestore', 'Amazon RDS', 'Amazon Aurora', 'PlanetScale', 'Neon', 'Cosmos DB'),
  ...service('cache', 'Redis', 'Memcached', 'Amazon ElastiCache', 'Upstash', 'Varnish'),
  ...service('queue', 'Kafka', 'RabbitMQ', 'Amazon SQS', 'NATS', 'Google Pub/Sub', 'Amazon EventBridge', 'Azure Service Bus', 'BullMQ'),
  ...service('storage', 'Amazon S3', 'Google Cloud Storage', 'Azure Blob Storage', 'Cloudflare R2', 'MinIO', 'Cloudinary'),
  ...service('search', 'Elasticsearch', 'OpenSearch', 'Algolia', 'Meilisearch', 'Typesense'),
  ...service('warehouse', 'Snowflake', 'BigQuery', 'Redshift', 'ClickHouse', 'Databricks'),
  ...service('stream', 'Apache Flink', 'Apache Spark', 'Amazon Kinesis', 'dbt'),

  ...service('backend', 'Node.js', 'Express', 'NestJS', 'Django', 'FastAPI', 'Flask', 'Ruby on Rails', 'Spring Boot', 'Laravel', 'ASP.NET', 'GraphQL API', 'gRPC Service'),
  ...service('frontend', 'React', 'Next.js', 'Vue', 'Angular', 'Svelte'),
  ...service('mobile', 'iOS App', 'Android App', 'Flutter', 'React Native'),
  ...service('worker', 'Celery', 'Sidekiq'),
  ...service('scheduler', 'Airflow', 'Temporal', 'AWS Step Functions'),
  ...service('function', 'AWS Lambda', 'Cloudflare Workers', 'Vercel Functions', 'Google Cloud Functions', 'Azure Functions'),
  ...service('container', 'Kubernetes', 'Docker', 'Amazon ECS', 'Amazon EKS', 'Google Cloud Run', 'AWS Fargate'),
  ...service('server', 'Amazon EC2'),

  ...service('gateway', 'Kong', 'Apigee', 'AWS API Gateway', 'Istio', 'Envoy'),
  ...service('loadbalancer', 'NGINX', 'HAProxy', 'Traefik', 'AWS ALB'),
  ...service('cdn', 'Cloudflare', 'CloudFront', 'Fastly', 'Akamai'),
  ...service('dns', 'Route 53', 'Cloudflare DNS'),
  ...service('firewall', 'AWS WAF', 'Cloudflare WAF'),
  ...service('realtime', 'Socket.IO', 'Pusher', 'Ably'),
  ...service('auth', 'Auth0', 'Okta', 'Amazon Cognito', 'Clerk', 'Keycloak', 'Firebase Auth', 'Microsoft Entra ID'),

  ...service('llm', 'OpenAI', 'Claude', 'Gemini', 'Mistral', 'Llama', 'Amazon Bedrock', 'Azure OpenAI', 'Hugging Face', 'Ollama', 'Cohere'),
  ...service('agent', 'LangChain', 'LangGraph'),
  ...service('vectordb', 'Pinecone', 'pgvector', 'Qdrant', 'Weaviate', 'Chroma', 'Milvus'),

  ...service('cloud', 'AWS', 'Google Cloud', 'Azure', 'Vercel', 'Netlify', 'Heroku', 'Render', 'Fly.io', 'DigitalOcean'),
  ...service('cicd', 'GitHub Actions', 'GitLab CI', 'Jenkins', 'CircleCI', 'Argo CD', 'Terraform'),
  ...service('monitoring', 'Datadog', 'Grafana', 'Prometheus', 'Sentry', 'New Relic', 'Splunk', 'Kibana', 'OpenTelemetry', 'PagerDuty', 'CloudWatch'),
  ...service('secrets', 'HashiCorp Vault', 'AWS Secrets Manager'),
].filter((s) => CATALOG_BY_ID[s.kind]);

const POPULAR = [
  'Slack', 'Stripe', 'GitHub', 'PostgreSQL', 'MongoDB', 'Redis', 'Kafka', 'Amazon S3',
  'Elasticsearch', 'Auth0', 'Cloudflare', 'Kubernetes', 'AWS Lambda', 'Firebase', 'Twilio', 'Datadog',
];

/** The handful of products shown in the library without searching. */
export const POPULAR_SERVICES: NamedService[] = POPULAR.map((name) => SERVICES.find((s) => s.name === name)).filter(
  (s): s is NamedService => !!s,
);
