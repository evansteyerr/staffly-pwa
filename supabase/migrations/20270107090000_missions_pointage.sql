-- Phase 3, première partie : missions et pointage.
-- Une mission naît quand la personne retenue pour un extra confirme sa venue.
-- Ce relevé aide les deux parties. L'établissement reste responsable du temps de travail.

create table public.missions (
  application_id uuid primary key references public.applications (id) on delete cascade,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by text check (cancelled_by in ('candidat', 'etablissement')),
  -- Une liste, jamais de texte libre : personne n'a à écrire ici qu'il est malade.
  cancel_reason text check (cancel_reason in
    ('empechement', 'autre_poste', 'conditions', 'plus_besoin', 'fermeture', 'autre')),
  check ((cancelled_at is null) = (cancelled_by is null) and (cancelled_at is null) = (cancel_reason is null))
);

create table public.clockings (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.missions (application_id) on delete cascade,
  -- Jour où le service commence : un départ à 0 h 10 compte pour la veille.
  day date not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  break_minutes integer not null default 0 check (break_minutes between 0 and 360),
  -- Écrit après coup par l'extra, au moins en partie.
  manual boolean not null default false,
  check (ended_at is null or (ended_at >= started_at and ended_at <= started_at + interval '16 hours'
    and ended_at - started_at >= make_interval(mins => break_minutes)))
);
create index on public.clockings (application_id, started_at);
-- Un seul service en cours à la fois.
create unique index on public.clockings (application_id, day) where ended_at is null;

do $$
declare t text;
begin
  foreach t in array array['missions', 'clockings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
-- Qui peut lire la candidature peut lire sa mission : l'extra, et l'établissement s'il n'est pas bloqué.
create policy lecture on public.missions for select to authenticated using (
  exists (select 1 from public.applications a where a.id = application_id));
create policy lecture on public.clockings for select to authenticated using (
  exists (select 1 from public.applications a where a.id = application_id));

---------------------------------------------------------------- Règles

create function private.last_day(j public.jobs) returns date
language sql immutable set search_path = '' as $$ select coalesce(j.ends_on, j.starts_on); $$;

-- Un extra se confirme toujours. Une offre urgente aussi, quel que soit le contrat.
create function private.awaits_confirmation(a public.applications, j public.jobs) returns boolean
language sql stable set search_path = '' as $$
  select a.status = 'retenue' and a.confirmed_at is null and (j.urgent or j.contract = 'extra')
    and j.status in ('publiee', 'pourvue', 'expiree') and private.last_day(j) >= private.paris_today();
$$;

create function private.mission_json(p_application uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('cancelledAt', m.cancelled_at, 'cancelledBy', m.cancelled_by, 'reason', m.cancel_reason,
    'clockings', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'day', k.day, 'startedAt', k.started_at,
        'endedAt', k.ended_at, 'breakMinutes', k.break_minutes, 'manual', k.manual) order by k.started_at), '[]')
      from public.clockings k where k.application_id = m.application_id))
  from public.missions m where m.application_id = p_application;
$$;

-- L'offre de ma mission. Verrouille la mission : deux touches rapides ne font pas deux pointages.
create function private.my_mission_job(p_application uuid) returns public.jobs
language plpgsql security definer set search_path = '' as $$
declare found_job public.jobs;
begin
  perform 1 from public.missions m join public.applications a on a.id = m.application_id
    join public.profiles p on p.id = a.candidate_id
  where m.application_id = p_application and a.candidate_id = auth.uid() and a.status = 'retenue'
    and m.cancelled_at is null and p.suspended_at is null
  for update of m;
  if not found then raise exception 'INTERDIT'; end if;
  select j.* into found_job from public.jobs j join public.applications a on a.job_id = j.id
  where a.id = p_application;
  return found_job;
end;
$$;

-- Une coupure, c'est deux services dans la journée.
create function private.day_is_full(p_application uuid, p_day date, p_shift text) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) >= case when p_shift = 'coupure' then 2 else 1 end or count(*) filter (where ended_at is null) > 0
  from public.clockings where application_id = p_application and day = p_day;
$$;

---------------------------------------------------------------- Pointer

create function public.start_work(p_application uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs := private.my_mission_job(p_application);
  today date := private.paris_today();
begin
  if today not between j.starts_on and private.last_day(j) then raise exception 'PAS_AUJOURDHUI'; end if;
  if private.day_is_full(p_application, today, j.shift) then raise exception 'DEJA_POINTE'; end if;
  insert into public.clockings (application_id, day, started_at)
  values (p_application, today, date_trunc('minute', now()));
end;
$$;

create function public.end_work(p_application uuid, p_break integer) returns void
language plpgsql security definer set search_path = '' as $$
declare target public.clockings;
begin
  perform private.my_mission_job(p_application);
  select k.* into target from public.clockings k
  where k.application_id = p_application and k.ended_at is null and k.started_at > now() - interval '16 hours'
  order by k.started_at desc limit 1;
  if not found then raise exception 'PAS_COMMENCE'; end if;
  if p_break is null or p_break not between 0 and 360
    or date_trunc('minute', now()) - target.started_at < make_interval(mins => p_break) then
    raise exception 'PAUSE_TROP_LONGUE';
  end if;
  update public.clockings set ended_at = date_trunc('minute', now()), break_minutes = p_break where id = target.id;
end;
$$;

-- Bouton touché par erreur : réparable pendant 10 minutes.
create function public.undo_clocking(p_application uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.my_mission_job(p_application);
  delete from public.clockings where id = (
    select k.id from public.clockings k where k.application_id = p_application order by k.started_at desc limit 1)
    and not manual and started_at > now() - interval '11 minutes';
  if not found then raise exception 'TROP_TARD'; end if;
end;
$$;

-- Oubli : l'extra écrit ses heures, et l'écran le montre à l'établissement.
-- Une arrivée déjà pointée ne change pas, seul le départ s'ajoute.
create function public.write_hours(p_application uuid, p_day date, p_start time, p_end time, p_break integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs := private.my_mission_job(p_application);
  target public.clockings;
  first_at timestamptz;
  last_at timestamptz;
begin
  if p_day is null or p_end is null or p_day not between j.starts_on and private.last_day(j)
    or p_day > private.paris_today() or p_day < private.paris_today() - 14 then
    raise exception 'JOUR_INTERDIT';
  end if;
  select k.* into target from public.clockings k
  where k.application_id = p_application and k.day = p_day and k.ended_at is null;
  if target.id is null and private.day_is_full(p_application, p_day, j.shift) then raise exception 'DEJA_POINTE'; end if;
  if target.id is null and p_start is null then raise exception 'ARRIVEE_REQUISE'; end if;
  first_at := coalesce(target.started_at, (p_day + p_start) at time zone 'Europe/Paris');
  last_at := (p_day + p_end) at time zone 'Europe/Paris';
  -- Un départ plus tôt que l'arrivée est après minuit.
  if last_at <= first_at then last_at := (p_day + 1 + p_end) at time zone 'Europe/Paris'; end if;
  if last_at > now() then raise exception 'HEURE_FUTURE'; end if;
  if last_at - first_at > interval '16 hours' then raise exception 'TROP_LONG'; end if;
  if p_break is null or p_break not between 0 and 360 or last_at - first_at < make_interval(mins => p_break) then
    raise exception 'PAUSE_TROP_LONGUE';
  end if;
  if exists (select 1 from public.clockings k where k.application_id = p_application and k.id is distinct from target.id
             and k.started_at < last_at and coalesce(k.ended_at, now()) > first_at) then
    raise exception 'CHEVAUCHEMENT';
  end if;
  if target.id is null then
    insert into public.clockings (application_id, day, started_at, ended_at, break_minutes, manual)
    values (p_application, p_day, first_at, last_at, p_break, true);
  else
    update public.clockings set ended_at = last_at, break_minutes = p_break, manual = true where id = target.id;
  end if;
end;
$$;

---------------------------------------------------------------- Annuler

-- Par l'un ou l'autre, tant qu'il reste un service à venir. Les heures déjà faites restent.
create function public.cancel_mission(p_application uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; who text; today date := private.paris_today();
begin
  select case when a.candidate_id = auth.uid() then 'candidat' else 'etablissement' end into who
  from public.missions m join public.applications a on a.id = m.application_id join public.jobs o on o.id = a.job_id
  where m.application_id = p_application and m.cancelled_at is null
    and (a.candidate_id = auth.uid() or (private.is_member(o.establishment_id)
      and not private.is_blocked(a.candidate_id, o.establishment_id)))
  for update of m;
  if who is null then raise exception 'INTERDIT'; end if;
  select o.* into j from public.jobs o join public.applications a on a.job_id = o.id where a.id = p_application;
  if private.last_day(j) < today or exists (select 1 from public.clockings k where k.application_id = p_application
      and (k.ended_at is null or (k.day = today and private.last_day(j) = today))) then
    raise exception 'DEJA_COMMENCEE';
  end if;
  if p_reason is null or not (p_reason = any (case who when 'candidat' then array['empechement', 'autre_poste', 'conditions', 'autre']
      else array['plus_besoin', 'fermeture', 'autre'] end)) then
    raise exception 'RAISON_REQUISE';
  end if;
  update public.missions set cancelled_at = now(), cancelled_by = who, cancel_reason = p_reason
  where application_id = p_application;
  perform private.log('mission_annulee', p_application, who);
end;
$$;

---------------------------------------------------------------- Ce qui change autour

-- Seule une offre urgente se ferme toute seule : sinon on peut chercher plusieurs personnes.
create or replace function public.confirm_application(p_application uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare j public.jobs;
begin
  update public.applications a set confirmed_at = now() from public.jobs o
  where a.id = p_application and a.candidate_id = auth.uid() and o.id = a.job_id
    and private.awaits_confirmation(a, o);
  if not found then raise exception 'INTERDIT'; end if;
  select o.* into j from public.jobs o join public.applications a on a.job_id = o.id where a.id = p_application;
  if j.contract = 'extra' then insert into public.missions (application_id) values (p_application); end if;
  if not j.urgent then return '{}'; end if;
  update public.jobs set status = 'pourvue' where id = j.id and status = 'publiee';
  if not found then return '{}'; end if;
  perform private.log('offre_pourvue', j.id);
  return private.refuse_waiting(j.id);
end;
$$;

-- Une mission confirmée s'annule, elle ne disparaît pas.
create or replace function public.withdraw_application(p_application uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.missions m join public.applications a on a.id = m.application_id
             where m.application_id = p_application and a.candidate_id = auth.uid()) then
    raise exception 'MISSION_CONFIRMEE';
  end if;
  update public.applications set status = 'retiree'
  where id = p_application and candidate_id = auth.uid() and status not in ('refusee', 'retiree');
  if not found then raise exception 'INTERDIT'; end if;
end;
$$;

create or replace function public.block_establishment(p_establishment uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.candidates where profile_id = auth.uid()) then
    raise exception 'PROFIL_REQUIS';
  end if;
  if not p_on then
    delete from public.blocked_establishments
    where profile_id = auth.uid() and establishment_id = p_establishment;
    return;
  end if;
  -- Sinon l'établissement attendrait quelqu'un sans savoir qu'il ne vient plus.
  if exists (select 1 from public.missions m join public.applications a on a.id = m.application_id
             join public.jobs j on j.id = a.job_id
             where a.candidate_id = auth.uid() and j.establishment_id = p_establishment
               and m.cancelled_at is null and private.last_day(j) >= private.paris_today()
               -- Dernier service commencé ou fini : plus rien à annuler, on peut partir.
               and not exists (select 1 from public.clockings k
                 where k.application_id = a.id and k.day = private.last_day(j))) then
    raise exception 'MISSION_PREVUE';
  end if;
  insert into public.blocked_establishments (profile_id, establishment_id)
  select auth.uid(), e.id from public.establishments e where e.id = p_establishment
  on conflict do nothing;
  delete from public.talent_pool where candidate_id = auth.uid() and establishment_id = p_establishment;
  update public.applications a set status = 'retiree' from public.jobs j
  where j.id = a.job_id and j.establishment_id = p_establishment and a.candidate_id = auth.uid()
    and a.status not in ('refusee', 'retiree')
    -- Une mission passée reste au dossier. Le blocage suffit à la cacher.
    and not exists (select 1 from public.missions m where m.application_id = a.id);
end;
$$;

create or replace function public.my_applications() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'status', a.status, 'sentAt', a.sent_at, 'job', private.job_json(j),
    'confirmedAt', a.confirmed_at,
    'toConfirm', private.awaits_confirmation(a, j),
    'mission', exists (select 1 from public.missions m where m.application_id = a.id),
    'address', private.full_address(sp.address, sp.postcode, si.city), 'phone', sp.phone) order by a.sent_at desc), '[]')
  from public.applications a join public.jobs j on j.id = a.job_id
  left join public.sites si on si.id = j.site_id
  left join public.site_private sp on sp.site_id = j.site_id
  where a.candidate_id = auth.uid();
$$;

create or replace function public.job_applications(p_job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'status', a.status, 'message', a.message, 'sentAt', a.sent_at,
    'confirmedAt', a.confirmed_at, 'mission', private.mission_json(a.id),
    -- Seulement pour un extra, et seulement ce jour-là : le planning entier reste privé.
    'free', case when j.contract = 'extra' then private.is_free(a.candidate_id, j.starts_on, j.shift) end,
    'kept', exists (select 1 from public.talent_pool t
      where t.establishment_id = j.establishment_id and t.candidate_id = a.candidate_id),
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

-- Toutes mes missions, ou une seule. La plus récente d'abord.
create function public.my_missions(p_application uuid default null) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.mission_json(a.id) || jsonb_build_object(
    'id', a.id, 'job', private.job_json(j),
    'address', private.full_address(sp.address, sp.postcode, si.city), 'phone', sp.phone)
    order by j.starts_on desc, a.sent_at desc), '[]')
  from public.missions m join public.applications a on a.id = m.application_id
  join public.jobs j on j.id = a.job_id
  left join public.sites si on si.id = j.site_id
  left join public.site_private sp on sp.site_id = j.site_id
  where a.candidate_id = auth.uid() and (p_application is null or a.id = p_application);
$$;

-- Une annulation s'envoie toujours ('mission'), même si la personne a coupé les autres e-mails.
create or replace function public.application_mail(p_application uuid, p_topic text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with wanted as (
    select p.id, case p_topic when 'mission' then true when 'messages' then coalesce(n.messages, true)
      else coalesce(n.applications, true) end as yes
    from public.profiles p left join public.notification_settings n on n.profile_id = p.id
    where p.suspended_at is null)
  select jsonb_build_object(
    'status', a.status, 'jobId', j.id, 'skill', s.name, 'establishment', e.name,
    'firstName', p.first_name, 'urgent', j.urgent,
    'contract', j.contract, 'startsOn', j.starts_on, 'endsOn', j.ends_on,
    'candidate', (select jsonb_build_object('id', w.id, 'email', cp.email) from wanted w
      where w.id = a.candidate_id and w.yes),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email)), '[]')
      from public.members m join auth.users u on u.id = m.profile_id
      join wanted w on w.id = m.profile_id and w.yes where m.establishment_id = e.id))
  from public.applications a
  join public.jobs j on j.id = a.job_id join public.skills s on s.id = j.skill_id
  join public.establishments e on e.id = j.establishment_id
  join public.profiles p on p.id = a.candidate_id
  join public.candidate_private cp on cp.profile_id = a.candidate_id
  where a.id = p_application;
$$;

create or replace function public.purge_expired() returns integer
language plpgsql security definer set search_path = '' as $$
declare deleted integer;
begin
  update public.jobs set status = 'expiree' where status = 'publiee' and expires_at <= now();
  delete from public.audit_log where at < now() - interval '1 year';
  delete from public.rate_limits where window_start < now() - interval '1 day';
  delete from public.availabilities where day < private.paris_today();
  delete from public.notifications where created_at < now() - interval '60 days';
  delete from public.talent_pool where added_at < now() - interval '2 years';
  -- Un salaire se réclame pendant 3 ans : les heures pointées se gardent autant, pas plus.
  delete from public.missions m using public.applications a, public.jobs j
  where a.id = m.application_id and j.id = a.job_id
    and private.last_day(j) < private.paris_today() - interval '3 years';
  delete from public.preregistrations
  where confirmed_at is null and created_at < now() - interval '7 days';
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'compte', (select jsonb_build_object('email', u.email, 'cree_le', u.created_at)
               from auth.users u where u.id = auth.uid()),
    'profil', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'candidat', (select to_jsonb(c) from public.candidates c where c.profile_id = auth.uid()),
    'coordonnees', (select to_jsonb(c) from public.candidate_private c where c.profile_id = auth.uid()),
    'metiers', (select jsonb_agg(s.skill_id) from public.candidate_skills s where s.profile_id = auth.uid()),
    'disponibilites', (select jsonb_agg(to_jsonb(a) - 'profile_id') from public.availabilities a where a.profile_id = auth.uid()),
    'reglages', (select to_jsonb(n) from public.notification_settings n where n.profile_id = auth.uid()),
    'appareils', (select jsonb_agg(s.created_at) from public.push_subscriptions s where s.profile_id = auth.uid()),
    'offres_proposees', (select jsonb_agg(to_jsonb(n) - 'profile_id') from public.notifications n where n.profile_id = auth.uid()),
    'viviers', (select jsonb_agg(jsonb_build_object('etablissement', e.name, 'note', t.note, 'depuis', t.added_at))
      from public.talent_pool t join public.establishments e on e.id = t.establishment_id where t.candidate_id = auth.uid()),
    'bloques', (select jsonb_agg(e.name) from public.blocked_establishments b
      join public.establishments e on e.id = b.establishment_id where b.profile_id = auth.uid()),
    'candidatures', (select jsonb_agg(to_jsonb(a)) from public.applications a where a.candidate_id = auth.uid()),
    'missions', (select jsonb_agg(to_jsonb(m) || jsonb_build_object('pointages',
        (select jsonb_agg(to_jsonb(k) - 'application_id' order by k.started_at) from public.clockings k
         where k.application_id = m.application_id)))
      from public.missions m join public.applications a on a.id = m.application_id where a.candidate_id = auth.uid()),
    'favoris', (select jsonb_agg(f.job_id) from public.favorites f where f.profile_id = auth.uid()),
    'messages_envoyes', (select jsonb_agg(jsonb_build_object('le', m.sent_at, 'texte', m.body) order by m.id)
      from public.messages m join public.applications a on a.id = m.application_id
      join public.jobs j on j.id = a.job_id
      where (m.from_candidate and a.candidate_id = auth.uid())
        or (not m.from_candidate and private.is_member(j.establishment_id))),
    'etablissements', (select jsonb_agg(to_jsonb(e)) from public.establishments e
                       where private.is_member(e.id)),
    'adresses', (select jsonb_agg(to_jsonb(s) || to_jsonb(sp)) from public.sites s
                 join public.site_private sp on sp.site_id = s.id where private.is_member(s.establishment_id)),
    'offres', (select jsonb_agg(to_jsonb(j)) from public.jobs j where private.is_member(j.establishment_id)))
  where auth.uid() is not null;
$$;

-- Extras déjà confirmés avant cette mise à jour.
insert into public.missions (application_id, created_at)
select a.id, a.confirmed_at from public.applications a join public.jobs j on j.id = a.job_id
where a.confirmed_at is not null and a.status = 'retenue' and j.contract = 'extra';

---------------------------------------------------------------- Qui peut appeler quoi

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.proname = any (array[
      'last_day', 'awaits_confirmation', 'mission_json', 'my_mission_job', 'day_is_full', 'start_work', 'end_work',
      'undo_clocking', 'write_hours', 'cancel_mission', 'my_missions']) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant execute on function private.last_day(public.jobs),
  private.awaits_confirmation(public.applications, public.jobs), private.mission_json(uuid),
  public.start_work(uuid), public.end_work(uuid, integer), public.undo_clocking(uuid),
  public.write_hours(uuid, date, time, time, integer), public.cancel_mission(uuid, text),
  public.my_missions(uuid) to authenticated;
