-- G038 일제사격 해전 — 온라인 판 결과·랭킹 표 (초안, 2026-11-30)
-- 적용은 사용자가 Supabase SQL 편집기에서 한다. 오락실 기존 표(feedback 등)는 건드리지 않는다.
-- 실시간 전투·파티·대기열은 표 없이 Realtime(broadcast·presence)만 쓴다. 이 파일은 '판이 끝난 뒤' 기록만 다룬다.
--
-- 위조를 줄이는 방식 (게임 코드 resultHash 와 짝)
--   1) 판이 끝나면 방장이 결과(승패·점수·사람별 격침/침몰)와 해시 h 를 broadcast 한다
--   2) 참가자마다 자기가 받은 결과로 같은 해시를 계산해 g038_submit_result(...) 를 부른다(방장 포함)
--   3) 같은 판(mid)에 서로 다른 사람 2명 이상이 같은 해시를 내면 '확인됨' → 그때만 랭크 점수를 바꾼다
--      사람이 1명뿐인 판(나머지 AI)은 랭크에 반영하지 않는다(혼자 조작한 결과를 막을 수 없으므로)
--   4) 한 사람이 같은 판에 두 번 내면 무시, 판 하나에 제출은 6건까지, 판 결과는 2시간 안에만 받는다
-- 한계(정직하게): 로그인 없는 익명 id 라 같은 사람이 브라우저 두 개로 두 명인 척하면 뚫린다.
--   랭크에 실제 가치(보상·순위 상품)가 생기면 Supabase 익명 로그인(auth.uid)으로 id 를 묶고, 서버에서 판을 재생 검증하는 단계로 옮긴다.

create table if not exists g038_submissions (
  mid        text        not null,                 -- 판 id (게임이 만든 값)
  server     smallint    not null check (server between 1 and 9),
  player_id  text        not null check (char_length(player_id) between 4 and 40),
  result_h   text        not null check (char_length(result_h) between 4 and 20),
  team       smallint    not null check (team in (0, 1)),
  outcome    smallint    not null check (outcome in (-1, 0, 1)),   -- 이 사람 기준: 1 승 · 0 패 · -1 무
  humans     smallint    not null check (humans between 1 and 6),
  created_at timestamptz not null default now(),
  primary key (mid, player_id)
);

create table if not exists g038_matches (
  mid          text primary key,
  server       smallint    not null,
  result_h     text        not null,
  confirmed_at timestamptz not null default now()
);

create table if not exists g038_ratings (
  server     smallint    not null,
  player_id  text        not null,
  name       text        not null default '선장' check (char_length(name) <= 16),
  rating     integer     not null default 1000,
  games      integer     not null default 0,
  wins       integer     not null default 0,
  updated_at timestamptz not null default now(),
  primary key (server, player_id)
);
create index if not exists g038_ratings_rank on g038_ratings (server, rating desc);

alter table g038_submissions enable row level security;
alter table g038_matches     enable row level security;
alter table g038_ratings     enable row level security;
-- 제출 표·판 표는 직접 읽기/쓰기 금지(함수로만). 랭킹 표는 누구나 읽기만
drop policy if exists g038_ratings_read on g038_ratings;
create policy g038_ratings_read on g038_ratings for select to anon, authenticated using (true);

-- 2026-11-30 수정: 3명 이상 판에서 확인 뒤에 낸 사람도 기록·반영되도록(이미 확인된 판이면 같은 해시를 낸 그 사람만 반영)
create or replace function g038_submit_result(
  p_mid text, p_server smallint, p_player text, p_name text, p_h text,
  p_team smallint, p_outcome smallint, p_humans smallint
) returns text
language plpgsql security definer set search_path = public as $$
declare
  n_same int; n_all int; r record; m_h text; dup boolean;
begin
  select count(*) into n_all from g038_submissions where mid = p_mid;
  if n_all >= 6 then return 'full'; end if;
  if exists (select 1 from g038_submissions where mid = p_mid and created_at < now() - interval '2 hours') then return 'expired'; end if;
  insert into g038_submissions (mid, server, player_id, result_h, team, outcome, humans)
    values (p_mid, p_server, p_player, p_h, p_team, p_outcome, p_humans)
    on conflict (mid, player_id) do nothing;
  dup := not found;                                                 -- 이 사람은 이미 냈음(재확인 요청)
  insert into g038_ratings (server, player_id, name) values (p_server, p_player, left(coalesce(p_name, '선장'), 16))
    on conflict (server, player_id) do update set name = excluded.name;
  if p_humans < 2 then return 'unranked'; end if;
  select result_h into m_h from g038_matches where mid = p_mid;
  if m_h is not null then                                           -- 이미 확인된 판
    if dup then return 'already'; end if;                           -- 재확인: 확인 끝남
    if m_h <> p_h then return 'mismatch'; end if;
    update g038_ratings set rating = greatest(0, rating + case p_outcome when 1 then 20 when 0 then -15 else 0 end),
      games = games + 1, wins = wins + (p_outcome = 1)::int, updated_at = now()
      where server = p_server and player_id = p_player;
    return 'confirmed';
  end if;
  select count(*) into n_same from g038_submissions where mid = p_mid and result_h = p_h;
  if n_same < 2 or dup and n_same < 2 then return 'pending'; end if;
  insert into g038_matches (mid, server, result_h) values (p_mid, p_server, p_h) on conflict do nothing;
  if not found then return 'pending'; end if;                       -- 동시에 다른 사람이 확인 처리 중 → 다시 물으면 already
  for r in select * from g038_submissions where mid = p_mid and result_h = p_h loop
    update g038_ratings set rating = greatest(0, rating + case r.outcome when 1 then 20 when 0 then -15 else 0 end),
      games = games + 1, wins = wins + (r.outcome = 1)::int, updated_at = now()
      where server = r.server and player_id = r.player_id;
  end loop;
  return 'confirmed';
end $$;

revoke all on function g038_submit_result(text, smallint, text, text, text, smallint, smallint, smallint) from public;
grant execute on function g038_submit_result(text, smallint, text, text, text, smallint, smallint, smallint) to anon, authenticated;

-- 서버별 랭킹 상위 50 (게임에서 select 로 읽는다)
create or replace view g038_leaderboard as
  select server, name, rating, games, wins, rank() over (partition by server order by rating desc) as rk
  from g038_ratings where games > 0;

-- 2026-11-30 적용 후 확인: 이 프로젝트는 새 표·뷰를 anon에 자동 공개하지 않는다 → 랭킹 읽기 권한을 직접 준다(읽기만)
grant select on g038_leaderboard to anon, authenticated;
