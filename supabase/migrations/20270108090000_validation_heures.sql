-- Phase 3, deuxième partie : valider les heures, signaler un désaccord ou une absence, rappels.
-- Le pointage d'origine n'est jamais écrasé : la correction se range à côté.

alter table public.clockings
  add column validated_at timestamptz,
  add column proposed_start timestamptz,
  add column proposed_end timestamptz,
  add column proposed_break integer check (proposed_break between 0 and 360),
  add column proposed_reason text check (char_length(proposed_reason) between 3 and 300),
  add column proposed_at timestamptz,
  add column reminded_at timestamptz,
  add check (num_nonnulls(proposed_start, proposed_end, proposed_break, proposed_reason, proposed_at) in (0, 5)),
  add check (proposed_end >= proposed_start and proposed_end <= proposed_start + interval '16 hours'
    and proposed_end - proposed_start >= make_interval(mins => proposed_break)),
  add check (validated_at is null or ended_at is not null or proposed_at is not null);
alter table public.missions
  add column absent_day date,
  add column reminded_at timestamptz;

-- Un désaccord se relit par une personne. Il ne change ni la paie ni le contrat.
create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.missions (application_id) on delete cascade,
  kind text not null check (kind in ('heures', 'absence', 'annulation')),
  clocking_id uuid references public.clockings (id) on delete cascade,
  opened_by text not null check (opened_by in ('candidat', 'etablissement')),
  note text not null check (char_length(note) between 3 and 600),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  check ((kind = 'heures') = (clocking_id is not null))
);
create index on public.disputes (application_id);
-- Un seul désaccord ouvert par sujet.
create unique index on public.disputes (application_id, kind, coalesce(clocking_id, application_id)) where closed_at is null;
alter table public.disputes enable row level security;
revoke all on public.disputes from public, anon, authenticated;
grant select on public.disputes to authenticated;
grant select, insert, update, delete on public.disputes to service_role;
create policy lecture on public.disputes for select to authenticated using (
  exists (select 1 from public.applications a where a.id = application_id));

---------------------------------------------------------------- Lecture

create or replace function private.mission_json(p_application uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('cancelledAt', m.cancelled_at, 'cancelledBy', m.cancelled_by, 'reason', m.cancel_reason,
    'absentDay', m.absent_day,
    'disputes', (select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'clocking', d.clocking_id, 'by', d.opened_by,
        'note', d.note, 'openedAt', d.opened_at, 'closedAt', d.closed_at) order by d.opened_at), '[]')
      from public.disputes d where d.application_id = m.application_id),
    'clockings', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'day', k.day, 'startedAt', k.started_at,
        'endedAt', k.ended_at, 'breakMinutes', k.break_minutes, 'manual', k.manual, 'validatedAt', k.validated_at,
        'proposal', case when k.proposed_at is not null then jsonb_build_object('startedAt', k.proposed_start,
          'endedAt', k.proposed_end, 'breakMinutes', k.proposed_break, 'reason', k.proposed_reason) end)
        order by k.started_at), '[]')
      from public.clockings k where k.application_id = m.application_id))
  from public.missions m where m.application_id = p_application;
$$;

create or replace function public.my_jobs() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.job_json(j) || jsonb_build_object(
    'applications', (select count(*) from public.applications a where a.job_id = j.id),
    'unseen', (select count(*) from public.applications a where a.job_id = j.id and a.status = 'envoyee'),
    'toCheck', (select count(*) from public.clockings k join public.applications a on a.id = k.application_id
      where a.job_id = j.id and k.ended_at is not null and k.validated_at is null and k.proposed_at is null))
    order by j.created_at desc), '[]')
  from public.jobs j where private.is_member(j.establishment_id);
$$;

---------------------------------------------------------------- L'établissement valide ou corrige

-- Un service de mon établissement, verrouillé, tant qu'il n'est pas validé.
create function private.their_clocking(p_clocking uuid) returns public.clockings
language plpgsql security definer set search_path = '' as $$
declare found_clocking public.clockings;
begin
  select k.* into found_clocking from public.clockings k join public.applications a on a.id = k.application_id
    join public.jobs j on j.id = a.job_id
  where k.id = p_clocking and private.is_member(j.establishment_id)
    and not private.is_blocked(a.candidate_id, j.establishment_id)
  for update of k;
  if not found then raise exception 'INTERDIT'; end if;
  if found_clocking.validated_at is not null then raise exception 'DEJA_VALIDE'; end if;
  return found_clocking;
end;
$$;

create function private.close_disputes(p_application uuid, p_kind text, p_clocking uuid default null) returns void
language sql set search_path = '' as $$
  update public.disputes set closed_at = now()
  where application_id = p_application and kind = p_kind and closed_at is null and clocking_id is not distinct from p_clocking;
$$;

-- Valider le pointage de l'extra, tel quel. Possible aussi après une correction ou un désaccord.
create function public.validate_hours(p_clocking uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k public.clockings := private.their_clocking(p_clocking);
begin
  if k.ended_at is null then raise exception 'PAS_FINI'; end if;
  update public.clockings set validated_at = now(), proposed_start = null, proposed_end = null,
    proposed_break = null, proposed_reason = null, proposed_at = null where id = k.id;
  perform private.close_disputes(k.application_id, 'heures', k.id);
  perform private.clear_absence(k.application_id, k.day);
  return k.application_id;
end;
$$;

create function public.correct_hours(p_clocking uuid, p_start time, p_end time, p_break integer, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  k public.clockings := private.their_clocking(p_clocking);
  first_at timestamptz := (k.day + p_start) at time zone 'Europe/Paris';
  last_at timestamptz := (k.day + p_end) at time zone 'Europe/Paris';
begin
  if k.ended_at is null and k.started_at > now() - interval '16 hours' then raise exception 'PAS_FINI'; end if;
  if last_at <= first_at then last_at := (k.day + 1 + p_end) at time zone 'Europe/Paris'; end if;
  if last_at > now() then raise exception 'HEURE_FUTURE'; end if;
  if last_at - first_at > interval '16 hours' then raise exception 'TROP_LONG'; end if;
  if p_break is null or p_break not between 0 and 360 or last_at - first_at < make_interval(mins => p_break) then
    raise exception 'PAUSE_TROP_LONGUE';
  end if;
  if (first_at, last_at, p_break) is not distinct from (k.started_at, k.ended_at, k.break_minutes) then
    raise exception 'RIEN_A_CORRIGER';
  end if;
  update public.clockings set proposed_start = first_at, proposed_end = last_at, proposed_break = p_break,
    proposed_reason = btrim(p_reason), proposed_at = now(), reminded_at = null where id = k.id;
  -- Une nouvelle version remplace l'ancien désaccord : l'extra répond à celle-ci.
  perform private.close_disputes(k.application_id, 'heures', k.id);
  perform private.clear_absence(k.application_id, k.day);
  return k.application_id;
end;
$$;

---------------------------------------------------------------- L'extra répond

create function public.answer_correction(p_clocking uuid, p_agree boolean, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k public.clockings;
begin
  select c.* into k from public.clockings c join public.applications a on a.id = c.application_id
    join public.profiles p on p.id = a.candidate_id
  where c.id = p_clocking and a.candidate_id = auth.uid() and p.suspended_at is null
    and c.proposed_at is not null and c.validated_at is null
  for update of c;
  if not found then raise exception 'INTERDIT'; end if;
  if p_agree then
    update public.clockings set validated_at = now() where id = k.id;
    perform private.close_disputes(k.application_id, 'heures', k.id);
  else
    insert into public.disputes (application_id, kind, clocking_id, opened_by, note)
    values (k.application_id, 'heures', k.id, 'candidat', btrim(p_note)) on conflict do nothing;
    if not found then raise exception 'DEJA_SIGNALE'; end if;
  end if;
  return k.application_id;
end;
$$;

---------------------------------------------------------------- Absence

create function private.clear_absence(p_application uuid, p_day date) returns void
language plpgsql set search_path = '' as $$
begin
  update public.missions set absent_day = null where application_id = p_application and absent_day = p_day;
  if found then perform private.close_disputes(p_application, 'absence'); end if;
end;
$$;

-- p_day null : l'établissement s'est trompé, la personne est bien venue.
create function public.report_absence(p_application uuid, p_day date) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; previous date;
begin
  select m.absent_day into previous from public.missions m join public.applications a on a.id = m.application_id
    join public.jobs o on o.id = a.job_id
  where m.application_id = p_application and m.cancelled_at is null and private.is_member(o.establishment_id)
    and not private.is_blocked(a.candidate_id, o.establishment_id)
  for update of m;
  if not found then raise exception 'INTERDIT'; end if;
  if p_day is null then
    perform private.clear_absence(p_application, previous);
    return;
  end if;
  if previous is not null then raise exception 'DEJA_SIGNALE'; end if;
  select o.* into j from public.jobs o join public.applications a on a.job_id = o.id where a.id = p_application;
  if p_day not between j.starts_on and private.last_day(j) or p_day > private.paris_today()
    or p_day < private.paris_today() - 14 then raise exception 'JOUR_INTERDIT'; end if;
  if exists (select 1 from public.clockings k where k.application_id = p_application and k.day = p_day) then
    raise exception 'DEJA_POINTE';
  end if;
  update public.missions set absent_day = p_day where application_id = p_application;
  perform private.log('absence_signalee', p_application);
end;
$$;

-- Contester une absence (l'extra) ou une annulation (celui qui ne l'a pas décidée).
create function public.contest(p_application uuid, p_kind text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.missions; who text;
begin
  select case when a.candidate_id = auth.uid() then 'candidat' else 'etablissement' end into who
  from public.applications a join public.jobs j on j.id = a.job_id join public.profiles p on p.id = a.candidate_id
  where a.id = p_application and ((a.candidate_id = auth.uid() and p.suspended_at is null)
    or (private.is_member(j.establishment_id) and not private.is_blocked(a.candidate_id, j.establishment_id)));
  select * into m from public.missions where application_id = p_application for update;
  if who is null or m.application_id is null or not (case p_kind
      when 'absence' then who = 'candidat' and m.absent_day is not null
      when 'annulation' then m.cancelled_by is not null and m.cancelled_by <> who
      else false end) then
    raise exception 'INTERDIT';
  end if;
  -- Une seule fois, même après relecture.
  if exists (select 1 from public.disputes d where d.application_id = p_application and d.kind = p_kind
             and (d.closed_at is null or p_kind = 'annulation')) then
    raise exception 'DEJA_SIGNALE';
  end if;
  insert into public.disputes (application_id, kind, opened_by, note) values (p_application, p_kind, who, btrim(p_note));
end;
$$;

---------------------------------------------------------------- Admin : lire les désaccords ouverts

create function public.open_disputes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'by', d.opened_by, 'note', d.note,
    'openedAt', d.opened_at, 'firstName', p.first_name, 'establishment', e.name, 'skill', s.name,
    'startsOn', j.starts_on, 'endsOn', j.ends_on, 'contract', j.contract,
    'absentDay', m.absent_day, 'reason', m.cancel_reason,
    'clocking', (select jsonb_build_object('day', k.day, 'startedAt', k.started_at, 'endedAt', k.ended_at,
        'breakMinutes', k.break_minutes, 'manual', k.manual, 'proposal', jsonb_build_object('startedAt', k.proposed_start,
          'endedAt', k.proposed_end, 'breakMinutes', k.proposed_break, 'reason', k.proposed_reason))
      from public.clockings k where k.id = d.clocking_id)) order by d.opened_at), '[]')
  from public.disputes d join public.missions m on m.application_id = d.application_id
  join public.applications a on a.id = d.application_id join public.jobs j on j.id = a.job_id
  join public.skills s on s.id = j.skill_id join public.establishments e on e.id = j.establishment_id
  join public.profiles p on p.id = a.candidate_id
  where d.closed_at is null and private.is_admin();
$$;

---------------------------------------------------------------- Rappels et suppression de compte

-- Chaque rappel part une fois : la veille d'une mission, et après 2 jours sans réponse sur des heures.
create function public.take_reminders(p_limit integer default 200) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare found_list jsonb;
begin
  with eve as (
    update public.missions set reminded_at = now() where application_id in (
      select m.application_id from public.missions m join public.applications a on a.id = m.application_id
        join public.jobs j on j.id = a.job_id
      where m.cancelled_at is null and m.reminded_at is null and j.starts_on = private.paris_today() + 1
      limit p_limit for update of m skip locked)
    returning application_id),
  late as (
    update public.clockings set reminded_at = now() where id in (
      select k.id from public.clockings k join public.applications a on a.id = k.application_id
        join public.jobs j on j.id = a.job_id
      where k.validated_at is null and k.reminded_at is null and not private.is_blocked(a.candidate_id, j.establishment_id)
        and coalesce(k.proposed_at, k.ended_at) < now() - interval '2 days'
        and not exists (select 1 from public.disputes d where d.clocking_id = k.id and d.closed_at is null)
      limit p_limit for update of k skip locked)
    returning application_id, proposed_at is not null as corrected)
  select coalesce(jsonb_agg(jsonb_build_object('application', t.application_id, 'kind', t.kind)), '[]') into found_list
  from (select application_id, 'veille' as kind from eve
        union select application_id, case when corrected then 'correction' else 'heures' end from late) t;
  return found_list;
end;
$$;

-- Un départ oublié n'empêche plus d'annuler les jours suivants.
create or replace function public.cancel_mission(p_application uuid, p_reason text) returns void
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
      and ((k.ended_at is null and k.started_at > now() - interval '16 hours') or (k.day = today and private.last_day(j) = today))) then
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

-- Missions qui disparaissent avec mon compte, pour prévenir l'autre.
create function public.my_upcoming_missions() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(a.id), '[]')
  from public.missions m join public.applications a on a.id = m.application_id join public.jobs j on j.id = a.job_id
  where m.cancelled_at is null and private.last_day(j) >= private.paris_today()
    and not exists (select 1 from public.clockings k where k.application_id = a.id
      and ((k.ended_at is null and k.started_at > now() - interval '16 hours') or k.day = private.last_day(j)))
    and (a.candidate_id = auth.uid() or (private.is_member(j.establishment_id) and not exists (
      select 1 from public.members o where o.establishment_id = j.establishment_id and o.profile_id <> auth.uid())));
$$;

create or replace function public.undo_clocking(p_application uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.my_mission_job(p_application);
  delete from public.clockings where id = (
    select k.id from public.clockings k where k.application_id = p_application order by k.started_at desc limit 1)
    and not manual and validated_at is null and proposed_at is null and started_at > now() - interval '11 minutes';
  if not found then raise exception 'TROP_TARD'; end if;
end;
$$;

create or replace function public.write_hours(p_application uuid, p_day date, p_start time, p_end time, p_break integer) returns void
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
  if target.proposed_at is not null then raise exception 'DEJA_CORRIGE'; end if;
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
    'desaccords', (select jsonb_agg(to_jsonb(d)) from public.disputes d
      join public.applications a on a.id = d.application_id join public.jobs j on j.id = a.job_id
      where a.candidate_id = auth.uid() or (d.opened_by = 'etablissement' and private.is_member(j.establishment_id))),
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
  for f in select p.oid::regprocedure from pg_proc p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.proname = any (array[
      'their_clocking', 'close_disputes', 'clear_absence', 'validate_hours', 'correct_hours', 'answer_correction',
      'report_absence', 'contest', 'open_disputes', 'take_reminders', 'my_upcoming_missions']) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant execute on function public.validate_hours(uuid), public.correct_hours(uuid, time, time, integer, text),
  public.answer_correction(uuid, boolean, text), public.report_absence(uuid, date), public.contest(uuid, text, text),
  public.open_disputes(), public.my_upcoming_missions() to authenticated;
