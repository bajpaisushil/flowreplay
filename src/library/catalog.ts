import {
  AppWindow, Server, Waypoints, Database, Zap, ListOrdered, Globe, ShieldCheck, Boxes, HardDrive,
  User, Cpu, Network, Radio, Sparkles, Shapes, FileText, Scissors, Binary, Search, ArrowDownWideNarrow,
  MessageSquareText, Smartphone, Cog, Activity, Cloud, GitBranch, Container, MessagesSquare, Mail, BellRing,
  Webhook, CreditCard, FolderGit2, ChartColumn, SquareFunction, CalendarClock, TextSearch, Warehouse, Waves,
  Signpost, BrickWall, KeyRound, Box, Bot, Wrench, Cable, Compass, Monitor, Router, Code, ChartPie, Share2,
  Clapperboard, Video, SquareKanban, PenTool, Contact, Headset, ShoppingCart, Newspaper, MapPin, Bitcoin, Brain,
  ToggleRight, Package, FileCode, FlaskConical, type LucideIcon,
} from 'lucide-react';
import type { Color } from '@/types';

export const CATEGORIES = ['Clients', 'Compute', 'Data', 'Networking', 'Integrations', 'Apps & SaaS', 'AI & RAG', 'Platform'] as const;

export interface CatalogItem {
  id: string;
  label: string;
  icon: LucideIcon;
  color: Color;
  category: (typeof CATEGORIES)[number];
  /** Extra search terms: synonyms and well-known products of this kind. */
  keywords?: string;
}

/** Architecture component catalogue. `id` is stored on ComponentEl.kind. */
export const CATALOG: CatalogItem[] = [
  { id: 'user', label: 'User', icon: User, color: 'gray', category: 'Clients', keywords: 'client person actor customer' },
  { id: 'frontend', label: 'Frontend App', icon: AppWindow, color: 'blue', category: 'Clients', keywords: 'web spa react next vue angular svelte browser ui website' },
  { id: 'browser', label: 'Browser', icon: Compass, color: 'blue', category: 'Clients', keywords: 'chrome firefox safari edge web client' },
  { id: 'desktop', label: 'Desktop App', icon: Monitor, color: 'blue', category: 'Clients', keywords: 'windows macos linux electron tauri native' },
  { id: 'iot', label: 'IoT Device', icon: Router, color: 'teal', category: 'Clients', keywords: 'sensor device embedded raspberry pi arduino edge hardware' },
  { id: 'mobile', label: 'Mobile App', icon: Smartphone, color: 'blue', category: 'Clients', keywords: 'ios android phone flutter react native' },

  { id: 'backend', label: 'Backend Service', icon: Server, color: 'violet', category: 'Compute', keywords: 'api app server node express django rails spring fastapi' },
  { id: 'microservice', label: 'Microservice', icon: Boxes, color: 'violet', category: 'Compute', keywords: 'service' },
  { id: 'server', label: 'Server', icon: Cpu, color: 'gray', category: 'Compute', keywords: 'vm host machine instance ec2' },
  { id: 'worker', label: 'Worker', icon: Cog, color: 'violet', category: 'Compute', keywords: 'job background consumer processor' },
  { id: 'function', label: 'Serverless Function', icon: SquareFunction, color: 'orange', category: 'Compute', keywords: 'lambda cloud function edge faas workers' },
  { id: 'scheduler', label: 'Scheduler', icon: CalendarClock, color: 'gray', category: 'Compute', keywords: 'cron timer schedule airflow orchestrator' },
  { id: 'language', label: 'Language / Runtime', icon: Code, color: 'violet', category: 'Compute', keywords: 'programming code runtime python javascript typescript go rust java' },
  { id: 'container', label: 'Container', icon: Container, color: 'teal', category: 'Compute', keywords: 'docker pod kubernetes k8s' },

  { id: 'database', label: 'Database', icon: Database, color: 'green', category: 'Data', keywords: 'sql postgres postgresql mysql mongodb mongo dynamodb nosql sqlite db store supabase firebase' },
  { id: 'cache', label: 'Cache', icon: Zap, color: 'amber', category: 'Data', keywords: 'redis memcached valkey' },
  { id: 'queue', label: 'Message Queue', icon: ListOrdered, color: 'orange', category: 'Data', keywords: 'kafka rabbitmq sqs pubsub nats broker events bus' },
  { id: 'storage', label: 'Cloud Storage', icon: HardDrive, color: 'teal', category: 'Data', keywords: 's3 gcs r2 blob bucket files object' },
  { id: 'search', label: 'Search Engine', icon: TextSearch, color: 'amber', category: 'Data', keywords: 'elasticsearch opensearch algolia meilisearch full-text index' },
  { id: 'warehouse', label: 'Data Warehouse', icon: Warehouse, color: 'blue', category: 'Data', keywords: 'snowflake bigquery redshift clickhouse olap lake analytics' },
  { id: 'stream', label: 'Stream Processor', icon: Waves, color: 'teal', category: 'Data', keywords: 'flink spark kinesis streaming etl pipeline' },

  { id: 'bi', label: 'BI / Dashboards', icon: ChartPie, color: 'orange', category: 'Data', keywords: 'business intelligence reporting tableau power bi looker charts' },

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

  { id: 'social', label: 'Social Platform', icon: Share2, color: 'blue', category: 'Apps & SaaS', keywords: 'social media network feed posts share' },
  { id: 'media', label: 'Video & Streaming', icon: Clapperboard, color: 'red', category: 'Apps & SaaS', keywords: 'video music streaming media player' },
  { id: 'meeting', label: 'Video Calls', icon: Video, color: 'blue', category: 'Apps & SaaS', keywords: 'meeting conference call zoom meet' },
  { id: 'pm', label: 'Project Management', icon: SquareKanban, color: 'violet', category: 'Apps & SaaS', keywords: 'tickets issues tasks kanban jira trello' },
  { id: 'design', label: 'Design Tool', icon: PenTool, color: 'pink', category: 'Apps & SaaS', keywords: 'figma ui ux mockup whiteboard' },
  { id: 'crm', label: 'CRM', icon: Contact, color: 'blue', category: 'Apps & SaaS', keywords: 'customers sales leads salesforce hubspot' },
  { id: 'support', label: 'Customer Support', icon: Headset, color: 'teal', category: 'Apps & SaaS', keywords: 'helpdesk tickets live chat zendesk intercom' },
  { id: 'commerce', label: 'E-commerce', icon: ShoppingCart, color: 'green', category: 'Apps & SaaS', keywords: 'shop store cart marketplace orders' },
  { id: 'cms', label: 'CMS', icon: Newspaper, color: 'gray', category: 'Apps & SaaS', keywords: 'content management headless blog website' },
  { id: 'maps', label: 'Maps / Location', icon: MapPin, color: 'red', category: 'Apps & SaaS', keywords: 'geo location gps routing places' },
  { id: 'blockchain', label: 'Blockchain', icon: Bitcoin, color: 'amber', category: 'Apps & SaaS', keywords: 'crypto web3 wallet chain token smart contract' },

  { id: 'llm', label: 'AI Model', icon: Sparkles, color: 'violet', category: 'AI & RAG', keywords: 'llm gpt openai claude anthropic gemini inference model' },
  { id: 'agent', label: 'AI Agent', icon: Bot, color: 'violet', category: 'AI & RAG', keywords: 'assistant orchestrator planner bot' },
  { id: 'tools', label: 'Tools / MCP', icon: Wrench, color: 'gray', category: 'AI & RAG', keywords: 'tool function calling mcp plugins actions' },
  { id: 'vectordb', label: 'Vector Database', icon: Shapes, color: 'green', category: 'AI & RAG', keywords: 'pinecone pgvector qdrant weaviate chroma milvus embeddings index' },
  { id: 'ml', label: 'ML Platform', icon: Brain, color: 'violet', category: 'AI & RAG', keywords: 'machine learning training notebook model pytorch tensorflow' },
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
  { id: 'iac', label: 'Infrastructure as Code', icon: FileCode, color: 'violet', category: 'Platform', keywords: 'terraform provisioning config ansible pulumi' },
  { id: 'registry', label: 'Package Registry', icon: Package, color: 'orange', category: 'Platform', keywords: 'packages artifacts images npm docker registry' },
  { id: 'testing', label: 'Testing', icon: FlaskConical, color: 'green', category: 'Platform', keywords: 'tests e2e unit qa api testing' },
  { id: 'flags', label: 'Feature Flags', icon: ToggleRight, color: 'green', category: 'Platform', keywords: 'experiments a/b rollout toggles' },
  { id: 'custom', label: 'Custom Component', icon: Box, color: 'gray', category: 'Platform', keywords: 'generic other blank service' },
];

export const CATALOG_BY_ID: Record<string, CatalogItem> = Object.fromEntries(CATALOG.map((c) => [c.id, c]));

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
  // integrations
  ...service('chat', 'Slack', 'Microsoft Teams', 'Discord', 'Telegram', 'WhatsApp', 'Google Chat', 'Mattermost', 'Rocket.Chat', 'Signal',
    'Messenger', 'WeChat', 'LINE', 'Viber', 'Matrix', 'Zulip'),
  ...service('email', 'SendGrid', 'Amazon SES', 'Mailgun', 'Postmark', 'Resend', 'Gmail', 'Outlook', 'Mailchimp', 'Brevo', 'Mailjet',
    'SparkPost', 'Customer.io', 'Proton Mail'),
  ...service('sms', 'Twilio', 'Firebase Cloud Messaging', 'Amazon SNS', 'OneSignal', 'Vonage', 'MessageBird', 'Plivo'),
  ...service('payment', 'Stripe', 'PayPal', 'Razorpay', 'Adyen', 'Square', 'Braintree', 'Paddle', 'Apple Pay', 'Google Pay', 'Visa',
    'Mastercard', 'American Express', 'Klarna', 'Mollie', 'Wise', 'Revolut', 'Alipay', 'Venmo', 'Cash App', 'Payoneer', 'Lemon Squeezy',
    'Chargebee', 'Paytm', 'PhonePe', 'UPI'),
  ...service('repo', 'GitHub', 'GitLab', 'Bitbucket', 'Gitea', 'Azure DevOps', 'Codeberg', 'Git'),
  ...service('analytics', 'Segment', 'PostHog', 'Mixpanel', 'Amplitude', 'Google Analytics', 'Hotjar', 'Heap', 'Matomo', 'Plausible',
    'FullStory', 'LogRocket', 'Microsoft Clarity', 'Adobe Analytics', 'Pendo', 'Google Tag Manager'),
  ...service('external', 'Zapier', 'Make', 'n8n', 'IFTTT', 'Airtable', 'Google Sheets', 'Typeform', 'Calendly', 'DocuSign', 'Google Forms',
    'Google Workspace', 'Microsoft 365', 'Google Calendar', 'Plaid', 'RapidAPI', 'Google', 'Apple', 'Microsoft', 'Meta', 'Adobe',
    'Atlassian', 'Cisco', 'IBM', 'Intel', 'Samsung', 'Uber', 'Airbnb', 'Lyft', 'DoorDash', 'Swiggy', 'Zomato', 'Booking.com'),
  ...service('documents', 'Notion', 'Confluence', 'Google Drive', 'SharePoint', 'Google Docs', 'Google Slides', 'Microsoft Word',
    'Microsoft Excel', 'Microsoft PowerPoint', 'Obsidian', 'Coda', 'Evernote'),

  // apps & saas
  ...service('social', 'Facebook', 'Instagram', 'X', 'LinkedIn', 'TikTok', 'Reddit', 'Pinterest', 'Snapchat', 'Threads', 'Mastodon',
    'Bluesky', 'Medium', 'DEV Community', 'Hacker News', 'Product Hunt', 'Quora', 'Tumblr', 'Stack Overflow'),
  ...service('media', 'YouTube', 'Netflix', 'Spotify', 'Twitch', 'Vimeo', 'SoundCloud', 'Apple Music', 'Mux', 'Wistia', 'Plex',
    'Prime Video', 'Disney+', 'Dailymotion'),
  ...service('meeting', 'Zoom', 'Google Meet', 'Webex', 'Skype', 'Jitsi', 'Whereby'),
  ...service('pm', 'Jira', 'Trello', 'Asana', 'Linear', 'monday.com', 'ClickUp', 'Basecamp', 'Todoist', 'YouTrack', 'Shortcut'),
  ...service('design', 'Figma', 'Sketch', 'Adobe XD', 'Canva', 'Framer', 'Miro', 'InVision', 'Zeplin', 'Adobe Photoshop',
    'Adobe Illustrator', 'Excalidraw', 'Lucidchart', 'Blender'),
  ...service('crm', 'Salesforce', 'HubSpot', 'Zoho', 'Pipedrive', 'Microsoft Dynamics 365'),
  ...service('support', 'Zendesk', 'Intercom', 'Freshdesk', 'Help Scout', 'Crisp', 'Drift', 'LiveChat', 'Tawk.to'),
  ...service('commerce', 'Shopify', 'WooCommerce', 'Magento', 'BigCommerce', 'PrestaShop', 'Medusa', 'Saleor', 'Amazon', 'eBay', 'Etsy',
    'Flipkart'),
  ...service('cms', 'WordPress', 'Contentful', 'Sanity', 'Strapi', 'Ghost', 'Drupal', 'Webflow', 'Wix', 'Squarespace', 'Joomla',
    'Payload CMS', 'Storyblok', 'Prismic', 'DatoCMS', 'Directus', 'Hygraph'),
  ...service('maps', 'Google Maps', 'Mapbox', 'OpenStreetMap', 'HERE', 'Leaflet'),
  ...service('blockchain', 'Ethereum', 'Bitcoin', 'Solana', 'Polygon', 'MetaMask', 'Coinbase', 'Binance', 'Chainlink', 'Alchemy',
    'Infura', 'WalletConnect'),

  // data
  ...service('database', 'PostgreSQL', 'MySQL', 'MariaDB', 'MongoDB', 'DynamoDB', 'SQLite', 'Cassandra', 'CockroachDB', 'Oracle Database',
    'SQL Server', 'Neo4j', 'InfluxDB', 'TimescaleDB', 'Supabase', 'Firebase', 'Firestore', 'Amazon RDS', 'Amazon Aurora', 'PlanetScale',
    'Neon', 'Cosmos DB', 'Couchbase', 'CouchDB', 'ArangoDB', 'SurrealDB', 'Turso', 'Fauna', 'RavenDB', 'Realm', 'ScyllaDB',
    'YugabyteDB', 'TiDB', 'SingleStore', 'DuckDB', 'Cloud Spanner', 'Cloud SQL', 'Azure SQL Database', 'IBM Db2', 'Amazon DocumentDB',
    'Amazon Neptune', 'Xata'),
  ...service('cache', 'Redis', 'Memcached', 'Amazon ElastiCache', 'Upstash', 'Varnish', 'Hazelcast', 'Dragonfly', 'KeyDB', 'Valkey'),
  ...service('queue', 'Kafka', 'RabbitMQ', 'Amazon SQS', 'NATS', 'Google Pub/Sub', 'Amazon EventBridge', 'Azure Service Bus', 'BullMQ',
    'Apache Pulsar', 'Redpanda', 'ActiveMQ', 'ZeroMQ', 'MQTT', 'Mosquitto', 'Amazon MQ', 'Azure Event Hubs', 'Confluent', 'Inngest',
    'Trigger.dev'),
  ...service('storage', 'Amazon S3', 'Google Cloud Storage', 'Azure Blob Storage', 'Cloudflare R2', 'MinIO', 'Cloudinary', 'Dropbox',
    'Box', 'OneDrive', 'iCloud', 'Backblaze', 'Wasabi', 'IPFS', 'DigitalOcean Spaces'),
  ...service('search', 'Elasticsearch', 'OpenSearch', 'Algolia', 'Meilisearch', 'Typesense', 'Apache Solr', 'Vespa', 'Google Search',
    'Bing', 'Brave Search', 'DuckDuckGo'),
  ...service('warehouse', 'Snowflake', 'BigQuery', 'Redshift', 'ClickHouse', 'Databricks', 'Amazon Athena', 'AWS Glue', 'Azure Synapse',
    'Apache Hive', 'Apache Hadoop', 'Presto', 'Trino', 'Apache Druid', 'Apache Pinot', 'Apache Iceberg', 'Firebolt', 'MotherDuck'),
  ...service('stream', 'Apache Flink', 'Apache Spark', 'Amazon Kinesis', 'dbt', 'Apache Beam', 'Apache Storm', 'Apache NiFi', 'Airbyte',
    'Fivetran', 'Debezium', 'Materialize'),
  ...service('bi', 'Tableau', 'Power BI', 'Looker', 'Looker Studio', 'Metabase', 'Apache Superset', 'Redash', 'Qlik'),

  // compute
  ...service('backend', 'Node.js', 'Express', 'NestJS', 'Django', 'FastAPI', 'Flask', 'Ruby on Rails', 'Spring Boot', 'Laravel',
    'ASP.NET', 'GraphQL API', 'gRPC Service', 'Hono', 'Fastify', 'Koa', 'Phoenix', 'Gin', 'Quarkus', 'Micronaut', 'Symfony', 'AdonisJS',
    'tRPC', 'Apollo GraphQL', 'Ktor', 'Prisma', 'Hasura', 'Appwrite', 'PocketBase', 'Convex', 'Nhost', 'AWS Amplify', 'AWS AppSync'),
  ...service('frontend', 'React', 'Next.js', 'Vue', 'Angular', 'Svelte', 'Remix', 'Astro', 'Nuxt', 'SvelteKit', 'Gatsby', 'SolidJS',
    'Qwik', 'Ember.js', 'Preact', 'Alpine.js', 'htmx', 'jQuery', 'Tailwind CSS', 'Bootstrap', 'Material UI', 'Chakra UI', 'shadcn/ui',
    'Redux', 'TanStack', 'Vite', 'Webpack', 'Babel', 'esbuild', 'Turborepo', 'Nx', 'Three.js', 'D3.js', 'Lit'),
  ...service('mobile', 'iOS App', 'Android App', 'Flutter', 'React Native', 'Expo', 'Ionic', 'Capacitor', 'Jetpack Compose', 'SwiftUI',
    '.NET MAUI', 'Xamarin', 'App Store', 'Google Play', 'Kotlin Multiplatform'),
  ...service('desktop', 'Windows', 'macOS', 'Linux', 'Electron', 'Tauri', 'Qt'),
  ...service('browser', 'Google Chrome', 'Firefox', 'Safari', 'Microsoft Edge', 'Brave', 'Opera'),
  ...service('iot', 'Raspberry Pi', 'Arduino', 'Espressif', 'AWS IoT Core', 'Azure IoT Hub', 'Home Assistant', 'Amazon Alexa',
    'Google Home'),
  ...service('language', 'JavaScript', 'TypeScript', 'Python', 'Go', 'Rust', 'Java', 'Kotlin', 'Swift', 'C#', 'C++', 'C', 'PHP', 'Ruby',
    'Elixir', 'Erlang', 'Scala', 'Dart', 'Haskell', 'Clojure', 'R', 'Julia', 'Lua', 'Perl', 'Zig', 'Deno', 'Bun', 'WebAssembly',
    'Solidity', 'Bash', 'PowerShell'),
  ...service('worker', 'Celery', 'Sidekiq', 'Hangfire'),
  ...service('scheduler', 'Airflow', 'Temporal', 'AWS Step Functions', 'Dagster', 'Prefect', 'Argo Workflows'),
  ...service('function', 'AWS Lambda', 'Cloudflare Workers', 'Vercel Functions', 'Google Cloud Functions', 'Azure Functions',
    'Netlify Functions', 'Deno Deploy', 'Supabase Edge Functions'),
  ...service('container', 'Kubernetes', 'Docker', 'Amazon ECS', 'Amazon EKS', 'Google Cloud Run', 'AWS Fargate', 'Podman', 'OpenShift',
    'Rancher', 'Nomad', 'Google Kubernetes Engine', 'Azure Kubernetes Service', 'k3s', 'containerd'),
  ...service('server', 'Amazon EC2', 'Ubuntu', 'Debian', 'Red Hat', 'CentOS', 'Alpine Linux', 'Windows Server', 'Apache HTTP Server',
    'Apache Tomcat', 'Caddy', 'Google Compute Engine', 'Azure Virtual Machines', 'Amazon Lightsail'),

  // networking
  ...service('gateway', 'Kong', 'Apigee', 'AWS API Gateway', 'Istio', 'Envoy', 'Tyk', 'KrakenD', 'Azure API Management'),
  ...service('loadbalancer', 'NGINX', 'HAProxy', 'Traefik', 'AWS ALB', 'Linkerd', 'Consul'),
  ...service('cdn', 'Cloudflare', 'CloudFront', 'Fastly', 'Akamai', 'Bunny.net', 'KeyCDN', 'jsDelivr', 'Imgix'),
  ...service('dns', 'Route 53', 'Cloudflare DNS', 'Namecheap', 'GoDaddy', 'DNSimple', 'Porkbun'),
  ...service('firewall', 'AWS WAF', 'Cloudflare WAF', 'Fortinet', 'Palo Alto Networks', 'Zscaler', 'CrowdStrike', 'Snyk',
    "Let's Encrypt", 'WireGuard', 'OpenVPN', 'Tailscale', 'Imperva'),
  ...service('realtime', 'Socket.IO', 'Pusher', 'Ably', 'PubNub', 'Liveblocks', 'SignalR'),
  ...service('auth', 'Auth0', 'Okta', 'Amazon Cognito', 'Clerk', 'Keycloak', 'Firebase Auth', 'Microsoft Entra ID', 'Supabase Auth',
    'Auth.js', 'Passport', 'Stytch', 'WorkOS', 'Ory', 'FusionAuth', 'OAuth', 'OpenID', 'JSON Web Tokens', 'Kinde', 'Descope'),

  // ai
  ...service('llm', 'OpenAI', 'Claude', 'Anthropic', 'Gemini', 'Mistral', 'Llama', 'Amazon Bedrock', 'Azure OpenAI', 'Hugging Face',
    'Ollama', 'Cohere', 'Perplexity', 'Replicate', 'Together AI', 'Groq', 'Fireworks AI', 'DeepSeek', 'Qwen', 'Grok', 'Kimi', 'MiniMax',
    'Stability AI', 'Midjourney', 'ElevenLabs', 'GitHub Copilot', 'Cursor', 'Vertex AI', 'OpenRouter', 'LM Studio', 'vLLM', 'Cerebras',
    'NVIDIA'),
  ...service('agent', 'LangChain', 'LangGraph', 'LlamaIndex', 'CrewAI', 'AutoGen', 'Semantic Kernel', 'Haystack', 'Vercel AI SDK',
    'Dify', 'Flowise', 'Mastra'),
  ...service('tools', 'Model Context Protocol', 'Firecrawl', 'Tavily', 'Browserbase'),
  ...service('vectordb', 'Pinecone', 'pgvector', 'Qdrant', 'Weaviate', 'Chroma', 'Milvus', 'LanceDB', 'Zilliz', 'Turbopuffer'),
  ...service('ml', 'TensorFlow', 'PyTorch', 'Keras', 'scikit-learn', 'Jupyter', 'Google Colab', 'Kaggle', 'MLflow', 'Weights & Biases',
    'Amazon SageMaker', 'Azure Machine Learning', 'Ray', 'Kubeflow', 'ONNX', 'pandas', 'NumPy', 'OpenCV', 'Streamlit', 'Gradio',
    'Roboflow'),

  // platform
  ...service('cloud', 'AWS', 'Google Cloud', 'Azure', 'Vercel', 'Netlify', 'Heroku', 'Render', 'Fly.io', 'DigitalOcean', 'Railway',
    'Linode', 'Vultr', 'Hetzner', 'OVHcloud', 'Oracle Cloud', 'IBM Cloud', 'Alibaba Cloud', 'Tencent Cloud', 'Scaleway',
    'Cloudflare Pages', 'GitHub Pages', 'Firebase Hosting', 'Koyeb', 'Google App Engine', 'Azure App Service', 'AWS Elastic Beanstalk'),
  ...service('cicd', 'GitHub Actions', 'GitLab CI', 'Jenkins', 'CircleCI', 'Argo CD', 'Travis CI', 'Bitrise', 'Buildkite', 'Drone',
    'TeamCity', 'Bamboo', 'Spinnaker', 'Flux', 'Tekton', 'AWS CodePipeline', 'Azure Pipelines', 'Google Cloud Build', 'Codemagic',
    'Fastlane', 'Semaphore', 'Dagger', 'Renovate', 'Dependabot'),
  ...service('iac', 'Terraform', 'Pulumi', 'Ansible', 'Chef', 'Puppet', 'AWS CloudFormation', 'AWS CDK', 'Helm', 'Packer', 'Vagrant',
    'Crossplane', 'OpenTofu', 'SaltStack'),
  ...service('monitoring', 'Datadog', 'Grafana', 'Prometheus', 'Sentry', 'New Relic', 'Splunk', 'Kibana', 'OpenTelemetry', 'PagerDuty',
    'CloudWatch', 'Elastic', 'Logstash', 'Fluentd', 'Fluent Bit', 'Jaeger', 'Zipkin', 'Grafana Loki', 'Honeycomb', 'Dynatrace',
    'AppDynamics', 'Rollbar', 'Bugsnag', 'Better Stack', 'Uptime Kuma', 'Pingdom', 'Statuspage', 'Opsgenie', 'Sumo Logic', 'Axiom',
    'Langfuse', 'LangSmith', 'Checkly', 'Nagios', 'Zabbix', 'VictoriaMetrics', 'Thanos'),
  ...service('secrets', 'HashiCorp Vault', 'AWS Secrets Manager', '1Password', 'Bitwarden', 'Doppler', 'Infisical', 'Azure Key Vault',
    'Google Secret Manager', 'AWS KMS', 'CyberArk'),
  ...service('flags', 'LaunchDarkly', 'Statsig', 'Unleash', 'Flagsmith', 'GrowthBook', 'Optimizely', 'ConfigCat', 'Split'),
  ...service('registry', 'npm', 'Yarn', 'pnpm', 'PyPI', 'Maven', 'Gradle', 'Docker Hub', 'GitHub Packages', 'JFrog Artifactory', 'Harbor',
    'Amazon ECR', 'NuGet', 'RubyGems', 'crates.io', 'Packagist', 'Homebrew'),
  ...service('testing', 'Jest', 'Vitest', 'Cypress', 'Playwright', 'Selenium', 'Puppeteer', 'Mocha', 'Testing Library', 'Storybook',
    'Postman', 'Insomnia', 'k6', 'Apache JMeter', 'BrowserStack', 'Sauce Labs', 'LambdaTest', 'SonarQube', 'Codecov', 'Chromatic',
    'pytest', 'JUnit', 'Appium'),
].filter((s) => CATALOG_BY_ID[s.kind]);

const POPULAR = [
  'Slack', 'Stripe', 'GitHub', 'PostgreSQL', 'MongoDB', 'Redis', 'Kafka', 'Amazon S3',
  'Elasticsearch', 'Auth0', 'Cloudflare', 'Kubernetes', 'AWS Lambda', 'Firebase', 'Twilio', 'Datadog',
];

/** The handful of products shown in the library without searching. */
export const POPULAR_SERVICES: NamedService[] = POPULAR.map((name) => SERVICES.find((s) => s.name === name)).filter(
  (s): s is NamedService => !!s,
);
