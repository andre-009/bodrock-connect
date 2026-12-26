create table public.bdc_profile (
  id boolean primary key default true check (id),
  profile jsonb not null,
  settings jsonb not null
);

create table public.bdc_leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(name) between 1 and 120),
  company text not null check (length(company) <= 140),
  email text not null check (length(email) between 1 and 254),
  phone text not null check (length(phone) <= 40),
  interest text not null check (length(interest) between 1 and 100),
  consent text not null check (length(consent) between 10 and 350),
  status text not null default 'new' check (status in ('new', 'in-progress', 'followed-up', 'closed'))
);

create table public.bdc_rate (
  bucket text primary key,
  expires timestamptz not null,
  hits integer not null check (hits > 0)
);

create index bdc_leads_order on public.bdc_leads (created_at desc, id desc);
create index bdc_leads_status on public.bdc_leads (status, created_at desc, id desc);
create index bdc_rate_expires on public.bdc_rate (expires);

alter table public.bdc_profile enable row level security;
alter table public.bdc_leads enable row level security;
alter table public.bdc_rate enable row level security;

revoke all on public.bdc_profile, public.bdc_leads, public.bdc_rate from public, anon, authenticated;
grant select, insert, update on public.bdc_profile to service_role;
grant select, insert, update, delete on public.bdc_leads to service_role;
grant select, insert, update, delete on public.bdc_rate to service_role;

-- The HTTP server passes an HMAC bucket and fixed expiry for each purpose and network peer.
create function public.bdc_take(p_bucket text, p_expires timestamptz, p_limit integer)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  delete from public.bdc_rate
  where bucket in (select bucket from public.bdc_rate where expires < now() limit 200);
  insert into public.bdc_rate as rate (bucket, expires, hits) values (p_bucket, p_expires, 1)
  on conflict (bucket) do update set hits = rate.hits + 1 where rate.hits < p_limit;
  return found;
end;
$$;

revoke all on function public.bdc_take(text, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.bdc_take(text, timestamptz, integer) to service_role;
