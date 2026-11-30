-- G037 복덕방 마을 온라인 — Supabase 초안 (2026-11-30) · 아직 적용하지 않음
-- 적용: 사용자가 Supabase 대시보드 > SQL 편집기에서 이 파일을 실행한다(anon 키로는 표·함수를 만들 수 없음). 다시 실행해도 안전(if not exists · create or replace)
-- 원칙(오락실 arcade/feedback.sql 과 같음):
--   · anon(테스터)은 표를 직접 읽거나 쓰지 못한다 → 모든 읽기·쓰기는 security definer 함수(rpc)로만, 함수 안에서 검사
--   · 개인정보 없음: 테스터 번호(T-XXXXX)·동네 ID(D-XXXXX)·미리 정한 낱말로 만든 이름만. IP·이메일·전화·실명 저장 안 함
--   · 모든 표에 server_id: 같은 서버 사람끼리만 방문·채팅·랭킹·일감·장터·선거가 공유된다
--   · 돈은 게임 돈(만원). 현금·상품권·오락실 코인과 바꾸지 않는다. 서버는 '사건'(팔림·수수료·표)과 상한을 기록·검사하고 금액은 상한 안에서만 내준다
--   · 기존 오락실 표(feedback·sessions·compare_votes)는 건드리지 않는다. 기록은 지우지 않는다(열 추가만)
-- 서버 시계: 턴은 각자 속도(비동기). 같은 서버·같은 주(ISO 주) = 같은 시장 시드. 선거는 (서버, 주, k번째 선거)마다 실제 표를 모으고 모자란 만큼 게임이 NPC 주민 표로 채운다

-- ---------- 표 ----------
create table if not exists g037_players (
  server_id  text not null check (server_id in ('s1','s2','s3')),
  anon_id    text not null check (anon_id ~ '^(TEST-)?[TD]-[2-9A-HJKMNP-Z]{5}$'),
  town_id    text not null check (town_id ~ '^(TEST-)?D-[2-9A-HJKMNP-Z]{5}$'),
  nick       text check (nick ~ '^[가-힣]{1,4} [가-힣]{1,4} [0-9]{2}$'),     -- 미리 정한 낱말 + 두 자리 숫자만(자유 글 없음)
  created_at timestamptz not null default now(),
  last_seen  timestamptz not null default now(),                         -- 활성 사용자(DAU) 집계 자리
  primary key (server_id, anon_id)
);
create table if not exists g037_towns (                -- 친구 동네 방문용 스냅샷(읽기 전용)
  server_id  text not null, town_id text not null, anon_id text not null,
  snap       jsonb not null check (pg_column_size(snap) <= 8192),         -- {homes:[{lot,live,code}], inter, turn} · 글자 없음(집 코드만)
  updated_at timestamptz not null default now(),
  primary key (server_id, town_id)
);
create table if not exists g037_chat (                 -- 실시간은 Realtime 방송, 이 표는 지난 말·신고 근거
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  server_id  text not null, town_id text not null, anon_id text not null, nick text,
  text       text not null check (char_length(text) between 1 and 40),
  quick      boolean not null default false,
  hidden     boolean not null default false
);
create index if not exists g037_chat_town on g037_chat (server_id, town_id, created_at desc);
create table if not exists g037_reports (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  server_id text not null, msg_id uuid not null references g037_chat(id), reporter text not null, reason text check (char_length(reason) <= 20),
  unique (msg_id, reporter)
);
create table if not exists g037_market (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  server_id text not null, seller text not null, buyer text,
  f text not null check (f in ('sofa','bed','table','chair','shelf','plant','monstera','flower','rug','rug2','lamp','tv','wardrobe','curtain','frame','catcushion','heater','kitchen','bathtub','desk')),
  price int not null check (price between 1 and 70),                    -- 새 가격의 30~70%(가구별 검사는 함수에서)
  state text not null default 'open' check (state in ('open','sold','cancel')), sold_at timestamptz
);
create table if not exists g037_jobs (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  server_id text not null, client text not null, worker text,
  mood text not null check (mood in ('cozy','green','work','tidy')),
  budget int not null check (budget between 40 and 300), fee int not null check (fee between 30 and 120),
  code text not null check (code ~ '^K1[0-9A-Z]{4,100}$'), result text check (result ~ '^K1[0-9A-Z]{4,100}$'), spent int check (spent between 0 and 300),
  stars smallint check (stars between 1 and 5),
  state text not null default 'open' check (state in ('open','taken','review','done','cancel'))
);
create table if not exists g037_inbox (                -- 내 세계에 들어올 돈(팔림·수수료). 클라이언트는 이 표를 통해서만 받는다
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  server_id text not null, anon_id text not null, kind text not null check (kind in ('sold','pay','refund')),
  amount int not null check (amount between 0 and 300), ref uuid, claimed boolean not null default false
);
create table if not exists g037_votes (
  server_id text not null, week text not null check (week ~ '^[0-9]{4}-W[0-9]{2}$'), k smallint not null check (k between 0 and 2),
  anon_id text not null, camp text not null check (camp in ('cons','prog')), created_at timestamptz not null default now(),
  primary key (server_id, week, k, anon_id)                             -- 한 사람 한 표(같은 선거)
);
create table if not exists g037_scores (               -- 주간 랭킹
  server_id text not null, week text not null, anon_id text not null, nick text,
  nw int check (nw between -200000 and 400000), inter int check (inter between 0 and 999), rate numeric check (rate between 0 and 5), rn int check (rn between 0 and 999),
  turn smallint check (turn between 1 and 25), updated_at timestamptz not null default now(),
  primary key (server_id, week, anon_id)
);
create table if not exists g037_alba (                 -- 알바 급여 기록: 하루 5번 · 1회 150만 상한
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  server_id text not null, anon_id text not null, game_id text not null check (game_id in ('G001','G031','G036','G003','G025')),
  ev text not null check (ev in ('level_clear','fail')), stars smallint check (stars between 0 and 3), pay int not null check (pay between 0 and 150)
);

alter table g037_players enable row level security; alter table g037_towns enable row level security; alter table g037_chat enable row level security;
alter table g037_reports enable row level security; alter table g037_market enable row level security; alter table g037_jobs enable row level security;
alter table g037_inbox enable row level security; alter table g037_votes enable row level security; alter table g037_scores enable row level security;
alter table g037_alba enable row level security;
-- anon 에는 표 권한을 주지 않는다(정책 없음 = 막힘). 관리자(authenticated)만 읽기
grant select on g037_players, g037_towns, g037_chat, g037_reports, g037_market, g037_jobs, g037_inbox, g037_votes, g037_scores, g037_alba to authenticated;
do $$ declare t text; begin
  foreach t in array array['g037_players','g037_towns','g037_chat','g037_reports','g037_market','g037_jobs','g037_inbox','g037_votes','g037_scores','g037_alba'] loop
    execute format('drop policy if exists "admin read %1$s" on %1$s', t);
    execute format('create policy "admin read %1$s" on %1$s for select to authenticated using (true)', t);
  end loop; end $$;

-- ---------- 공통 검사 ----------
create or replace function g037_ok_server(s text) returns boolean language sql immutable as $$ select s in ('s1','s2','s3') $$;
create or replace function g037_ok_anon(a text) returns boolean language sql immutable as $$ select a ~ '^(TEST-)?[TD]-[2-9A-HJKMNP-Z]{5}$' $$;
-- 채팅 거르기(게임 안 chatCheck 와 같은 규칙의 서버 쪽 사본 · 보내는 쪽을 믿지 않음)
create or replace function g037_chat_ok(t text) returns boolean language sql immutable as $$
  select char_length(t) between 1 and 40
     and t !~ '([0-9].*){7,}' and t !~* '(https?:|www\.|\.(com|net|kr|io|me|ly|gg|org|co|xyz)\M|@|골뱅이)'
     and regexp_replace(lower(t), '[[:space:][:punct:]]', '', 'g') !~ '(시발|씨발|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|개새|새끼|좆|존나|꺼져|닥쳐|죽어|섹스|야동|자살|카톡|카카오|오픈채팅|텔레그램|인스타|연락처|전화번호|번호줘|주소알려|어디살|몇살|학교어디|만나자|계좌|입금|송금|상품권|기프티콘|(공|영|일|이|삼|사|오|육|칠|팔|구){7,})'
$$;

-- ---------- 함수(rpc) ----------
-- 서버 목록 · 최근 10분 접속 인원(활성 사용자 자리)
create or replace function g037_servers() returns table (server_id text, users int)
language sql stable security definer set search_path = public as $$
  select server_id, count(*)::int from g037_players where last_seen > now() - interval '10 minutes' group by server_id $$;
create or replace function g037_hello(p_server text, p_anon text, p_town text, p_nick text) returns boolean
language plpgsql security definer set search_path = public as $$ begin
  if not g037_ok_server(p_server) or not g037_ok_anon(p_anon) then return false; end if;
  insert into g037_players (server_id, anon_id, town_id, nick) values (p_server, p_anon, p_town, p_nick)
  on conflict (server_id, anon_id) do update set last_seen = now(), nick = excluded.nick;
  return true; end $$;
create or replace function g037_publish_town(p_server text, p_anon text, p_town text, p_snap jsonb) returns boolean
language plpgsql security definer set search_path = public as $$ begin
  if not g037_ok_server(p_server) or not exists (select 1 from g037_players where server_id = p_server and anon_id = p_anon and town_id = p_town) then return false; end if;
  if pg_column_size(p_snap) > 8192 then return false; end if;
  insert into g037_towns (server_id, town_id, anon_id, snap) values (p_server, p_town, p_anon, p_snap)
  on conflict (server_id, town_id) do update set snap = excluded.snap, updated_at = now() where g037_towns.anon_id = p_anon;
  return true; end $$;
create or replace function g037_town(p_server text, p_town text) returns jsonb
language sql stable security definer set search_path = public as $$ select snap from g037_towns where server_id = p_server and town_id = p_town $$;

-- 채팅: 3초 간격 · 1분 10개 · 거르기 · 신고 3번이면 가림
create or replace function g037_chat_post(p_server text, p_town text, p_anon text, p_nick text, p_text text, p_quick int) returns uuid
language plpgsql security definer set search_path = public as $$ declare id uuid; begin
  if not g037_ok_server(p_server) or not g037_ok_anon(p_anon) or not g037_chat_ok(p_text) then return null; end if;
  if exists (select 1 from g037_chat where anon_id = p_anon and created_at > now() - interval '3 seconds') then return null; end if;
  if (select count(*) from g037_chat where anon_id = p_anon and created_at > now() - interval '1 minute') >= 10 then return null; end if;
  insert into g037_chat (server_id, town_id, anon_id, nick, text, quick) values (p_server, p_town, p_anon, p_nick, p_text, p_quick = 1) returning g037_chat.id into id;
  return id; end $$;
create or replace function g037_chat_since(p_server text, p_town text, p_since timestamptz) returns table (id uuid, created_at timestamptz, nick text, text text, quick boolean)
language sql stable security definer set search_path = public as $$
  select id, created_at, nick, text, quick from g037_chat where server_id = p_server and town_id = p_town and not hidden and created_at > greatest(p_since, now() - interval '1 day') order by created_at limit 60 $$;
create or replace function g037_report(p_server text, p_msg uuid, p_anon text, p_why text) returns boolean
language plpgsql security definer set search_path = public as $$ begin
  if not g037_ok_anon(p_anon) then return false; end if;
  insert into g037_reports (server_id, msg_id, reporter, reason) values (p_server, p_msg, p_anon, left(p_why, 20)) on conflict do nothing;
  update g037_chat set hidden = true where id = p_msg and (select count(*) from g037_reports where msg_id = p_msg) >= 3;
  return true; end $$;

-- 선거: 한 사람 한 표, 돌려주는 집계는 '나를 뺀' 실제 표 → 게임이 tallyElection({ real }) 로 NPC 주민 표와 합친다
create or replace function g037_vote(p_server text, p_week text, p_k int, p_anon text, p_camp text) returns table (cons int, prog int)
language plpgsql security definer set search_path = public as $$ begin
  if g037_ok_server(p_server) and g037_ok_anon(p_anon) and p_camp in ('cons','prog') then
    insert into g037_votes (server_id, week, k, anon_id, camp) values (p_server, p_week, p_k, p_anon, p_camp) on conflict do nothing; end if;
  return query select count(*) filter (where camp = 'cons')::int, count(*) filter (where camp = 'prog')::int
    from g037_votes where server_id = p_server and week = p_week and k = p_k and anon_id <> p_anon; end $$;

-- 랭킹: 턴별 상한으로 터무니없는 값은 받지 않는다(1단계). 2단계: 시드 + 행동 기록 재생 검증
create or replace function g037_score_submit(p_server text, p_week text, p_anon text, p_nick text, p_nw int, p_inter int, p_turn int) returns boolean
language plpgsql security definer set search_path = public as $$ begin
  if not g037_ok_server(p_server) or not g037_ok_anon(p_anon) or p_turn not between 1 and 25 then return false; end if;
  if p_nw > 5000 + p_turn * 12000 or p_inter > 999 then return false; end if;     -- 턴당 순자산 상한(게임 곡선의 약 3배)
  insert into g037_scores (server_id, week, anon_id, nick, nw, inter, turn,
    rate, rn) values (p_server, p_week, p_anon, p_nick, p_nw, p_inter, p_turn,
    (select coalesce(avg(stars), 0) from g037_jobs where server_id = p_server and worker = p_anon and stars is not null),
    (select count(*) from g037_jobs where server_id = p_server and worker = p_anon and stars is not null))
  on conflict (server_id, week, anon_id) do update set nw = greatest(g037_scores.nw, excluded.nw), inter = greatest(g037_scores.inter, excluded.inter), rate = excluded.rate, rn = excluded.rn, turn = excluded.turn, updated_at = now();
  return true; end $$;
create or replace function g037_rank(p_server text, p_week text, p_kind text) returns table (n text, nw int, inter int, rate numeric, rn int)
language sql stable security definer set search_path = public as $$
  select nick, nw, inter, round(rate, 1), rn from g037_scores where server_id = p_server and week = p_week
  order by case p_kind when 'inter' then inter when 'rate' then (rate * 100)::int else nw end desc nulls last limit 20 $$;   -- anon_id 는 내보내지 않음

-- 장터: 가구별 가격 상한(새 가격 70%) · 동시 3개 · 하루 사기 5번 · 자기 매물 금지 · 한 문장 update 로 한 명만 성공
create or replace function g037_price_cap(f text) returns int language sql immutable as $$
  select floor(0.7 * case f when 'sofa' then 60 when 'bed' then 80 when 'table' then 35 when 'chair' then 15 when 'shelf' then 40 when 'plant' then 12 when 'monstera' then 30
    when 'flower' then 18 when 'rug' then 25 when 'rug2' then 18 when 'lamp' then 20 when 'tv' then 70 when 'wardrobe' then 50 when 'curtain' then 22 when 'frame' then 15
    when 'catcushion' then 28 when 'heater' then 25 when 'kitchen' then 90 when 'bathtub' then 100 when 'desk' then 45 else 0 end)::int $$;
create or replace function g037_market_post(p_server text, p_anon text, p_f text, p_price int) returns uuid
language plpgsql security definer set search_path = public as $$ declare id uuid; begin
  if not g037_ok_server(p_server) or not g037_ok_anon(p_anon) or p_price < 1 or p_price > g037_price_cap(p_f) then return null; end if;
  if (select count(*) from g037_market where seller = p_anon and state = 'open') >= 3 then return null; end if;
  insert into g037_market (server_id, seller, f, price) values (p_server, p_anon, p_f, p_price) returning g037_market.id into id; return id; end $$;
create or replace function g037_market_open(p_server text) returns table (id uuid, f text, price int, created_at timestamptz)
language sql stable security definer set search_path = public as $$ select id, f, price, created_at from g037_market where server_id = p_server and state = 'open' order by created_at desc limit 30 $$;
create or replace function g037_market_buy(p_server text, p_anon text, p_id uuid) returns table (f text, price int)
language plpgsql security definer set search_path = public as $$ declare r g037_market; begin
  if not g037_ok_anon(p_anon) or (select count(*) from g037_market where buyer = p_anon and sold_at > now() - interval '1 day') >= 5 then return; end if;
  update g037_market set state = 'sold', buyer = p_anon, sold_at = now() where id = p_id and server_id = p_server and state = 'open' and seller <> p_anon returning * into r;
  if r.id is null then return; end if;
  insert into g037_inbox (server_id, anon_id, kind, amount, ref) values (p_server, r.seller, 'sold', r.price, r.id);
  return query select r.f, r.price; end $$;

-- 일감(인테리어 의뢰): 자기 수락 금지 · 쓴 예산 ≤ 예산 · 별점 한 번 · 수수료는 별점과 무관(전액)
-- 1단계 한계: 쓴 예산(spent)은 클라이언트가 계산해 보낸 값(상한 검사만). 2단계: 집 코드 해석 함수로 서버가 다시 셈
create or replace function g037_job_post(p_server text, p_anon text, p_mood text, p_budget int, p_code text) returns uuid
language plpgsql security definer set search_path = public as $$ declare id uuid; fee int := least(120, greatest(30, round(p_budget * 0.04) * 10)); begin
  if not g037_ok_server(p_server) or not g037_ok_anon(p_anon) then return null; end if;
  if exists (select 1 from g037_jobs where client = p_anon and state in ('open','taken','review')) then return null; end if;
  insert into g037_jobs (server_id, client, mood, budget, fee, code) values (p_server, p_anon, p_mood, p_budget, fee, p_code) returning g037_jobs.id into id; return id; end $$;
create or replace function g037_jobs_open(p_server text) returns table (id uuid, mood text, budget int, fee int, code text, created_at timestamptz)
language sql stable security definer set search_path = public as $$ select id, mood, budget, fee, code, created_at from g037_jobs where server_id = p_server and state = 'open' order by created_at desc limit 20 $$;
create or replace function g037_job_accept(p_server text, p_anon text, p_id uuid) returns text
language plpgsql security definer set search_path = public as $$ declare c text; begin
  if not g037_ok_anon(p_anon) or (select count(*) from g037_jobs where worker = p_anon and created_at > now() - interval '1 day') >= 6 then return null; end if;
  update g037_jobs set state = 'taken', worker = p_anon where id = p_id and server_id = p_server and state = 'open' and client <> p_anon returning code into c; return c; end $$;
create or replace function g037_job_submit(p_server text, p_anon text, p_id uuid, p_result text, p_spent int) returns boolean
language plpgsql security definer set search_path = public as $$ begin
  update g037_jobs set state = 'review', result = p_result, spent = p_spent where id = p_id and server_id = p_server and worker = p_anon and state = 'taken' and p_spent between 1 and budget;
  return found; end $$;
create or replace function g037_job_rate(p_server text, p_anon text, p_id uuid, p_stars int) returns table (result text, spent int)
language plpgsql security definer set search_path = public as $$ declare j g037_jobs; begin
  update g037_jobs set state = 'done', stars = least(5, greatest(1, p_stars)) where id = p_id and server_id = p_server and client = p_anon and state = 'review' returning * into j;
  if j.id is null then return; end if;
  insert into g037_inbox (server_id, anon_id, kind, amount, ref) values (p_server, j.worker, 'pay', j.fee, j.id);
  return query select j.result, j.spent; end $$;

-- 알바 급여: 게임이 받은 형제 게임 신호를 기록하고 서버가 상한 안의 급여를 정한다(하루 5번)
create or replace function g037_alba(p_server text, p_anon text, p_game text, p_ev text, p_stars int) returns int
language plpgsql security definer set search_path = public as $$ declare pay int; base int; mx int; begin
  if not g037_ok_server(p_server) or not g037_ok_anon(p_anon) then return 0; end if;
  if (select count(*) from g037_alba where anon_id = p_anon and created_at > now() - interval '1 day') >= 5 then return 0; end if;
  base := case p_game when 'G001' then 60 when 'G003' then 60 when 'G025' then 60 else 70 end;
  mx := case p_game when 'G001' then 130 when 'G003' then 140 when 'G025' then 140 else 150 end;
  pay := case when p_ev = 'level_clear' then least(150, base + (mx - base) * least(3, greatest(0, coalesce(p_stars, 2))) / 3) else round(base * 0.3) end;
  insert into g037_alba (server_id, anon_id, game_id, ev, stars, pay) values (p_server, p_anon, p_game, p_ev, p_stars, pay); return pay; end $$;

-- 받을 돈: 한 번만 내준다(claimed). 클라이언트는 받은 금액을 자기 세계에 넣는다(게임 안에서도 1회 상한 재검사)
create or replace function g037_inbox_claim(p_server text, p_anon text) returns table (kind text, amount int, ref uuid)
language sql security definer set search_path = public as $$
  update g037_inbox set claimed = true where server_id = p_server and anon_id = p_anon and not claimed returning kind, amount, ref $$;

revoke all on function g037_servers(), g037_hello(text,text,text,text), g037_publish_town(text,text,text,jsonb), g037_town(text,text),
  g037_chat_post(text,text,text,text,text,int), g037_chat_since(text,text,timestamptz), g037_report(text,uuid,text,text), g037_vote(text,text,int,text,text),
  g037_score_submit(text,text,text,text,int,int,int), g037_rank(text,text,text), g037_market_post(text,text,text,int), g037_market_open(text), g037_market_buy(text,text,uuid),
  g037_job_post(text,text,text,int,text), g037_jobs_open(text), g037_job_accept(text,text,uuid), g037_job_submit(text,text,uuid,text,int), g037_job_rate(text,text,uuid,int),
  g037_alba(text,text,text,text,int), g037_inbox_claim(text,text) from public;
grant execute on function g037_servers(), g037_hello(text,text,text,text), g037_publish_town(text,text,text,jsonb), g037_town(text,text),
  g037_chat_post(text,text,text,text,text,int), g037_chat_since(text,text,timestamptz), g037_report(text,uuid,text,text), g037_vote(text,text,int,text,text),
  g037_score_submit(text,text,text,text,int,int,int), g037_rank(text,text,text), g037_market_post(text,text,text,int), g037_market_open(text), g037_market_buy(text,text,uuid),
  g037_job_post(text,text,text,int,text), g037_jobs_open(text), g037_job_accept(text,text,uuid), g037_job_submit(text,text,uuid,text,int), g037_job_rate(text,text,uuid,int),
  g037_alba(text,text,text,text,int), g037_inbox_claim(text,text) to anon, authenticated;
-- Realtime 채팅 방송 채널 이름: 'g037-<서버>-<동네 ID>' (표 없음, 지난 말 안 남음). 'private channels only'를 켜면 채널 권한 정책이 따로 필요

-- 2026-11-30 실제 접속 시험 뒤 보강: 의뢰·매물 거두기(영구 잠김 방지), 내 의뢰 상태, hello 형식 검사
create or replace function g037_job_cancel(p_server text, p_anon text, p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$ begin
  update g037_jobs set state = 'cancel' where id = p_id and server_id = p_server and client = p_anon
    and (state = 'open' or (state = 'taken' and created_at < now() - interval '1 day')); return found; end $$;
create or replace function g037_market_cancel(p_server text, p_anon text, p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$ begin
  update g037_market set state = 'cancel' where id = p_id and server_id = p_server and seller = p_anon and state = 'open'; return found; end $$;
create or replace function g037_my_jobs(p_server text, p_anon text) returns table (id uuid, state text, mood text, budget int, fee int, spent int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select id, state, mood, budget, fee, spent, created_at from g037_jobs where server_id = p_server and client = p_anon and state in ('open','taken','review') order by created_at desc limit 5 $$;
create or replace function g037_hello(p_server text, p_anon text, p_town text, p_nick text) returns boolean
language plpgsql security definer set search_path = public as $$ begin
  if not g037_ok_server(p_server) or not g037_ok_anon(p_anon) then return false; end if;
  if p_town !~ '^(TEST-)?D-[2-9A-HJKMNP-Z]{5}$' or (p_nick is not null and p_nick !~ '^[가-힣]{1,4} [가-힣]{1,4} [0-9]{2}$') then return false; end if;
  insert into g037_players (server_id, anon_id, town_id, nick) values (p_server, p_anon, p_town, p_nick)
  on conflict (server_id, anon_id) do update set last_seen = now(), nick = excluded.nick;
  return true; end $$;
revoke all on function g037_job_cancel(text,text,uuid), g037_market_cancel(text,text,uuid), g037_my_jobs(text,text) from public;
grant execute on function g037_job_cancel(text,text,uuid), g037_market_cancel(text,text,uuid), g037_my_jobs(text,text) to anon, authenticated;
