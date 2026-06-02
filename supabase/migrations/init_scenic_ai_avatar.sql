create extension if not exists pgcrypto;
create extension if not exists vector;

create table if not exists public.scenic_spots (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text,
  intro text,
  opening_hours text,
  tips text,
  tags jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_chunks (
  id text primary key,
  scenic_spot_name text,
  title text not null,
  category text not null,
  content text not null,
  source text not null,
  tags jsonb not null default '[]'::jsonb,
  embedding vector(1536),
  created_at timestamptz not null default now()
);

create table if not exists public.user_sessions (
  id uuid primary key default gen_random_uuid(),
  session_token text not null unique,
  language text default 'zh',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_memories (
  id uuid primary key default gen_random_uuid(),
  session_token text not null unique,
  current_location text,
  visited_spots jsonb not null default '[]'::jsonb,
  interests jsonb not null default '[]'::jsonb,
  time_budget_minutes int default 120,
  companions text default 'solo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_token text not null,
  role text not null,
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.route_plans (
  id uuid primary key default gen_random_uuid(),
  session_token text not null,
  title text not null,
  estimated_minutes int not null,
  intensity text not null,
  stops jsonb not null default '[]'::jsonb,
  reason text,
  tips jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_knowledge_chunks_category on public.knowledge_chunks(category);
create index if not exists idx_knowledge_chunks_spot on public.knowledge_chunks(scenic_spot_name);
create index if not exists idx_chat_messages_session on public.chat_messages(session_token, created_at desc);
create index if not exists idx_route_plans_session on public.route_plans(session_token, created_at desc);

alter table public.scenic_spots enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.user_sessions enable row level security;
alter table public.user_memories enable row level security;
alter table public.chat_messages enable row level security;
alter table public.route_plans enable row level security;

grant select on public.scenic_spots to anon, authenticated;
grant select on public.knowledge_chunks to anon, authenticated;
grant all privileges on public.user_sessions to authenticated;
grant all privileges on public.user_memories to authenticated;
grant all privileges on public.chat_messages to authenticated;
grant all privileges on public.route_plans to authenticated;

drop policy if exists "public read scenic spots" on public.scenic_spots;
create policy "public read scenic spots"
on public.scenic_spots
for select
to anon, authenticated
using (true);

drop policy if exists "public read knowledge chunks" on public.knowledge_chunks;
create policy "public read knowledge chunks"
on public.knowledge_chunks
for select
to anon, authenticated
using (true);

drop policy if exists "authenticated manage user sessions" on public.user_sessions;
create policy "authenticated manage user sessions"
on public.user_sessions
for all
to authenticated
using (true)
with check (true);

drop policy if exists "authenticated manage user memories" on public.user_memories;
create policy "authenticated manage user memories"
on public.user_memories
for all
to authenticated
using (true)
with check (true);

drop policy if exists "authenticated manage chat messages" on public.chat_messages;
create policy "authenticated manage chat messages"
on public.chat_messages
for all
to authenticated
using (true)
with check (true);

drop policy if exists "authenticated manage route plans" on public.route_plans;
create policy "authenticated manage route plans"
on public.route_plans
for all
to authenticated
using (true)
with check (true);

create or replace function public.search_knowledge_chunks(query_text text, limit_count int default 4)
returns table (
  id text,
  scenic_spot_name text,
  title text,
  category text,
  content text,
  source text,
  score double precision
)
language sql
stable
as $$
  with normalized as (
    select trim(coalesce(query_text, '')) as query
  )
  select
    kc.id,
    kc.scenic_spot_name,
    kc.title,
    kc.category,
    kc.content,
    kc.source,
    (
      case when lower(kc.title) like '%' || lower(normalized.query) || '%' then 4 else 0 end +
      case when lower(kc.content) like '%' || lower(normalized.query) || '%' then 3 else 0 end +
      case when exists (
        select 1
        from jsonb_array_elements_text(kc.tags) as tag(value)
        where lower(tag.value) like '%' || lower(normalized.query) || '%'
      ) then 2 else 0 end
    )::double precision as score
  from public.knowledge_chunks kc, normalized
  where normalized.query <> ''
    and (
      lower(kc.title) like '%' || lower(normalized.query) || '%'
      or lower(kc.content) like '%' || lower(normalized.query) || '%'
      or exists (
        select 1
        from jsonb_array_elements_text(kc.tags) as tag(value)
        where lower(tag.value) like '%' || lower(normalized.query) || '%'
      )
    )
  order by score desc, kc.title asc
  limit greatest(limit_count, 1);
$$;

insert into public.scenic_spots (name, category, intro, opening_hours, tips, tags)
values
  ('灵山大照壁', '入口景观', '景区入口处的标志性门户景观，以青石雕刻和赵朴初题字著称。', '全天开放', '适合入园合影与快速建立景区第一印象。', '["入口","打卡","照壁"]'::jsonb),
  ('五明桥', '桥梁景观', '连接入口与核心区的五座石桥，象征佛教五明智慧。', '全天开放', '适合拍摄桥影与香水海倒影。', '["桥景","香水海","智慧"]'::jsonb),
  ('佛足坛', '朝圣节点', '以佛足圣迹为核心意象的祈福与朝圣节点。', '全天开放', '适合讲解佛教象征意义和祈福文化。', '["祈福","朝圣","佛足"]'::jsonb),
  ('五智门', '核心门户', '进入灵山胜境核心区的重要标志，位于景区中轴线上。', '全天开放', '适合作为核心区仪式感转场点。', '["门户","中轴线","五方五佛"]'::jsonb),
  ('菩提大道', '景观步道', '连接五智门和九龙灌浴的禅意步道，两侧遍植菩提树。', '全天开放', '春季适合步行与拍照。', '["步道","菩提树","禅意"]'::jsonb),
  ('九龙灌浴', '动态演艺', '灵山胜境最具标志性的动态景观，再现佛陀诞生故事。', '以景区公告为准', '建议围绕演出场次安排路线。', '["表演","佛诞","祈福"]'::jsonb),
  ('灵山大佛', '核心地标', '景区标志性地标，朝圣和俯瞰太湖的重要核心景点。', '以景区公告为准', '登云道步行较多，注意体力安排。', '["地标","朝圣","抱佛脚"]'::jsonb),
  ('灵山梵宫', '艺术空间', '融合佛教艺术、建筑工艺和现代舞台技术的沉浸式场馆。', '以景区公告为准', '观看演出前建议确认当天场次。', '["梵宫","艺术","吉祥颂"]'::jsonb),
  ('五印坛城', '藏传佛教建筑', '展现藏传佛教文化的代表性建筑，适合静心体验。', '以景区公告为准', '适合建筑和宗教文化爱好者。', '["坛城","藏传佛教","转经"]'::jsonb)
on conflict (name) do update
set
  category = excluded.category,
  intro = excluded.intro,
  opening_hours = excluded.opening_hours,
  tips = excluded.tips,
  tags = excluded.tags,
  updated_at = now();

insert into public.knowledge_chunks (id, scenic_spot_name, title, category, content, source, tags)
values
  ('overview-001', null, '灵山胜境景区概况', 'history', '灵山胜境位于江苏无锡马山镇，处于太湖西北部，是国家5A级旅游景区，也是世界佛教论坛永久会址。景区以佛教文化、建筑艺术、朝圣体验和山水景观见长，被誉为东方佛国与太湖佛国。', '灵山胜境：历史、文化、景点特色与个性化游览指南.docx', '["概况","景区介绍","佛教文化","无锡","太湖"]'::jsonb),
  ('history-001', null, '小灵山的历史渊源', 'history', '灵山胜境的文化渊源可追溯到唐代贞观年间。资料中提到，玄奘法师西行归来途经马山，认为此地山形酷似印度灵鹫山，因此赐名小灵山，并嘱托弟子在此兴建道场，奠定了佛教文化根基。', '灵山胜境：历史、文化、景点特色与个性化游览指南.docx', '["历史","玄奘","小灵山","祥符禅寺"]'::jsonb),
  ('spot-001', '灵山大照壁', '灵山大照壁', 'spot', '灵山大照壁位于景区入口处，长39.8米、高7米，以青石雕刻而成，被誉为华夏第一壁。正面有赵朴初先生题写的鎏金灵山胜境四字，背面刻有《小灵山》诗，是游客入园后的第一处标志性打卡点。', '灵山胜境 景点结构化数据集.docx', '["入口","打卡","照壁","赵朴初"]'::jsonb),
  ('spot-002', '五明桥', '五明桥', 'spot', '五明桥位于大照壁北侧，横跨香水海，由5座石拱桥并列组成，是进入核心景区的必经之路。五桥象征佛教五明智慧，桥体多用汉白玉雕刻，适合拍摄桥影与水景同框画面。', '灵山胜境 景点结构化数据集.docx', '["步道","香水海","智慧","桥景"]'::jsonb),
  ('spot-003', '佛足坛', '佛足坛', 'story', '佛足坛位于五明桥北侧，陈列青铜佛足印。资料中提到佛足复刻了释迦牟尼真身脚印，足心刻有多种吉祥纹样，象征佛足所至、佛光普照，是朝圣和祈福的重要节点。', '灵山胜境 景点结构化数据集.docx', '["佛足坛","祈福","朝圣","佛教故事"]'::jsonb),
  ('spot-004', '五智门', '五智门', 'spot', '五智门是景区核心区门户，位于中轴线上。五门象征五方五佛，六柱对应六度波罗蜜，穿过此门意味着从凡俗之境进入禅意圣地，适合作为核心区仪式感转换点来讲解。', '灵山胜境 景点结构化数据集.docx', '["门户","中轴线","五方五佛","六度波罗蜜"]'::jsonb),
  ('spot-005', '菩提大道', '菩提大道', 'spot', '菩提大道连接五智门和九龙灌浴广场，两侧种植近百棵从印度引进的菩提树，形成安静的禅意步道。它既是通行步道，也是游客从喧闹过渡到沉浸式朝圣体验的重要情绪场。', '灵山胜境 景点结构化数据集.docx', '["步道","菩提树","禅意","中轴线"]'::jsonb),
  ('spot-006', '九龙灌浴', '九龙灌浴', 'story', '九龙灌浴是灵山胜境最具标志性的动态景观，以释迦牟尼诞生时九龙吐水的经典场景为蓝本打造。资料显示表演中莲花绽放、太子佛升起、九龙喷水，兼具观赏性、故事性和祈福体验。', '灵山胜境 景点结构化数据集.docx', '["表演","打卡","佛诞故事","祈福"]'::jsonb),
  ('spot-007', '灵山大佛', '灵山大佛', 'spot', '灵山大佛是景区标志性核心景点，佛体高79米，总高101.5米。右手施无畏印、左手施与愿印，216级登云道寓意烦恼尽除与愿望圆满，适合在路线规划中设为高优先级主景点。', '灵山胜境：历史、文化、景点特色与个性化游览指南.docx', '["地标","灵山大佛","登云道","抱佛脚"]'::jsonb),
  ('spot-008', '灵山梵宫', '灵山梵宫', 'spot', '灵山梵宫被称为佛教艺术的卢浮宫，融合石窟艺术、木雕、壁画和现代光影技术。资料中提到梵宫内可观看《吉祥颂》演出，适合向文化爱好者推荐深度体验。', '灵山胜境：历史、文化、景点特色与个性化游览指南.docx', '["艺术","演出","梵宫","文化深度游"]'::jsonb),
  ('spot-009', '五印坛城', '五印坛城', 'spot', '五印坛城展现藏传佛教文化艺术，建筑金顶红墙、经幡飘扬，内部供奉五方五佛，并设有转经筒。适合对宗教建筑、民族艺术和静心体验感兴趣的游客。', '灵山胜境：历史、文化、景点特色与个性化游览指南.docx', '["藏传佛教","坛城","转经","建筑"]'::jsonb),
  ('practical-001', null, '九龙灌浴演出信息', 'practical', '资料显示九龙灌浴为景区核心动态演艺，一般每日有多场表演。若游客特别在意体验完整性，建议提前确认当天演出时刻，并将其作为路线中的关键时间锚点。', '灵山胜境：历史、文化、景点特色与个性化游览指南.docx', '["演出","时间","实用信息","核心体验"]'::jsonb),
  ('practical-002', null, '灵山梵宫吉祥颂演出', 'practical', '资料提到灵山梵宫《吉祥颂》通常在10:35、11:30、14:00、16:00等时段演出，单场约20分钟。涉及具体场次时应提醒游客以景区当日公告为准。', '灵山胜境：历史、文化、景点特色与个性化游览指南.docx', '["梵宫","吉祥颂","演出时间","提醒"]'::jsonb),
  ('practical-003', null, '摄影与体验建议', 'route', '若偏好拍照，可优先关注灵山大照壁、五明桥倒影、菩提大道林荫、九龙灌浴动态瞬间和灵山大佛远景；若偏好文化深度游，可将灵山梵宫、五印坛城、祥符禅寺安排在更充裕的时段。', '灵山胜境：历史、文化、景点特色与个性化游览指南.docx', '["摄影","深度游","路线建议"]'::jsonb)
on conflict (id) do update
set
  scenic_spot_name = excluded.scenic_spot_name,
  title = excluded.title,
  category = excluded.category,
  content = excluded.content,
  source = excluded.source,
  tags = excluded.tags;
