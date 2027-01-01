-- Offres urgentes, horaires en boutons, heures payées d'un extra, délai de réponse mesuré.

alter table public.jobs
  alter column schedule drop not null,
  add column shift text check (shift in ('midi', 'soir', 'journee', 'coupure', 'autre')),
  add column service_hours numeric(4, 2) check (service_hours between 0.5 and 12),
  add column urgent boolean not null default false,
  add constraint horaires_connus check (schedule is not null or shift <> 'autre' and shift is not null);

create function private.paris_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Paris')::date $$;

/* Délai médian de réponse, en heures. Null tant qu'il n'y a pas assez de vraies candidatures.
   Une candidature laissée sans réponse plus de 7 jours compte comme « jamais » : ignorer les gens
   ne doit pas donner un bon délai. Les plus récentes, encore en attente, ne comptent pas. */
create function private.reply_hours(p_establishment uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select case when m.total >= 5 and m.median < 'infinity' then round(m.median::numeric, 1) end
  from (
    select count(*) as total, percentile_disc(0.5) within group (order by
      case when a.answered_at is null then 'infinity'::float8
        else extract(epoch from a.answered_at - a.sent_at)::float8 / 3600 end) as median
    from public.applications a join public.jobs j on j.id = a.job_id
    where j.establishment_id = p_establishment
      and a.sent_at > now() - interval '6 months'
      and (a.answered_at is not null
        or (a.status <> 'retiree' and a.sent_at < now() - interval '7 days'))
  ) m;
$$;

-- Urgente : demandée par l'établissement, et début aujourd'hui, demain ou après-demain.
create function private.is_urgent(j public.jobs) returns boolean
language sql stable set search_path = '' as $$
  select j.urgent and j.starts_on between private.paris_today() and private.paris_today() + 2
$$;

create or replace function private.job_json(j public.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', j.id, 'skill', s.name, 'skillId', j.skill_id, 'contract', j.contract,
    'startsOn', j.starts_on, 'endsOn', j.ends_on, 'shift', j.shift, 'schedule', j.schedule,
    'serviceHours', j.service_hours, 'weeklyHours', j.weekly_hours,
    'payAmount', j.pay_amount, 'payUnit', j.pay_unit,
    'meal', j.meal, 'tips', j.tips, 'housing', j.housing, 'dress', j.dress,
    'contactName', j.contact_name, 'description', j.description, 'status',
    case when j.status = 'publiee' and j.expires_at <= now() then 'expiree' else j.status end,
    'publishedAt', j.published_at, 'expiresAt', j.expires_at, 'urgent', private.is_urgent(j),
    'establishment', e.name, 'cuisine', e.cuisine, 'photo', e.photo,
    'city', si.city, 'district', si.district, 'lat', si.lat, 'lng', si.lng,
    'favorite', private.is_favorite(j.id))
  from public.skills s, public.establishments e, public.sites si
  where s.id = j.skill_id and e.id = j.establishment_id and si.id = j.site_id;
$$;

drop function public.save_job(text, text, date, text, numeric, text, text, boolean, uuid, date, numeric, boolean, boolean, boolean, text, text, text[]);
create function public.save_job(
  p_skill text, p_contract text, p_starts_on date, p_schedule text, p_pay_amount numeric,
  p_pay_unit text, p_contact_name text, p_publish boolean,
  p_id uuid default null, p_ends_on date default null, p_weekly_hours numeric default null,
  p_meal boolean default false, p_tips boolean default false, p_housing boolean default false,
  p_dress text default null, p_description text default null, p_flagged_terms text[] default '{}',
  p_shift text default null, p_service_hours numeric default null, p_urgent boolean default false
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
    description, flagged_terms, shift, service_hours, urgent, status, published_at, expires_at)
  values (coalesce(p_id, gen_random_uuid()), my_site.establishment_id, my_site.id, p_skill,
    p_contract, p_starts_on, p_ends_on, nullif(btrim(p_schedule), ''), p_weekly_hours, p_pay_amount, p_pay_unit,
    p_meal, p_tips, p_housing, nullif(btrim(p_dress), ''), btrim(p_contact_name),
    nullif(btrim(p_description), ''), coalesce(p_flagged_terms, '{}'),
    p_shift, case when p_contract = 'extra' then p_service_hours end,
    p_urgent and p_starts_on <= private.paris_today() + 2,
    case when p_publish then 'publiee' else 'brouillon' end,
    case when p_publish then now() end, case when p_publish then expiry end)
  on conflict (id) do update set
    skill_id = excluded.skill_id, contract = excluded.contract, starts_on = excluded.starts_on,
    ends_on = excluded.ends_on, schedule = excluded.schedule, weekly_hours = excluded.weekly_hours,
    pay_amount = excluded.pay_amount, pay_unit = excluded.pay_unit, meal = excluded.meal,
    tips = excluded.tips, housing = excluded.housing, dress = excluded.dress,
    contact_name = excluded.contact_name, description = excluded.description,
    flagged_terms = excluded.flagged_terms, shift = excluded.shift,
    service_hours = excluded.service_hours, urgent = excluded.urgent, status = excluded.status,
    published_at = excluded.published_at, expires_at = excluded.expires_at
  returning j.id into saved;
  if p_publish then perform private.log('offre_publiee', saved); end if;
  return saved;
end;
$$;

-- Les urgentes en premier.
create or replace function public.search_jobs(
  p_city text default null, p_lat numeric default null, p_lng numeric default null,
  p_radius_km numeric default 30, p_skills text[] default null, p_family text default null,
  p_contract text default null, p_before date default null, p_meal boolean default false,
  p_housing boolean default false
) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.job_json(f.j) || jsonb_build_object('distance', f.distance)
    order by private.is_urgent(f.j) desc, (f.j).starts_on, f.distance nulls last, (f.j).published_at desc), '[]')
  from (
    select j, private.distance_km(p_lat, p_lng, si.lat, si.lng) as distance
    from public.jobs j
    join public.sites si on si.id = j.site_id
    join public.skills s on s.id = j.skill_id
    where private.is_public_job(j.id)
      and (case when p_lat is null then p_city is null or lower(si.city) = lower(btrim(p_city))
        else coalesce(private.distance_km(p_lat, p_lng, si.lat, si.lng) <= p_radius_km,
          lower(si.city) = lower(btrim(p_city))) end)
      and (p_skills is null or j.skill_id = any (p_skills))
      and (p_family is null or s.family = p_family)
      and (p_contract is null or j.contract = p_contract)
      and (p_before is null or j.starts_on <= p_before)
      and (not p_meal or j.meal) and (not p_housing or j.housing)
    order by private.is_urgent(j) desc, j.starts_on, j.published_at desc limit 100
  ) f;
$$;

create or replace function public.get_job(p_job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select private.job_json(j) || jsonb_build_object(
    'replyHours', private.reply_hours(j.establishment_id),
    'open', private.is_public_job(j.id),
    'mine', private.is_member(j.establishment_id),
    'application', (select a.status from public.applications a
                    where a.job_id = j.id and a.candidate_id = auth.uid()))
  from public.jobs j where j.id = p_job;
$$;

create or replace function public.get_public_job(p_job uuid) returns jsonb
language sql stable set search_path = '' as $$
  select private.job_json(j) || '{"open": true, "mine": false, "application": null}'::jsonb
    || jsonb_build_object('replyHours', private.reply_hours(j.establishment_id))
  from public.jobs j where j.id = p_job and private.is_public_job(j.id);
$$;

revoke execute on function private.paris_today(), private.is_urgent(public.jobs), private.reply_hours(uuid),
  public.save_job(text, text, date, text, numeric, text, text, boolean, uuid, date, numeric, boolean, boolean, boolean, text, text, text[], text, numeric, boolean) from public, anon;
grant execute on function private.paris_today(), private.is_urgent(public.jobs), private.reply_hours(uuid)
  to anon, authenticated, service_role;
grant execute on function public.save_job(text, text, date, text, numeric, text, text, boolean, uuid, date, numeric, boolean, boolean, boolean, text, text, text[], text, numeric, boolean)
  to authenticated;
