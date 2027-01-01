-- Phase 1 : comptes, établissements, offres, candidatures.
--
-- Principe : un compte connecté peut LIRE les lignes que RLS lui autorise, mais n'écrit
-- jamais directement dans une table. Toute écriture passe par une fonction qui vérifie
-- qui appelle et ce qu'il a le droit de faire.

-- Le schéma private n'est pas exposé par l'API de Supabase.
create schema private;
grant usage on schema private to anon, authenticated, service_role;

---------------------------------------------------------------- Tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('candidat', 'etablissement')),
  first_name text not null check (char_length(first_name) between 1 and 60),
  created_at timestamptz not null default now(),
  suspended_at timestamptz
);

-- Ajout à la main dans Supabase : aucune fonction ne permet de devenir admin.
create table public.admins (
  profile_id uuid primary key references public.profiles (id) on delete cascade
);

create table public.skills (
  id text primary key,
  name text not null,
  family text not null check (family in ('salle', 'cuisine', 'bar', 'hotel')),
  position smallint not null
);
insert into public.skills (id, name, family, position) values
  ('serveur', 'Serveur ou serveuse', 'salle', 1),
  ('chef-de-rang', 'Chef ou cheffe de rang', 'salle', 2),
  ('runner', 'Runner', 'salle', 3),
  ('hote-accueil', 'Hôte ou hôtesse d’accueil', 'salle', 4),
  ('barman', 'Barman ou barmaid', 'bar', 5),
  ('commis-cuisine', 'Commis de cuisine', 'cuisine', 6),
  ('cuisinier', 'Cuisinier ou cuisinière', 'cuisine', 7),
  ('chef-de-partie', 'Chef ou cheffe de partie', 'cuisine', 8),
  ('plongeur', 'Plongeur ou plongeuse', 'cuisine', 9),
  ('receptionniste', 'Réceptionniste', 'hotel', 10),
  ('agent-etages', 'Agent ou agente d’étages', 'hotel', 11);

create table public.candidates (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  city text not null check (char_length(city) between 2 and 80),
  experience text not null check (experience in ('debutant', '1-2', '3-5', '6+')),
  about text check (char_length(about) <= 600),
  adult_confirmed_at timestamptz not null default now()
);

-- Séparé de candidates : RLS protège des lignes, pas des colonnes.
create table public.candidate_private (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  email text not null,
  phone text check (phone ~ '^\+?[0-9]{9,15}$')
);

create table public.candidate_skills (
  profile_id uuid not null references public.candidates (profile_id) on delete cascade,
  skill_id text not null references public.skills (id),
  primary key (profile_id, skill_id)
);

create table public.establishments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  siret text not null unique check (siret ~ '^[0-9]{14}$'),
  cuisine text check (char_length(cuisine) <= 80),
  status text not null default 'en_attente' check (status in ('en_attente', 'valide', 'refuse')),
  created_at timestamptz not null default now()
);

-- Ce que l'annuaire officiel dit du SIRET. Rempli par le serveur, lu par l'admin.
create table public.establishment_checks (
  establishment_id uuid primary key references public.establishments (id) on delete cascade,
  result text not null check (result in ('ouvert', 'ferme', 'introuvable', 'indisponible')),
  official_name text,
  official_city text,
  activity_code text,
  checked_at timestamptz not null default now()
);

create table public.members (
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'gerant' check (role in ('gerant', 'equipe')),
  primary key (establishment_id, profile_id)
);
create index on public.members (profile_id);

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  city text not null check (char_length(city) between 2 and 80),
  district text check (char_length(district) <= 80)
);
create index on public.sites (establishment_id);

create table public.site_private (
  site_id uuid primary key references public.sites (id) on delete cascade,
  address text not null check (char_length(address) between 5 and 200),
  phone text not null check (phone ~ '^\+?[0-9]{9,15}$')
);

-- Le SMIC change : on ajoute une ligne, on ne modifie jamais le code.
create table public.legal_minimums (
  kind text not null check (kind in ('smic')),
  hourly numeric(6, 2) not null check (hourly > 0),
  starts_on date not null,
  primary key (kind, starts_on)
);
insert into public.legal_minimums values ('smic', 12.51, '2026-12-01');

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  skill_id text not null references public.skills (id),
  contract text not null check (contract in ('extra', 'saison', 'cdd', 'cdi')),
  starts_on date not null,
  ends_on date,
  schedule text not null check (char_length(schedule) between 3 and 200),
  weekly_hours numeric(4, 2) check (weekly_hours between 1 and 48),
  pay_amount numeric(8, 2) not null check (pay_amount > 0),
  pay_unit text not null check (pay_unit in ('heure', 'mois')),
  meal boolean not null default false,
  tips boolean not null default false,
  housing boolean not null default false,
  dress text check (char_length(dress) <= 200),
  contact_name text not null check (char_length(contact_name) between 1 and 80),
  description text check (char_length(description) <= 2000),
  flagged_terms text[] not null default '{}',
  status text not null default 'brouillon'
    check (status in ('brouillon', 'publiee', 'pourvue', 'expiree', 'retiree')),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  expires_at timestamptz,
  check (ends_on is null or ends_on >= starts_on),
  check (pay_unit = 'heure' or weekly_hours is not null),
  check (status <> 'publiee' or (published_at is not null and expires_at is not null))
);
create index on public.jobs (establishment_id);
create index on public.jobs (status, expires_at);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  candidate_id uuid not null references public.candidates (profile_id) on delete cascade,
  message text check (char_length(message) <= 600),
  status text not null default 'envoyee'
    check (status in ('envoyee', 'vue', 'contactee', 'entretien', 'retenue', 'refusee', 'retiree')),
  sent_at timestamptz not null default now(),
  seen_at timestamptz,
  answered_at timestamptz,
  unique (job_id, candidate_id)
);
create index on public.applications (candidate_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  action text not null,
  target uuid,
  detail text
);

---------------------------------------------------------------- Qui suis-je ?

-- security definer : ces fonctions lisent les tables sans repasser par RLS, ce qui
-- évite qu'une règle s'appelle elle-même en boucle.
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admins a join public.profiles p on p.id = a.profile_id
    where a.profile_id = auth.uid() and p.suspended_at is null
  );
$$;

create function private.is_member(p_establishment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m join public.profiles p on p.id = m.profile_id
    where m.establishment_id = p_establishment and m.profile_id = auth.uid()
      and p.suspended_at is null
  );
$$;

create function private.is_public_job(p_job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.jobs j join public.establishments e on e.id = j.establishment_id
    where j.id = p_job and j.status = 'publiee' and j.expires_at > now() and e.status = 'valide'
  );
$$;

create function private.has_applied(p_job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.applications a where a.job_id = p_job and a.candidate_id = auth.uid()
  );
$$;

-- Un établissement voit un candidat seulement si celui-ci a postulé chez lui.
create function private.received_candidate(p_candidate uuid, p_statuses text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.applications a join public.jobs j on j.id = a.job_id
    where a.candidate_id = p_candidate and a.status = any (p_statuses)
      and private.is_member(j.establishment_id)
  );
$$;

-- L'adresse exacte apparaît quand on a postulé, et disparaît si on est refusé ou retiré.
create function private.can_see_address(p_site uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sites s where s.id = p_site and private.is_member(s.establishment_id)
  ) or exists (
    select 1 from public.jobs j join public.applications a on a.job_id = j.id
    where j.site_id = p_site and a.candidate_id = auth.uid()
      and a.status not in ('refusee', 'retiree')
  );
$$;

---------------------------------------------------------------- Droits de lecture

do $$
declare t text;
begin
  foreach t in array array['profiles', 'admins', 'skills', 'candidates', 'candidate_private',
    'candidate_skills', 'establishments', 'establishment_checks', 'members', 'sites',
    'site_private', 'legal_minimums', 'jobs', 'applications', 'audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
grant select on public.skills, public.establishments, public.sites, public.legal_minimums,
  public.jobs to anon;

create policy lecture on public.skills for select to anon, authenticated using (true);
create policy lecture on public.legal_minimums for select to anon, authenticated using (true);

create policy lecture on public.profiles for select to authenticated using (
  id = auth.uid() or private.is_admin()
  or private.received_candidate(id, array['envoyee', 'vue', 'contactee', 'entretien', 'retenue', 'refusee'])
);
create policy lecture on public.admins for select to authenticated using (profile_id = auth.uid());
create policy lecture on public.candidates for select to authenticated using (
  profile_id = auth.uid()
  or private.received_candidate(profile_id, array['envoyee', 'vue', 'contactee', 'entretien', 'retenue'])
);
create policy lecture on public.candidate_skills for select to authenticated using (
  profile_id = auth.uid()
  or private.received_candidate(profile_id, array['envoyee', 'vue', 'contactee', 'entretien', 'retenue'])
);
-- Téléphone et e-mail : seulement à partir du moment où l'établissement prend contact.
create policy lecture on public.candidate_private for select to authenticated using (
  profile_id = auth.uid()
  or private.received_candidate(profile_id, array['contactee', 'entretien', 'retenue'])
);
create policy lecture on public.establishments for select to anon, authenticated using (
  status = 'valide' or private.is_member(id) or private.is_admin()
);
create policy lecture on public.establishment_checks for select to authenticated
  using (private.is_admin());
create policy lecture on public.members for select to authenticated using (profile_id = auth.uid());
create policy lecture on public.sites for select to anon, authenticated using (
  private.is_member(establishment_id) or private.is_admin()
  or exists (select 1 from public.establishments e
             where e.id = establishment_id and e.status = 'valide')
);
create policy lecture on public.site_private for select to authenticated using (
  private.can_see_address(site_id) or private.is_admin()
);
create policy lecture on public.jobs for select to anon, authenticated using (
  private.is_public_job(id) or private.is_member(establishment_id)
  or private.has_applied(id) or private.is_admin()
);
create policy lecture on public.applications for select to authenticated using (
  candidate_id = auth.uid()
  or (status <> 'retiree' and exists (
    select 1 from public.jobs j where j.id = job_id and private.is_member(j.establishment_id)))
);
create policy lecture on public.audit_log for select to authenticated using (private.is_admin());

---------------------------------------------------------------- Règles de calcul

-- Salaire minimum à une date. Au mois, les heures au-delà de 35 comptent avec les
-- majorations de la convention HCR : 10 % (36 à 39), 20 % (40 à 43), 50 % (44 et plus).
create function public.minimum_pay(p_unit text, p_weekly_hours numeric, p_on date)
returns numeric
language sql stable security definer set search_path = '' as $$
  select case when p_unit = 'heure' then m.hourly else round(m.hourly * 52 / 12 * (
      least(p_weekly_hours, 35)
      + 1.1 * greatest(least(p_weekly_hours, 39) - 35, 0)
      + 1.2 * greatest(least(p_weekly_hours, 43) - 39, 0)
      + 1.5 * greatest(p_weekly_hours - 43, 0)
    ), 2) end
  from public.legal_minimums m
  where m.kind = 'smic' and m.starts_on <= greatest(p_on, current_date)
  order by m.starts_on desc limit 1;
$$;

-- Clé de contrôle d'un SIRET (Luhn). La Poste suit une autre règle, non gérée ici.
create function private.siret_is_valid(p_siret text) returns boolean
language sql immutable set search_path = '' as $$
  select p_siret ~ '^[0-9]{14}$' and p_siret <> '00000000000000' and (
    select sum(case when i % 2 = 0 then d when d * 2 > 9 then d * 2 - 9 else d * 2 end) % 10 = 0
    from (select i, substr(p_siret, i, 1)::int as d from generate_series(1, 14) i) digits
  );
$$;

create function private.log(p_action text, p_target uuid, p_detail text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, action, target, detail)
  values (auth.uid(), p_action, p_target, p_detail);
$$;

-- Dernière barrière : aucune offre publiée sous le minimum ou par un établissement non
-- validé, même si une fonction contenait une erreur.
create function private.guard_published_job() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'publiee' and (tg_op = 'INSERT' or old.status <> 'publiee'
      or new.pay_amount <> old.pay_amount or new.pay_unit <> old.pay_unit
      or new.weekly_hours is distinct from old.weekly_hours) then
    if new.pay_amount < public.minimum_pay(new.pay_unit, new.weekly_hours, new.starts_on) then
      raise exception 'SALAIRE_TROP_BAS';
    end if;
    if not exists (select 1 from public.establishments e
                   where e.id = new.establishment_id and e.status = 'valide') then
      raise exception 'ETABLISSEMENT_NON_VALIDE';
    end if;
  end if;
  return new;
end;
$$;
create trigger guard_published_job before insert or update on public.jobs
  for each row execute function private.guard_published_job();

---------------------------------------------------------------- Actions : comptes

-- Crée le profil au premier passage. Un compte garde son rôle.
create function private.ensure_profile(p_role text, p_first_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare current public.profiles;
begin
  if auth.uid() is null then raise exception 'NON_CONNECTE'; end if;
  select * into current from public.profiles where id = auth.uid();
  if current.suspended_at is not null then raise exception 'COMPTE_SUSPENDU'; end if;
  if current.role is not null and current.role <> p_role then raise exception 'AUTRE_ROLE'; end if;
  insert into public.profiles (id, role, first_name)
  values (auth.uid(), p_role, btrim(p_first_name))
  on conflict (id) do update set first_name = excluded.first_name;
  return auth.uid();
end;
$$;

create function public.save_candidate(
  p_first_name text, p_city text, p_experience text, p_skills text[], p_adult boolean,
  p_phone text default null, p_about text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid;
begin
  if p_adult is not true then raise exception 'MAJORITE_REQUISE'; end if;
  if coalesce(cardinality(p_skills), 0) = 0 then raise exception 'METIER_REQUIS'; end if;
  me := private.ensure_profile('candidat', p_first_name);
  insert into public.candidates (profile_id, city, experience, about)
  values (me, btrim(p_city), p_experience, nullif(btrim(p_about), ''))
  on conflict (profile_id) do update set
    city = excluded.city, experience = excluded.experience, about = excluded.about;
  insert into public.candidate_private (profile_id, email, phone)
  select me, u.email, nullif(p_phone, '') from auth.users u where u.id = me
  on conflict (profile_id) do update set email = excluded.email, phone = excluded.phone;
  delete from public.candidate_skills where profile_id = me;
  insert into public.candidate_skills select distinct me, s from unnest(p_skills) s;
end;
$$;

create function public.create_establishment(
  p_first_name text, p_name text, p_siret text, p_city text, p_address text, p_phone text,
  p_cuisine text default null, p_district text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid; new_id uuid; new_site uuid;
begin
  if not private.siret_is_valid(p_siret) then raise exception 'SIRET_INVALIDE'; end if;
  me := private.ensure_profile('etablissement', p_first_name);
  -- Plusieurs adresses par compte viendront avec la gestion d'équipe.
  if exists (select 1 from public.members where profile_id = me) then
    raise exception 'DEJA_UN_ETABLISSEMENT';
  end if;
  begin
    insert into public.establishments (name, siret, cuisine)
    values (btrim(p_name), p_siret, nullif(btrim(p_cuisine), '')) returning id into new_id;
  exception when unique_violation then raise exception 'SIRET_DEJA_INSCRIT';
  end;
  insert into public.members (establishment_id, profile_id) values (new_id, me);
  insert into public.sites (establishment_id, city, district)
  values (new_id, btrim(p_city), nullif(btrim(p_district), '')) returning id into new_site;
  insert into public.site_private values (new_site, btrim(p_address), p_phone);
  return new_id;
end;
$$;

-- Réservé au serveur : sinon un établissement pourrait inventer le résultat du contrôle.
create function public.save_establishment_check(
  p_establishment uuid, p_result text, p_official_name text, p_official_city text, p_activity_code text
) returns void
language sql set search_path = '' as $$
  insert into public.establishment_checks
    (establishment_id, result, official_name, official_city, activity_code)
  values (p_establishment, p_result, p_official_name, p_official_city, p_activity_code)
  on conflict (establishment_id) do update set
    result = excluded.result, official_name = excluded.official_name,
    official_city = excluded.official_city, activity_code = excluded.activity_code,
    checked_at = now();
$$;

create function public.review_establishment(p_establishment uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'INTERDIT'; end if;
  update public.establishments set status = case when p_approve then 'valide' else 'refuse' end
  where id = p_establishment;
  if not found then raise exception 'INTROUVABLE'; end if;
  perform private.log(case when p_approve then 'etablissement_valide' else 'etablissement_refuse' end,
    p_establishment);
end;
$$;

---------------------------------------------------------------- Actions : offres

create function public.save_job(
  p_skill text, p_contract text, p_starts_on date, p_schedule text, p_pay_amount numeric,
  p_pay_unit text, p_contact_name text, p_publish boolean,
  p_id uuid default null, p_ends_on date default null, p_weekly_hours numeric default null,
  p_meal boolean default false, p_tips boolean default false, p_housing boolean default false,
  p_dress text default null, p_description text default null, p_flagged_terms text[] default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare my_site public.sites; target public.jobs; expiry timestamptz; saved uuid;
begin
  select s.* into my_site from public.sites s
  where private.is_member(s.establishment_id) order by s.id limit 1;
  if my_site.id is null then raise exception 'INTERDIT'; end if;
  if p_publish and p_starts_on < (now() at time zone 'Europe/Paris')::date then
    raise exception 'DATE_PASSEE';
  end if;
  -- Un extra expire à la fin de sa journée, le reste après 30 jours.
  expiry := case when p_contract = 'extra'
    then (coalesce(p_ends_on, p_starts_on) + 1)::timestamp at time zone 'Europe/Paris'
    else now() + interval '30 days' end;

  if p_id is not null then
    select * into target from public.jobs
    where id = p_id and private.is_member(establishment_id) for update;
    if target.id is null then raise exception 'INTERDIT'; end if;
    -- Une offre publiée ne change plus : des candidats ont postulé sur ce qu'ils ont lu.
    if target.status <> 'brouillon' then raise exception 'OFFRE_FIGEE'; end if;
  end if;

  insert into public.jobs as j (id, establishment_id, site_id, skill_id, contract, starts_on, ends_on,
    schedule, weekly_hours, pay_amount, pay_unit, meal, tips, housing, dress, contact_name,
    description, flagged_terms, status, published_at, expires_at)
  values (coalesce(p_id, gen_random_uuid()), my_site.establishment_id, my_site.id, p_skill,
    p_contract, p_starts_on, p_ends_on, btrim(p_schedule), p_weekly_hours, p_pay_amount, p_pay_unit,
    p_meal, p_tips, p_housing, nullif(btrim(p_dress), ''), btrim(p_contact_name),
    nullif(btrim(p_description), ''), coalesce(p_flagged_terms, '{}'),
    case when p_publish then 'publiee' else 'brouillon' end,
    case when p_publish then now() end, case when p_publish then expiry end)
  on conflict (id) do update set
    skill_id = excluded.skill_id, contract = excluded.contract, starts_on = excluded.starts_on,
    ends_on = excluded.ends_on, schedule = excluded.schedule, weekly_hours = excluded.weekly_hours,
    pay_amount = excluded.pay_amount, pay_unit = excluded.pay_unit, meal = excluded.meal,
    tips = excluded.tips, housing = excluded.housing, dress = excluded.dress,
    contact_name = excluded.contact_name, description = excluded.description,
    flagged_terms = excluded.flagged_terms, status = excluded.status,
    published_at = excluded.published_at, expires_at = excluded.expires_at
  returning j.id into saved;
  if p_publish then perform private.log('offre_publiee', saved); end if;
  return saved;
end;
$$;

-- Ferme une offre et répond à tous ceux qui attendaient encore : personne ne reste sans
-- nouvelles. Renvoie les candidatures refusées, pour l'envoi des e-mails.
create function public.close_job(p_job uuid, p_status text) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare refused uuid[];
begin
  if p_status not in ('pourvue', 'retiree') then raise exception 'STATUT_INTERDIT'; end if;
  update public.jobs set status = p_status
  where id = p_job and status = 'publiee' and (private.is_member(establishment_id)
    or (p_status = 'retiree' and private.is_admin()));
  if not found then raise exception 'INTERDIT'; end if;
  with closed as (
    update public.applications set status = 'refusee', answered_at = coalesce(answered_at, now())
    where job_id = p_job and status in ('envoyee', 'vue', 'contactee', 'entretien') returning id)
  select coalesce(array_agg(id), '{}') into refused from closed;
  perform private.log('offre_' || p_status, p_job);
  return refused;
end;
$$;

---------------------------------------------------------------- Actions : candidatures

create function public.apply_to_job(p_job uuid, p_message text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if not exists (select 1 from public.candidates c join public.profiles p on p.id = c.profile_id
                 where c.profile_id = auth.uid() and p.suspended_at is null) then
    raise exception 'PROFIL_REQUIS';
  end if;
  if not private.is_public_job(p_job) then raise exception 'OFFRE_FERMEE'; end if;
  insert into public.applications (job_id, candidate_id, message)
  values (p_job, auth.uid(), nullif(btrim(p_message), ''))
  on conflict (job_id, candidate_id) do nothing returning id into new_id;
  if new_id is null then raise exception 'DEJA_POSTULE'; end if;
  return new_id;
end;
$$;

create function public.withdraw_application(p_application uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.applications set status = 'retiree'
  where id = p_application and candidate_id = auth.uid() and status not in ('refusee', 'retiree');
  if not found then raise exception 'INTERDIT'; end if;
end;
$$;

-- Passages autorisés. « vue » est posée à l'ouverture, les autres par un bouton.
create function public.move_application(p_application uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare current text;
begin
  select a.status into current from public.applications a join public.jobs j on j.id = a.job_id
  where a.id = p_application and private.is_member(j.establishment_id) for update of a;
  if current is null then raise exception 'INTERDIT'; end if;
  if not (case p_status
      when 'vue' then current = 'envoyee'
      when 'contactee' then current in ('envoyee', 'vue')
      when 'entretien' then current in ('envoyee', 'vue', 'contactee')
      when 'retenue' then current in ('envoyee', 'vue', 'contactee', 'entretien')
      when 'refusee' then current in ('envoyee', 'vue', 'contactee', 'entretien')
      else false end) then
    raise exception 'STATUT_INTERDIT';
  end if;
  update public.applications set status = p_status, seen_at = coalesce(seen_at, now()),
    answered_at = case when p_status = 'vue' then answered_at else coalesce(answered_at, now()) end
  where id = p_application;
end;
$$;

---------------------------------------------------------------- Lectures pour les écrans
-- security invoker (par défaut) : RLS s'applique, avec les droits de la personne connectée.

create function public.my_context() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'role', p.role, 'firstName', p.first_name, 'suspended', p.suspended_at is not null,
    'admin', exists (select 1 from public.admins a where a.profile_id = p.id),
    'establishment', (
      select jsonb_build_object('id', e.id, 'name', e.name, 'status', e.status)
      from public.members m join public.establishments e on e.id = m.establishment_id
      where m.profile_id = p.id limit 1),
    'candidate', (
      select jsonb_build_object('city', c.city, 'experience', c.experience, 'about', c.about,
        'phone', cp.phone,
        'skills', (select coalesce(jsonb_agg(cs.skill_id), '[]') from public.candidate_skills cs
                   where cs.profile_id = c.profile_id))
      from public.candidates c join public.candidate_private cp using (profile_id)
      where c.profile_id = p.id))
  from public.profiles p where p.id = auth.uid();
$$;

create function private.job_json(j public.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', j.id, 'skill', s.name, 'skillId', j.skill_id, 'contract', j.contract,
    'startsOn', j.starts_on, 'endsOn', j.ends_on, 'schedule', j.schedule,
    'weeklyHours', j.weekly_hours, 'payAmount', j.pay_amount, 'payUnit', j.pay_unit,
    'meal', j.meal, 'tips', j.tips, 'housing', j.housing, 'dress', j.dress,
    'contactName', j.contact_name, 'description', j.description, 'status',
    case when j.status = 'publiee' and j.expires_at <= now() then 'expiree' else j.status end,
    'publishedAt', j.published_at, 'expiresAt', j.expires_at,
    'establishment', e.name, 'cuisine', e.cuisine, 'city', si.city, 'district', si.district)
  from public.skills s, public.establishments e, public.sites si
  where s.id = j.skill_id and e.id = j.establishment_id and si.id = j.site_id;
$$;

create function public.search_jobs(
  p_city text default null, p_family text default null, p_contract text default null
) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.job_json(j) order by j.starts_on, j.published_at desc), '[]')
  from (
    select j.* from public.jobs j
    join public.sites si on si.id = j.site_id
    join public.skills s on s.id = j.skill_id
    where private.is_public_job(j.id)
      and (p_city is null or lower(si.city) = lower(btrim(p_city)))
      and (p_family is null or s.family = p_family)
      and (p_contract is null or j.contract = p_contract)
    order by j.starts_on, j.published_at desc limit 100
  ) j;
$$;

create function public.get_job(p_job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select private.job_json(j) || jsonb_build_object(
    'open', private.is_public_job(j.id),
    'mine', private.is_member(j.establishment_id),
    'application', (select a.status from public.applications a
                    where a.job_id = j.id and a.candidate_id = auth.uid()))
  from public.jobs j where j.id = p_job;
$$;

create function public.my_applications() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'status', a.status, 'sentAt', a.sent_at, 'job', private.job_json(j),
    'address', sp.address, 'phone', sp.phone) order by a.sent_at desc), '[]')
  from public.applications a join public.jobs j on j.id = a.job_id
  left join public.site_private sp on sp.site_id = j.site_id
  where a.candidate_id = auth.uid();
$$;

create function public.my_jobs() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.job_json(j) || jsonb_build_object(
    'applications', (select count(*) from public.applications a where a.job_id = j.id),
    'unseen', (select count(*) from public.applications a where a.job_id = j.id and a.status = 'envoyee'))
    order by j.created_at desc), '[]')
  from public.jobs j where private.is_member(j.establishment_id);
$$;

create function public.job_applications(p_job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'status', a.status, 'message', a.message, 'sentAt', a.sent_at,
    'firstName', p.first_name, 'city', c.city, 'experience', c.experience, 'about', c.about,
    'email', cp.email, 'phone', cp.phone,
    'skills', (select coalesce(jsonb_agg(s.name order by s.position), '[]')
      from public.candidate_skills cs join public.skills s on s.id = cs.skill_id
      where cs.profile_id = a.candidate_id)) order by a.sent_at), '[]')
  from public.applications a join public.jobs j on j.id = a.job_id
  left join public.profiles p on p.id = a.candidate_id
  left join public.candidates c on c.profile_id = a.candidate_id
  left join public.candidate_private cp on cp.profile_id = a.candidate_id
  where a.job_id = p_job and private.is_member(j.establishment_id);
$$;

create function public.establishments_to_review() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'name', e.name, 'siret', e.siret, 'createdAt', e.created_at, 'city', si.city,
    'address', sp.address, 'phone', sp.phone, 'result', k.result, 'officialName', k.official_name,
    'officialCity', k.official_city, 'activityCode', k.activity_code) order by e.created_at), '[]')
  from public.establishments e
  join public.sites si on si.establishment_id = e.id
  left join public.site_private sp on sp.site_id = si.id
  left join public.establishment_checks k on k.establishment_id = e.id
  where e.status = 'en_attente' and private.is_admin();
$$;

-- Offres en ligne dont le texte contient un terme suspect, publiées malgré l'alerte.
create function public.flagged_jobs() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.job_json(j) || jsonb_build_object('terms', j.flagged_terms)
    order by j.published_at desc), '[]')
  from public.jobs j
  where private.is_admin() and j.status = 'publiee' and j.expires_at > now()
    and cardinality(j.flagged_terms) > 0;
$$;

---------------------------------------------------------------- RGPD

create function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'compte', (select jsonb_build_object('email', u.email, 'cree_le', u.created_at)
               from auth.users u where u.id = auth.uid()),
    'profil', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'candidat', (select to_jsonb(c) from public.candidates c where c.profile_id = auth.uid()),
    'coordonnees', (select to_jsonb(c) from public.candidate_private c where c.profile_id = auth.uid()),
    'metiers', (select jsonb_agg(s.skill_id) from public.candidate_skills s where s.profile_id = auth.uid()),
    'candidatures', (select jsonb_agg(to_jsonb(a)) from public.applications a where a.candidate_id = auth.uid()),
    'etablissements', (select jsonb_agg(to_jsonb(e)) from public.establishments e
                       where private.is_member(e.id)),
    'adresses', (select jsonb_agg(to_jsonb(s) || to_jsonb(sp)) from public.sites s
                 join public.site_private sp on sp.site_id = s.id where private.is_member(s.establishment_id)),
    'offres', (select jsonb_agg(to_jsonb(j)) from public.jobs j where private.is_member(j.establishment_id)))
  where auth.uid() is not null;
$$;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NON_CONNECTE'; end if;
  -- Un établissement sans autre membre disparaît avec ses offres.
  delete from public.establishments e
  where private.is_member(e.id) and not exists (
    select 1 from public.members m where m.establishment_id = e.id and m.profile_id <> auth.uid());
  update public.audit_log set actor = null where actor = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;

---------------------------------------------------------------- Réservé au serveur

-- De quoi écrire un e-mail sur une candidature, sans donner les adresses au navigateur.
create function public.application_mail(p_application uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', a.status, 'jobId', j.id, 'skill', s.name, 'establishment', e.name,
    'firstName', p.first_name, 'candidateEmail', cp.email,
    'memberEmails', (select coalesce(jsonb_agg(u.email), '[]') from public.members m
                     join auth.users u on u.id = m.profile_id where m.establishment_id = e.id))
  from public.applications a
  join public.jobs j on j.id = a.job_id join public.skills s on s.id = j.skill_id
  join public.establishments e on e.id = j.establishment_id
  join public.profiles p on p.id = a.candidate_id
  join public.candidate_private cp on cp.profile_id = a.candidate_id
  where a.id = p_application;
$$;

create function public.establishment_mail(p_establishment uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', e.name, 'status', e.status,
    'memberEmails', (select coalesce(jsonb_agg(u.email), '[]') from public.members m
                     join auth.users u on u.id = m.profile_id where m.establishment_id = e.id))
  from public.establishments e where e.id = p_establishment;
$$;

create or replace function public.purge_expired() returns integer
language plpgsql security definer set search_path = '' as $$
declare deleted integer;
begin
  update public.jobs set status = 'expiree' where status = 'publiee' and expires_at <= now();
  delete from public.audit_log where at < now() - interval '1 year';
  delete from public.rate_limits where window_start < now() - interval '1 day';
  delete from public.preregistrations
  where confirmed_at is null and created_at < now() - interval '7 days';
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

---------------------------------------------------------------- Qui peut appeler quoi

-- On ferme tout, puis on ouvre fonction par fonction.
revoke execute on all functions in schema public, private from public, anon, authenticated;
grant execute on all functions in schema public, private to service_role;

grant execute on function private.is_admin(), private.is_member(uuid), private.is_public_job(uuid),
  private.has_applied(uuid), private.received_candidate(uuid, text[]), private.can_see_address(uuid),
  private.job_json(public.jobs)
to anon, authenticated;
grant execute on function public.search_jobs(text, text, text), public.minimum_pay(text, numeric, date)
to anon, authenticated;
grant execute on function public.my_context(), public.my_applications(), public.my_jobs(),
  public.job_applications(uuid), public.establishments_to_review(), public.flagged_jobs(), public.export_my_data(),
  public.delete_my_account(), public.close_job(uuid, text), public.apply_to_job(uuid, text),
  public.withdraw_application(uuid), public.move_application(uuid, text),
  public.review_establishment(uuid, boolean),
  public.save_candidate(text, text, text, text[], boolean, text, text),
  public.create_establishment(text, text, text, text, text, text, text, text),
  public.save_job(text, text, date, text, numeric, text, text, boolean, uuid, date, numeric,
    boolean, boolean, boolean, text, text, text[])
to authenticated;

-- get_job lit applications, fermée aux visiteurs : version publique sans candidature.
create function public.get_public_job(p_job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select private.job_json(j) || '{"open": true, "mine": false, "application": null}'::jsonb
  from public.jobs j where j.id = p_job and private.is_public_job(j.id);
$$;
revoke execute on function public.get_public_job(uuid) from public;
grant execute on function public.get_public_job(uuid) to anon, authenticated, service_role;
grant execute on function public.get_job(uuid) to authenticated;
