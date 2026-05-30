create table if not exists public.today_counts (
  "date" text primary key,
  "count" integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.visit_logs (
  request_id text primary key,
  "date" text not null,
  "count" integer not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists visit_logs_date_idx on public.visit_logs ("date");

create or replace function public.track_visit(
  p_date text,
  p_request_id text,
  p_user_agent text default null
)
returns table (
  count integer,
  date text,
  sequence integer,
  duplicate boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_count integer;
  v_next_count integer;
begin
  select vl."count"
    into v_existing_count
    from public.visit_logs as vl
   where vl.request_id = p_request_id;

  if v_existing_count is not null then
    return query
    select v_existing_count, p_date, v_existing_count, true;
    return;
  end if;

  insert into public.today_counts as tc ("date", "count", updated_at)
  values (p_date, 1, now())
  on conflict on constraint today_counts_pkey
  do update set
    "count" = tc."count" + 1,
    updated_at = now();

  select tc."count"
    into v_next_count
    from public.today_counts as tc
   where tc."date" = p_date;

  insert into public.visit_logs (request_id, "date", "count", user_agent, created_at)
  values (p_request_id, p_date, v_next_count, left(coalesce(p_user_agent, ''), 300), now());

  return query
  select v_next_count, p_date, v_next_count, false;
end;
$$;

grant usage on schema public to anon, authenticated;
grant execute on function public.track_visit(text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
