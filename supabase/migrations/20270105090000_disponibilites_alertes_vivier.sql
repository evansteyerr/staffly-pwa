-- Phase 2 : disponibilités, alertes, confirmation d'une urgence, vivier, établissements bloqués.

---------------------------------------------------------------- Tables

-- Soit un jour de la semaine (1 = lundi), soit une date. La date l'emporte sur la semaine.
-- « Dispo ce soir » est une ligne datée d'aujourd'hui : elle ne vaut plus rien demain.
-- « Journée » = midi et soir.
create table public.availabilities (
  profile_id uuid not null references public.candidates (profile_id) on delete cascade,
  weekday smallint check (weekday between 1 and 7),
  day date,
  shift text not null check (shift in ('midi', 'soir')),
  free boolean not null default true,
  check (num_nonnulls(weekday, day) = 1),
  unique nulls not distinct (profile_id, weekday, day, shift)
);

-- Une ligne absente vaut les valeurs par défaut. Les alertes d'offres se demandent, jamais d'office.
create table public.notification_settings (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  offers boolean not null default false,
  urgent boolean not null default false,
  night boolean not null default false,
  applications boolean not null default true,
  messages boolean not null default true,
  radius_km smallint not null default 20 check (radius_km in (5, 10, 20, 50)),
  -- Centre de la ville du candidat, à 1 km près. Jamais son adresse.
  lat numeric(5, 2), lng numeric(5, 2)
);

-- Ce qui a déjà été proposé à quelqu'un : on ne propose pas deux fois la même offre.
create table public.notifications (
  profile_id uuid not null references public.candidates (profile_id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  kind text not null check (kind in ('alerte', 'invitation')),
  created_at timestamptz not null default now(),
  primary key (profile_id, job_id, kind)
);

-- Adresse de notification d'un appareil, donnée par son navigateur.
create table public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (profile_id);

create table public.talent_pool (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  candidate_id uuid not null references public.candidates (profile_id) on delete cascade,
  note text check (char_length(note) <= 500),
  added_at timestamptz not null default now(),
  unique (establishment_id, candidate_id)
);
create index on public.talent_pool (candidate_id);

create table public.blocked_establishments (
  profile_id uuid not null references public.candidates (profile_id) on delete cascade,
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, establishment_id)
);

alter table public.applications add column confirmed_at timestamptz;

do $$
declare t text;
begin
  foreach t in array array['availabilities', 'notification_settings', 'notifications',
    'push_subscriptions', 'talent_pool', 'blocked_establishments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
create policy lecture on public.availabilities for select to authenticated using (profile_id = auth.uid());
create policy lecture on public.notification_settings for select to authenticated using (profile_id = auth.uid());
create policy lecture on public.notifications for select to authenticated using (profile_id = auth.uid());
create policy lecture on public.push_subscriptions for select to authenticated using (profile_id = auth.uid());
create policy lecture on public.talent_pool for select to authenticated using (private.is_member(establishment_id));
-- L'établissement ne sait pas qu'il est bloqué.
create policy lecture on public.blocked_establishments for select to authenticated using (profile_id = auth.uid());

---------------------------------------------------------------- Blocage : un établissement bloqué ne voit plus rien

create function private.is_blocked(p_candidate uuid, p_establishment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocked_establishments b
    where b.profile_id = p_candidate and b.establishment_id = p_establishment);
$$;

create or replace function private.received_candidate(p_candidate uuid, p_statuses text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.applications a join public.jobs j on j.id = a.job_id
    where a.candidate_id = p_candidate and a.status = any (p_statuses)
      and private.is_member(j.establishment_id)
      and not private.is_blocked(p_candidate, j.establishment_id)
  );
$$;

drop policy lecture on public.applications;
create policy lecture on public.applications for select to authenticated using (
  candidate_id = auth.uid()
  or (status <> 'retiree' and exists (
    select 1 from public.jobs j where j.id = job_id and private.is_member(j.establishment_id)
      and not private.is_blocked(candidate_id, j.establishment_id)))
);

create function public.block_establishment(p_establishment uuid, p_on boolean) returns void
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
  insert into public.blocked_establishments (profile_id, establishment_id)
  select auth.uid(), e.id from public.establishments e where e.id = p_establishment
  on conflict do nothing;
  delete from public.talent_pool where candidate_id = auth.uid() and establishment_id = p_establishment;
  update public.applications a set status = 'retiree' from public.jobs j
  where j.id = a.job_id and j.establishment_id = p_establishment and a.candidate_id = auth.uid()
    and a.status not in ('refusee', 'retiree');
end;
$$;

create or replace function public.apply_to_job(p_job uuid, p_message text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if not exists (select 1 from public.candidates c join public.profiles p on p.id = c.profile_id
                 where c.profile_id = auth.uid() and p.suspended_at is null) then
    raise exception 'PROFIL_REQUIS';
  end if;
  if not private.is_public_job(p_job) then raise exception 'OFFRE_FERMEE'; end if;
  if private.is_blocked(auth.uid(), (select establishment_id from public.jobs where id = p_job)) then
    raise exception 'ETABLISSEMENT_BLOQUE';
  end if;
  insert into public.applications (job_id, candidate_id, message)
  values (p_job, auth.uid(), nullif(btrim(p_message), ''))
  on conflict (job_id, candidate_id) do nothing returning id into new_id;
  if new_id is null then raise exception 'DEJA_POSTULE'; end if;
  return new_id;
end;
$$;

---------------------------------------------------------------- Disponibilités

-- Null = la personne n'a rien indiqué. On ne la dit alors ni libre ni prise.
create function private.is_free(p_candidate uuid, p_day date, p_shift text) returns boolean
language sql stable security definer set search_path = '' as $$
  with slots as (
    select s.shift, coalesce(
      (select a.free from public.availabilities a
       where a.profile_id = p_candidate and a.day = p_day and a.shift = s.shift),
      case when exists (select 1 from public.availabilities a
                        where a.profile_id = p_candidate and a.weekday is not null)
        then exists (select 1 from public.availabilities a where a.profile_id = p_candidate
          and a.weekday = extract(isodow from p_day) and a.shift = s.shift) end) as free
    from (values ('midi'), ('soir')) s (shift))
  select case when p_shift in ('midi', 'soir') then bool_or(free) filter (where shift = p_shift)
    when p_shift in ('journee', 'coupure') then bool_and(free)
    else bool_or(free) end
  from slots;
$$;

create function public.set_week_slot(p_weekday integer, p_shift text, p_free boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.candidates where profile_id = auth.uid()) then
    raise exception 'PROFIL_REQUIS';
  end if;
  if p_free then
    insert into public.availabilities (profile_id, weekday, shift)
    values (auth.uid(), p_weekday, p_shift) on conflict do nothing;
  else
    delete from public.availabilities
    where profile_id = auth.uid() and weekday = p_weekday and shift = p_shift;
  end if;
end;
$$;

create function public.set_day_slot(p_day date, p_shift text, p_free boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.candidates where profile_id = auth.uid()) then
    raise exception 'PROFIL_REQUIS';
  end if;
  if p_day not between private.paris_today() and private.paris_today() + 60 then
    raise exception 'DATE_PASSEE';
  end if;
  insert into public.availabilities (profile_id, day, shift, free)
  values (auth.uid(), p_day, p_shift, p_free)
  on conflict (profile_id, weekday, day, shift) do update set free = excluded.free;
end;
$$;

create function public.my_availability() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'week', (select coalesce(jsonb_agg(a.weekday || '-' || a.shift), '[]') from public.availabilities a
             where a.profile_id = auth.uid() and a.weekday is not null),
    'days', (select jsonb_agg(jsonb_build_object('day', d.day,
        'midi', coalesce(private.is_free(auth.uid(), d.day, 'midi'), false),
        'soir', coalesce(private.is_free(auth.uid(), d.day, 'soir'), false)) order by d.day)
      from (select private.paris_today() + n as day from generate_series(0, 13) n) d));
$$;

---------------------------------------------------------------- Réglages et appareils

create function public.save_notification_settings(
  p_offers boolean, p_urgent boolean, p_night boolean, p_applications boolean,
  p_messages boolean, p_radius integer
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and suspended_at is null) then
    raise exception 'PROFIL_REQUIS';
  end if;
  insert into public.notification_settings (profile_id, offers, urgent, night, applications, messages, radius_km)
  values (auth.uid(), p_offers, p_urgent, p_urgent and p_night, p_applications, p_messages, p_radius)
  on conflict (profile_id) do update set offers = excluded.offers, urgent = excluded.urgent,
    night = excluded.night, applications = excluded.applications, messages = excluded.messages,
    radius_km = excluded.radius_km;
end;
$$;

-- Dix appareils au plus. Un appareil qui change de compte suit le dernier connecté.
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and suspended_at is null) then
    raise exception 'PROFIL_REQUIS';
  end if;
  insert into public.push_subscriptions (endpoint, profile_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set profile_id = excluded.profile_id,
    p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from public.push_subscriptions where endpoint in (
    select s.endpoint from public.push_subscriptions s where s.profile_id = auth.uid()
    order by s.created_at desc offset 10);
end;
$$;

-- Réglages, établissements bloqués, et ceux qui gardent le candidat dans leur vivier.
create function public.my_notifications() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'offers', coalesce(n.offers, false), 'urgent', coalesce(n.urgent, false),
    'night', coalesce(n.night, false), 'applications', coalesce(n.applications, true),
    'messages', coalesce(n.messages, true), 'radius', coalesce(n.radius_km, 20),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name) order by e.name), '[]')
      from public.blocked_establishments b join public.establishments e on e.id = b.establishment_id
      where b.profile_id = p.id),
    'pools', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name) order by e.name), '[]')
      from public.talent_pool t join public.establishments e on e.id = t.establishment_id
      where t.candidate_id = p.id))
  from public.profiles p left join public.notification_settings n on n.profile_id = p.id
  where p.id = auth.uid();
$$;

---------------------------------------------------------------- Vivier

create function public.save_talent(p_application uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare home uuid; who uuid;
begin
  select j.establishment_id, a.candidate_id into home, who
  from public.applications a join public.jobs j on j.id = a.job_id
  where a.id = p_application and a.status <> 'retiree' and private.is_member(j.establishment_id)
    and not private.is_blocked(a.candidate_id, j.establishment_id);
  if home is null then raise exception 'INTERDIT'; end if;
  insert into public.talent_pool (establishment_id, candidate_id, note)
  values (home, who, nullif(btrim(p_note), ''))
  on conflict (establishment_id, candidate_id) do nothing;
end;
$$;

create function public.update_talent(p_talent uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.talent_pool set note = nullif(btrim(p_note), '')
  where id = p_talent and private.is_member(establishment_id);
  if not found then raise exception 'INTERDIT'; end if;
end;
$$;

create function public.remove_talent(p_talent uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.talent_pool where id = p_talent and private.is_member(establishment_id);
  if not found then raise exception 'INTERDIT'; end if;
end;
$$;

create function public.leave_pool(p_establishment uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.talent_pool where candidate_id = auth.uid() and establishment_id = p_establishment;
$$;

-- Prénom, ville, expérience, métiers : rien de plus. Ni téléphone, ni e-mail, ni planning.
create function public.my_talents() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'note', t.note, 'firstName', p.first_name, 'city', c.city, 'experience', c.experience,
    'skills', (select coalesce(jsonb_agg(s.name order by s.position), '[]')
      from public.candidate_skills cs join public.skills s on s.id = cs.skill_id
      where cs.profile_id = t.candidate_id),
    -- Offres en ligne où l'inviter a un sens.
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'skill', s.name,
        'startsOn', j.starts_on, 'endsOn', j.ends_on, 'contract', j.contract,
        'invited', exists (select 1 from public.notifications n where n.job_id = j.id
          and n.profile_id = t.candidate_id and n.kind = 'invitation')) order by j.starts_on), '[]')
      from public.jobs j join public.skills s on s.id = j.skill_id
      where j.establishment_id = t.establishment_id and private.is_public_job(j.id)
        and not exists (select 1 from public.applications a
          where a.job_id = j.id and a.candidate_id = t.candidate_id)))
    order by p.first_name, t.added_at), '[]')
  from public.talent_pool t
  join public.profiles p on p.id = t.candidate_id and p.suspended_at is null
  join public.candidates c on c.profile_id = t.candidate_id
  where private.is_member(t.establishment_id);
$$;

create function public.invite_talent(p_talent uuid, p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare talent public.talent_pool;
begin
  select t.* into talent from public.talent_pool t
  join public.jobs j on j.establishment_id = t.establishment_id and j.id = p_job
  where t.id = p_talent and private.is_member(t.establishment_id);
  if talent.id is null then raise exception 'INTERDIT'; end if;
  if not private.is_public_job(p_job) then raise exception 'OFFRE_FERMEE'; end if;
  if exists (select 1 from public.applications a
             where a.job_id = p_job and a.candidate_id = talent.candidate_id) then
    raise exception 'A_DEJA_POSTULE';
  end if;
  insert into public.notifications (profile_id, job_id, kind)
  values (talent.candidate_id, p_job, 'invitation') on conflict do nothing;
  if not found then raise exception 'DEJA_INVITE'; end if;
end;
$$;

create function public.my_invitations() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.job_json(j) order by j.starts_on), '[]')
  from public.notifications n join public.jobs j on j.id = n.job_id
  where n.profile_id = auth.uid() and n.kind = 'invitation' and private.is_public_job(j.id)
    and not exists (select 1 from public.applications a where a.job_id = j.id and a.candidate_id = auth.uid())
    and not exists (select 1 from public.blocked_establishments b
      where b.profile_id = auth.uid() and b.establishment_id = j.establishment_id);
$$;

---------------------------------------------------------------- Urgence : l'établissement choisit, le candidat confirme

create function private.refuse_waiting(p_job uuid) returns uuid[]
language sql security definer set search_path = '' as $$
  with closed as (
    update public.applications set status = 'refusee', answered_at = coalesce(answered_at, now())
    where job_id = p_job and status in ('envoyee', 'vue', 'contactee', 'entretien') returning id)
  select coalesce(array_agg(id), '{}') from closed;
$$;

create or replace function public.close_job(p_job uuid, p_status text) returns uuid[]
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('pourvue', 'retiree') then raise exception 'STATUT_INTERDIT'; end if;
  update public.jobs set status = p_status
  where id = p_job and status = 'publiee' and (private.is_member(establishment_id)
    or (p_status = 'retiree' and private.is_admin()));
  if not found then raise exception 'INTERDIT'; end if;
  perform private.log('offre_' || p_status, p_job);
  return private.refuse_waiting(p_job);
end;
$$;

-- La personne retenue confirme sa venue : l'offre urgente se ferme. Renvoie les candidatures refusées.
create function public.confirm_application(p_application uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  update public.applications a set confirmed_at = now() from public.jobs j
  where a.id = p_application and a.candidate_id = auth.uid() and a.status = 'retenue'
    and a.confirmed_at is null and j.id = a.job_id and j.urgent
    and j.status in ('publiee', 'pourvue') returning j.id into target;
  if target is null then raise exception 'INTERDIT'; end if;
  update public.jobs set status = 'pourvue' where id = target and status = 'publiee';
  if not found then return '{}'; end if;
  perform private.log('offre_pourvue', target);
  return private.refuse_waiting(target);
end;
$$;

---------------------------------------------------------------- Lectures modifiées

create or replace function public.my_applications() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'status', a.status, 'sentAt', a.sent_at, 'job', private.job_json(j),
    'confirmedAt', a.confirmed_at,
    'toConfirm', a.status = 'retenue' and a.confirmed_at is null and j.urgent
      and j.status in ('publiee', 'pourvue') and coalesce(j.ends_on, j.starts_on) >= private.paris_today(),
    'address', sp.address, 'phone', sp.phone) order by a.sent_at desc), '[]')
  from public.applications a join public.jobs j on j.id = a.job_id
  left join public.site_private sp on sp.site_id = j.site_id
  where a.candidate_id = auth.uid();
$$;

create or replace function public.job_applications(p_job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'status', a.status, 'message', a.message, 'sentAt', a.sent_at,
    'confirmedAt', a.confirmed_at,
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

create or replace function public.get_job(p_job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select private.job_json(j) || jsonb_build_object(
    'replyHours', private.reply_hours(j.establishment_id),
    'open', private.is_public_job(j.id),
    'mine', private.is_member(j.establishment_id),
    'establishmentId', j.establishment_id,
    'blocked', exists (select 1 from public.blocked_establishments b
      where b.profile_id = auth.uid() and b.establishment_id = j.establishment_id),
    'application', (select a.status from public.applications a
                    where a.job_id = j.id and a.candidate_id = auth.uid()))
  from public.jobs j where j.id = p_job;
$$;

---------------------------------------------------------------- Réservé au serveur

-- p_topic : réglage à respecter. Une personne qui l'a coupé n'apparaît pas dans la réponse.
drop function public.application_mail(uuid);
create function public.application_mail(p_application uuid, p_topic text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with wanted as (
    select p.id, case p_topic when 'messages' then coalesce(n.messages, true)
      else coalesce(n.applications, true) end as yes
    from public.profiles p left join public.notification_settings n on n.profile_id = p.id
    where p.suspended_at is null)
  select jsonb_build_object(
    'status', a.status, 'jobId', j.id, 'skill', s.name, 'establishment', e.name,
    'firstName', p.first_name, 'urgent', j.urgent,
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

create function public.invitation_mail(p_talent uuid, p_job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'email', cp.email, 'firstName', p.first_name,
    'skill', s.name, 'establishment', e.name)
  from public.talent_pool t join public.profiles p on p.id = t.candidate_id
  join public.candidate_private cp on cp.profile_id = p.id
  join public.jobs j on j.id = p_job join public.skills s on s.id = j.skill_id
  join public.establishments e on e.id = j.establishment_id
  left join public.notification_settings n on n.profile_id = p.id
  where t.id = p_talent and p.suspended_at is null and coalesce(n.applications, true);
$$;

-- Null efface la position : mieux vaut la ville seule qu'une ancienne position.
create function public.set_candidate_position(p_profile uuid, p_lat numeric, p_lng numeric) returns void
language sql set search_path = '' as $$
  insert into public.notification_settings (profile_id, lat, lng) values (p_profile, p_lat, p_lng)
  on conflict (profile_id) do update set lat = excluded.lat, lng = excluded.lng;
$$;

-- De 21 h à 8 h, heure de Paris.
create function private.is_night() returns boolean
language sql stable set search_path = '' as $$
  select extract(hour from now() at time zone 'Europe/Paris') not between 8 and 20;
$$;

/* Réserve les alertes à envoyer, et les note pour ne pas les renvoyer.
   Avec p_job : cette offre urgente, tout de suite, et la nuit seulement à ceux qui l'acceptent.
   Sans p_job : le résumé du matin, avec les urgences arrivées dans la nuit. Dix offres par personne. */
create function public.take_alerts(p_job uuid default null, p_limit integer default 200) returns jsonb
language sql security definer set search_path = '' as $$
  with matches as (
    select n.profile_id, j.id as job_id, private.is_urgent(j) as urgent,
      private.distance_km(n.lat, n.lng, si.lat, si.lng) as distance,
      case when j.contract = 'extra' then private.is_free(n.profile_id, j.starts_on, j.shift) end as free
    from public.jobs j
    join public.sites si on si.id = j.site_id
    join public.candidate_skills cs on cs.skill_id = j.skill_id
    join public.candidates c on c.profile_id = cs.profile_id
    join public.profiles p on p.id = c.profile_id and p.suspended_at is null
    join public.notification_settings n on n.profile_id = c.profile_id
    where private.is_public_job(j.id) and j.starts_on >= private.paris_today()
      and case when p_job is not null
        then j.id = p_job and private.is_urgent(j) and n.urgent and (n.night or not private.is_night())
        else (n.offers and j.published_at > now() - interval '3 days') or (n.urgent and private.is_urgent(j)) end
      and coalesce(private.distance_km(n.lat, n.lng, si.lat, si.lng) <= n.radius_km, lower(c.city) = lower(si.city))
      and not private.is_blocked(n.profile_id, j.establishment_id)
      and not exists (select 1 from public.applications a where a.job_id = j.id and a.candidate_id = n.profile_id)
      and not exists (select 1 from public.notifications x where x.job_id = j.id and x.profile_id = n.profile_id)
  ), ranked as (
    select m.*, row_number() over (partition by profile_id order by urgent desc, distance nulls last, job_id) as place,
      -- L'ordre change chaque jour : si la limite est atteinte, ce ne sont pas toujours les mêmes qui attendent.
      dense_rank() over (order by md5(profile_id::text || private.paris_today()), profile_id) as person
    from matches m where coalesce(m.free, true)
  ), taken as (
    insert into public.notifications (profile_id, job_id, kind)
    select profile_id, job_id, 'alerte' from ranked where place <= 10 and person <= p_limit
    on conflict do nothing returning profile_id, job_id
  )
  select coalesce(jsonb_agg(person), '[]') from (
    select jsonb_build_object('id', t.profile_id, 'email', cp.email, 'firstName', p.first_name,
      'jobs', jsonb_agg(private.job_json(j) || jsonb_build_object('distance', r.distance, 'free', r.free)
        order by r.place)) as person
    from taken t join ranked r using (profile_id, job_id) join public.jobs j on j.id = t.job_id
    join public.candidate_private cp on cp.profile_id = t.profile_id
    join public.profiles p on p.id = t.profile_id
    group by t.profile_id, cp.email, p.first_name) people;
$$;

-- L'envoi a échoué : ces offres seront proposées à nouveau.
create function public.release_alerts(p_profile uuid, p_jobs uuid[]) returns void
language sql set search_path = '' as $$
  delete from public.notifications where profile_id = p_profile and job_id = any (p_jobs) and kind = 'alerte';
$$;

-- Lien « ne plus recevoir d'alertes » des e-mails, sans se connecter.
create function public.stop_alerts(p_profile uuid) returns void
language sql set search_path = '' as $$
  update public.notification_settings set offers = false, urgent = false, night = false
  where profile_id = p_profile;
$$;

create function public.push_targets(p_profiles uuid[]) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('profile', s.profile_id, 'endpoint', s.endpoint,
    'p256dh', s.p256dh, 'auth', s.auth)), '[]')
  from public.push_subscriptions s where s.profile_id = any (p_profiles);
$$;
create function public.drop_push(p_endpoint text) returns void
language sql set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint;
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
  delete from public.preregistrations
  where confirmed_at is null and created_at < now() - interval '7 days';
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

-- Les notes du vivier sont des données sur le candidat : il les reçoit dans sa copie.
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

---------------------------------------------------------------- Qui peut appeler quoi

do $$
declare f regprocedure;
begin
  -- On ferme chaque nouvelle fonction, puis on ouvre.
  for f in select p.oid::regprocedure from pg_proc p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.proname = any (array[
      'is_blocked', 'is_free', 'is_night', 'refuse_waiting', 'block_establishment', 'set_week_slot', 'set_day_slot',
      'my_availability', 'save_notification_settings', 'save_push', 'my_notifications', 'save_talent',
      'update_talent', 'remove_talent', 'leave_pool', 'my_talents', 'invite_talent', 'my_invitations',
      'confirm_application', 'application_mail', 'invitation_mail', 'set_candidate_position', 'take_alerts',
      'release_alerts', 'stop_alerts', 'push_targets', 'drop_push']) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant execute on function private.is_blocked(uuid, uuid), private.is_free(uuid, date, text),
  public.block_establishment(uuid, boolean), public.set_week_slot(integer, text, boolean),
  public.set_day_slot(date, text, boolean), public.my_availability(),
  public.save_notification_settings(boolean, boolean, boolean, boolean, boolean, integer),
  public.save_push(text, text, text), public.my_notifications(), public.save_talent(uuid, text),
  public.update_talent(uuid, text), public.remove_talent(uuid), public.leave_pool(uuid),
  public.my_talents(), public.invite_talent(uuid, uuid), public.my_invitations(),
  public.confirm_application(uuid) to authenticated;
