import {
  AppWindow, Server, Waypoints, Database, Zap, ListOrdered, Globe, ShieldCheck, Boxes, HardDrive,
  User, Cpu, Network, Radio, Sparkles, Shapes, FileText, Scissors, Binary, Search, ArrowDownWideNarrow,
  MessageSquareText, Smartphone, Cog, Activity, Cloud, GitBranch, Container, type LucideIcon,
} from 'lucide-react';
import type { Color } from '@/types';

export interface CatalogItem {
  id: string;
  label: string;
  icon: LucideIcon;
  color: Color;
  category: 'Clients' | 'Compute' | 'Data' | 'Networking' | 'AI & RAG' | 'Platform';
  keywords?: string;
}

/** Architecture component catalogue. `id` is stored on ComponentEl.kind. */
export const CATALOG: CatalogItem[] = [
  { id: 'user', label: 'User', icon: User, color: 'gray', category: 'Clients', keywords: 'client person actor' },
  { id: 'frontend', label: 'Frontend App', icon: AppWindow, color: 'blue', category: 'Clients', keywords: 'web spa react browser ui' },
  { id: 'mobile', label: 'Mobile App', icon: Smartphone, color: 'blue', category: 'Clients', keywords: 'ios android phone' },

  { id: 'backend', label: 'Backend Service', icon: Server, color: 'violet', category: 'Compute', keywords: 'api app server' },
  { id: 'microservice', label: 'Microservice', icon: Boxes, color: 'violet', category: 'Compute', keywords: 'service' },
  { id: 'server', label: 'Server', icon: Cpu, color: 'gray', category: 'Compute', keywords: 'vm host machine instance' },
  { id: 'worker', label: 'Worker', icon: Cog, color: 'violet', category: 'Compute', keywords: 'job background cron consumer' },
  { id: 'container', label: 'Container', icon: Container, color: 'teal', category: 'Compute', keywords: 'docker pod kubernetes' },

  { id: 'database', label: 'Database', icon: Database, color: 'green', category: 'Data', keywords: 'sql postgres mysql db store' },
  { id: 'cache', label: 'Cache', icon: Zap, color: 'amber', category: 'Data', keywords: 'redis memcached' },
  { id: 'queue', label: 'Message Queue', icon: ListOrdered, color: 'orange', category: 'Data', keywords: 'kafka rabbitmq sqs pubsub broker events' },
  { id: 'storage', label: 'Cloud Storage', icon: HardDrive, color: 'teal', category: 'Data', keywords: 's3 blob bucket files object' },

  { id: 'gateway', label: 'API Gateway', icon: Waypoints, color: 'pink', category: 'Networking', keywords: 'ingress router proxy' },
  { id: 'loadbalancer', label: 'Load Balancer', icon: Network, color: 'pink', category: 'Networking', keywords: 'lb nginx alb' },
  { id: 'cdn', label: 'CDN', icon: Radio, color: 'teal', category: 'Networking', keywords: 'edge cloudfront cache static' },
  { id: 'external', label: 'External API', icon: Globe, color: 'gray', category: 'Networking', keywords: 'third party saas webhook stripe' },
  { id: 'auth', label: 'Auth Service', icon: ShieldCheck, color: 'red', category: 'Networking', keywords: 'authentication oauth identity login jwt sso' },

  { id: 'llm', label: 'AI Model', icon: Sparkles, color: 'violet', category: 'AI & RAG', keywords: 'llm gpt claude inference model' },
  { id: 'vectordb', label: 'Vector Database', icon: Shapes, color: 'green', category: 'AI & RAG', keywords: 'pinecone pgvector embeddings index' },
  { id: 'documents', label: 'Documents', icon: FileText, color: 'gray', category: 'AI & RAG', keywords: 'source knowledge base files corpus' },
  { id: 'chunker', label: 'Chunker', icon: Scissors, color: 'orange', category: 'AI & RAG', keywords: 'split text ingestion' },
  { id: 'embedding', label: 'Embedding Model', icon: Binary, color: 'blue', category: 'AI & RAG', keywords: 'embed encoder vectors' },
  { id: 'retriever', label: 'Retriever', icon: Search, color: 'teal', category: 'AI & RAG', keywords: 'search similarity top-k' },
  { id: 'reranker', label: 'Reranker', icon: ArrowDownWideNarrow, color: 'amber', category: 'AI & RAG', keywords: 'rank relevance cross-encoder' },
  { id: 'prompt', label: 'Prompt Builder', icon: MessageSquareText, color: 'pink', category: 'AI & RAG', keywords: 'context template augment' },

  { id: 'cloud', label: 'Cloud / Region', icon: Cloud, color: 'blue', category: 'Platform', keywords: 'aws gcp azure provider' },
  { id: 'cicd', label: 'CI/CD', icon: GitBranch, color: 'orange', category: 'Platform', keywords: 'pipeline build deploy git actions' },
  { id: 'monitoring', label: 'Monitoring', icon: Activity, color: 'red', category: 'Platform', keywords: 'logs metrics tracing observability alerts' },
];

export const CATALOG_BY_ID: Record<string, CatalogItem> = Object.fromEntries(CATALOG.map((c) => [c.id, c]));
export const CATEGORIES = ['Clients', 'Compute', 'Data', 'Networking', 'AI & RAG', 'Platform'] as const;
