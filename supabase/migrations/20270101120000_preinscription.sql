-- Phase 0 : pré-inscriptions avant l'ouverture.
-- Le navigateur ne parle jamais à cette base : seul le serveur Staffly y accède,
-- avec le rôle service_role, et uniquement à travers les fonctions ci-dessous.

create table public.preregistrations (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('candidat', 'etablissement')),
  email text not null check (email = lower(btrim(email)) and char_length(email) between 5 and 254),
  trade text check (trade in ('salle', 'cuisine', 'bar', 'hotel')),
  establishment_name text check (char_length(establishment_name) between 2 and 120),
  city text not null check (char_length(city) between 2 and 80),
  is_adult boolean not null default false,
  source text check (source ~ '^[a-z0-9-]{1,40}$'),
  consent_version text not null,
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unique (email, role),
  -- Un candidat donne un métier et atteste avoir 18 ans ; un établissement donne son nom.
  check (
    (role = 'candidat' and is_adult and trade is not null and establishment_name is null)
    or (role = 'etablissement' and establishment_name is not null and trade is null)
  )
);

comment on table public.preregistrations is
  'Personnes à prévenir de l''ouverture. À supprimer au plus tard 3 mois après l''ouverture.';

-- Limitation des abus : on compte des empreintes, jamais des adresses IP ou e-mails en clair.
create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (key, window_start)
);

-- RLS activée sans aucune règle : tout est refusé aux visiteurs et aux comptes connectés.
alter table public.preregistrations enable row level security;
alter table public.rate_limits enable row level security;
revoke all on public.preregistrations, public.rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.preregistrations, public.rate_limits to service_role;

-- Renvoie true si l'action est permise, et la compte.
create function public.hit_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language sql
set search_path = ''
as $$
  insert into public.rate_limits as r (key, window_start)
  values (
    p_key,
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds)
  )
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits <= p_max;
$$;

-- Crée ou met à jour une pré-inscription non confirmée.
-- Une inscription déjà confirmée n'est jamais modifiée : n'importe qui peut taper
-- l'adresse de quelqu'un d'autre dans le formulaire.
create function public.preregister(
  p_role text,
  p_email text,
  p_city text,
  p_consent_version text,
  p_trade text default null,
  p_establishment_name text default null,
  p_is_adult boolean default false,
  p_source text default null
)
returns table (id uuid, already_confirmed boolean)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
begin
  insert into public.preregistrations as p
    (role, email, city, consent_version, trade, establishment_name, is_adult, source)
  values
    (p_role, p_email, p_city, p_consent_version, p_trade, p_establishment_name, p_is_adult, p_source)
  on conflict (email, role) do update set
    city = excluded.city,
    trade = excluded.trade,
    establishment_name = excluded.establishment_name,
    consent_version = excluded.consent_version,
    consent_at = now(),
    created_at = now()
  where p.confirmed_at is null;

  return query
    select p.id, p.confirmed_at is not null
    from public.preregistrations p
    where p.email = p_email and p.role = p_role;
end;
$$;

-- Renvoie le rôle si l'inscription existe, sinon null. Peut être rejouée sans effet.
create function public.confirm_preregistration(p_id uuid)
returns text
language sql
set search_path = ''
as $$
  update public.preregistrations
  set confirmed_at = coalesce(confirmed_at, now())
  where id = p_id
  returning role;
$$;

create function public.delete_preregistration(p_id uuid)
returns void
language sql
set search_path = ''
as $$
  delete from public.preregistrations where id = p_id;
$$;

-- Efface les inscriptions jamais confirmées après 7 jours, et les vieux compteurs.
create function public.purge_expired()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  deleted integer;
begin
  delete from public.rate_limits where window_start < now() - interval '1 day';
  delete from public.preregistrations
  where confirmed_at is null and created_at < now() - interval '7 days';
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

-- Par défaut PostgreSQL laisse tout le monde appeler une fonction : on referme.
revoke execute on function
  public.hit_rate_limit(text, integer, integer),
  public.preregister(text, text, text, text, text, text, boolean, text),
  public.confirm_preregistration(uuid),
  public.delete_preregistration(uuid),
  public.purge_expired()
from public, anon, authenticated;
grant execute on function
  public.hit_rate_limit(text, integer, integer),
  public.preregister(text, text, text, text, text, text, boolean, text),
  public.confirm_preregistration(uuid),
  public.delete_preregistration(uuid),
  public.purge_expired()
to service_role;

-- Suivi de l'objectif d'ouverture (15 établissements, 100 candidats), sans donnée personnelle.
create view public.preregistration_stats with (security_invoker = true) as
  select city, role, coalesce(trade, '-') as trade, coalesce(source, 'direct') as source,
         count(*) filter (where confirmed_at is not null) as confirmed,
         count(*) filter (where confirmed_at is null) as pending
  from public.preregistrations
  group by 1, 2, 3, 4;
revoke all on public.preregistration_stats from public, anon, authenticated;
grant select on public.preregistration_stats to service_role;
