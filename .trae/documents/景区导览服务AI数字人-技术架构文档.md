## 1. 架构设计
```mermaid
flowchart LR
    A["游客前端界面 Next.js 15"] --> B["App Router 页面层"]
    B --> C["服务编排层 API Routes"]
    C --> D["会话服务 Chat Service"]
    C --> E["路线规划服务 Route Planner"]
    C --> F["知识检索服务 RAG Service"]
    C --> G["数字人驱动服务 Avatar Driver"]
    D --> H["大模型服务层 LLM Provider Router"]
    F --> I["向量检索 Supabase Vector"]
    F --> J["结构化知识表 PostgreSQL"]
    D --> K["会话记忆与用户画像"]
    G --> L["HeyGen 或 MiniMax 数字人 API"]
    D --> M["TTS / ASR 服务层"]
    M --> N["硅基流动 / 讯飞 / CosyVoice / Fish Speech"]
```

## 2. 技术说明
- 前端：`Next.js 15` + `React 19` + `TypeScript` + `Tailwind CSS` + `shadcn/ui`
- 状态管理：轻量本地状态使用 `zustand`，流式对话状态由页面级 hooks 管理
- 后端：基于 `Next.js App Router Route Handlers` 实现全栈接口
- 数据库：`Supabase PostgreSQL`
- 向量检索：优先使用 `Supabase Vector + pgvector`
- 大模型：支持 `DeepSeek-R1 / 通义千问 / Kimi / Claude-3.5` 可切换
- 数字人：优先接入 `HeyGen Streaming Avatar` 或 `MiniMax` 数字人接口
- 语音识别：`硅基流动` 或 `讯飞`
- 语音合成：`CosyVoice` / `Fish Speech` / 数字人平台内置 TTS
- 文档与数据源：来自 `示范景区公开资料包` 中的 Word 与 Excel 数据，用于知识结构化和初始入库

## 3. 路由定义
| 路由 | 用途 |
|------|------|
| `/` | 项目首页或重定向到主导览页 |
| `/dashboard` | 景区 AI 数字人主导览界面 |
| `/api/chat` | 多轮对话主接口，整合 RAG、记忆、LLM 与数字人驱动字段 |
| `/api/route-planning` | 路线规划接口，根据用户画像与当前位置生成推荐路线 |
| `/api/knowledge` | 知识检索接口，用于后台调试与前台辅助查询 |
| `/api/avatar/session` | 创建或获取数字人会话、token、stream 信息 |
| `/api/voice/asr` | 语音识别接口，接收音频并返回文本 |
| `/api/voice/tts` | 文本转语音接口，返回音频地址或二进制流 |

## 4. API 定义
### 4.1 对话接口 `POST /api/chat`
```ts
export type ChatMessage = {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp?: string;
};

export type UserContext = {
  scenicName?: string;
  language?: "zh" | "en" | "ja";
  currentLocation?: string;
  visitedSpots?: string[];
  interests?: string[];
  timeBudgetMinutes?: number;
  companions?: "solo" | "couple" | "family" | "elderly" | "group";
};

export type ChatRequest = {
  sessionId: string;
  input: string;
  messages: ChatMessage[];
  userContext?: UserContext;
  useVoice?: boolean;
};

export type RetrievedChunk = {
  id: string;
  title: string;
  content: string;
  score: number;
  source: string;
  category: "spot" | "history" | "story" | "practical" | "route";
};

export type AvatarDirective = {
  provider: "heygen" | "minimax" | "mock";
  status: "welcome" | "explain" | "recommend" | "route" | "remind" | "story" | "answer" | "closing";
  emotion: "warm" | "lively" | "professional" | "amazed" | "mysterious" | "caring";
  voice?: string;
  speakMode?: "tts" | "platform";
};

export type ChatResponse = {
  reply: string;
  locale: "zh" | "en" | "ja";
  summary?: string;
  suggestions: string[];
  routePlan?: {
    title: string;
    estimatedMinutes: number;
    stops: string[];
    tips: string[];
  };
  citations: RetrievedChunk[];
  updatedContext: UserContext;
  avatarDirective: AvatarDirective;
};
```

### 4.2 路线规划接口 `POST /api/route-planning`
```ts
export type RoutePlanningRequest = {
  sessionId: string;
  currentLocation?: string;
  interests?: string[];
  timeBudgetMinutes: number;
  companions?: string;
  visitedSpots?: string[];
};

export type RoutePlanningResponse = {
  routeName: string;
  estimatedMinutes: number;
  intensity: "low" | "medium" | "high";
  stops: Array<{
    name: string;
    highlight: string;
    stayMinutes: number;
  }>;
  reason: string;
  tips: string[];
};
```

### 4.3 知识检索接口 `POST /api/knowledge`
```ts
export type KnowledgeRequest = {
  query: string;
  topK?: number;
  language?: "zh" | "en" | "ja";
  categories?: string[];
};

export type KnowledgeResponse = {
  query: string;
  chunks: RetrievedChunk[];
};
```

## 5. 服务端架构图
```mermaid
flowchart TD
    A["Route Handler"] --> B["Controller 层参数校验"]
    B --> C["Application Service 业务编排"]
    C --> D["RAG Repository"]
    C --> E["Session Memory Repository"]
    C --> F["LLM Provider Adapter"]
    C --> G["Avatar Provider Adapter"]
    C --> H["Voice Provider Adapter"]
    D --> I["Supabase PostgreSQL / pgvector"]
    E --> I
    F --> J["DeepSeek / Qwen / Kimi / Claude"]
    G --> K["HeyGen / MiniMax"]
    H --> L["ASR / TTS 平台"]
```

## 6. 数据模型
### 6.1 数据模型定义
```mermaid
erDiagram
    scenic_spots ||--o{ knowledge_chunks : "contains"
    user_sessions ||--o{ chat_messages : "has"
    user_sessions ||--|| user_memories : "owns"
    user_sessions ||--o{ route_plans : "generates"

    scenic_spots {
        uuid id
        text name
        text category
        text intro
        text opening_hours
        text tips
        jsonb tags
    }

    knowledge_chunks {
        uuid id
        uuid scenic_spot_id
        text title
        text content
        text source_type
        text source_name
        vector embedding
        jsonb metadata
    }

    user_sessions {
        uuid id
        text session_token
        text language
        timestamptz created_at
        timestamptz updated_at
    }

    user_memories {
        uuid id
        uuid session_id
        text current_location
        jsonb visited_spots
        jsonb interests
        jsonb preferences
        jsonb companions
        int time_budget_minutes
        timestamptz updated_at
    }

    chat_messages {
        uuid id
        uuid session_id
        text role
        text content
        jsonb citations
        timestamptz created_at
    }

    route_plans {
        uuid id
        uuid session_id
        text title
        jsonb stops
        int estimated_minutes
        text intensity
        text reason
        timestamptz created_at
    }
```

### 6.2 数据定义语言
```sql
create extension if not exists vector;

create table if not exists scenic_spots (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text,
  intro text,
  opening_hours text,
  tips text,
  tags jsonb default '[]'::jsonb
);

create table if not exists knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  scenic_spot_id uuid,
  title text not null,
  content text not null,
  source_type text not null,
  source_name text not null,
  embedding vector(1536),
  metadata jsonb default '{}'::jsonb
);

create table if not exists user_sessions (
  id uuid primary key default gen_random_uuid(),
  session_token text not null unique,
  language text default 'zh',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists user_memories (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique,
  current_location text,
  visited_spots jsonb default '[]'::jsonb,
  interests jsonb default '[]'::jsonb,
  preferences jsonb default '{}'::jsonb,
  companions jsonb default '{}'::jsonb,
  time_budget_minutes int,
  updated_at timestamptz default now()
);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  role text not null,
  content text not null,
  citations jsonb default '[]'::jsonb,
  created_at timestamptz default now()
);

create table if not exists route_plans (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  title text not null,
  stops jsonb not null,
  estimated_minutes int not null,
  intensity text,
  reason text,
  created_at timestamptz default now()
);

create index if not exists idx_knowledge_chunks_embedding
on knowledge_chunks using ivfflat (embedding vector_cosine_ops);

create index if not exists idx_chat_messages_session_id
on chat_messages(session_id);

create index if not exists idx_route_plans_session_id
on route_plans(session_id);
```

## 7. RAG 架构设计
- 文档来源：`示范景区公开资料包` 中的景点结构化数据、历史文化资料、游客行为分析数据。
- 预处理方式：将 Word/Excel 文档统一抽取为结构化 JSON，字段包括景点名称、类别、简介、历史、传说、开放信息、推荐人群、拍照点、时长等。
- 切片策略：按“景点讲解块、实用信息块、故事传说块、路线推荐块”进行分块，每块控制在适合检索与语音播报的长度。
- 向量化策略：使用可切换 Embedding 模型，将文本向量写入 `knowledge_chunks.embedding`。
- 检索流程：意图识别 -> 查询改写 -> TopK 召回 -> 类别重排 -> 拼接上下文 -> 大模型生成。
- 安全策略：回答必须引用检索结果，未命中时明确说明“当前未检索到确切信息”，避免编造。

## 8. 数字人驱动设计
- 提供统一的 `Avatar Provider Adapter`，屏蔽不同数字人平台的调用差异。
- 响应结构中输出 `avatarDirective`，包含 `status`、`emotion`、`voice` 等字段，前端据此切换数字人表现。
- 平台优先级：
  1. `HeyGen`：适合比赛演示的流式数字人口播与视频形象展示。
  2. `MiniMax`：可作为替代数字人或语音表现方案。
  3. `mock`：本地开发回退模式，使用静态数字人 + TTS 音频。
- 降级机制：数字人流失败时，保留文本、语音播报和状态条，确保系统不因外部 API 故障中断演示。

## 9. 工程目录规划
| 目录 | 用途 |
|------|------|
| `app/dashboard` | 主导览页面 |
| `app/api/chat` | 对话接口 |
| `app/api/route-planning` | 路线规划接口 |
| `app/api/knowledge` | 知识检索接口 |
| `app/api/avatar/session` | 数字人会话接口 |
| `components/digital-human` | 数字人展示与控制组件 |
| `components/ui` | 通用 UI 组件 |
| `lib/rag` | 检索、切片、重排、向量查询 |
| `lib/prompts` | 系统提示词与多语言模板 |
| `lib/avatar` | 数字人 provider 适配层 |
| `lib/llm` | 大模型 provider 适配层 |
| `lib/voice` | ASR/TTS 适配层 |
| `lib/db` | Supabase 客户端与数据访问 |
| `text` | 原始知识文本、转换后的结构化文本或导出文件 |

## 10. 环境变量规划
```env
NEXT_PUBLIC_APP_NAME=景区导览服务AI数字人
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

LLM_PROVIDER=deepseek
OPENAI_API_KEY=
ANTHROPIC_API_KEY=

HEYGEN_API_KEY=
MINIMAX_API_KEY=

ASR_PROVIDER=siliconflow
ASR_API_KEY=
TTS_PROVIDER=cosyvoice
TTS_API_KEY=
```

## 11. 实施优先级
1. 初始化 Next.js 15 全栈工程与 UI 框架。
2. 完成主导览页 UI、系统提示词管理与 mock 数据闭环。
3. 建立 Supabase 表结构与知识库导入脚本。
4. 实现 `/api/chat`、`/api/knowledge`、`/api/route-planning`。
5. 接入真实大模型与数字人平台。
6. 增加语音、游览总结和多语言能力。
