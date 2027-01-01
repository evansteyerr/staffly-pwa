-- Recherche par distance, photos, favoris et messages.

---------------------------------------------------------------- Lieu et photo

-- Position arrondie à environ 500 m : elle est publique, l'adresse exacte ne l'est pas.
alter table public.sites
  add column lat numeric(6, 3) check (lat between -90 and 90),
  add column lng numeric(6, 3) check (lng between -180 and 180);
-- Chemin du fichier dans le stockage, toujours dans le dossier de l'établissement.
alter table public.establishments add column photo text;
alter table public.establishments add check (photo ~ ('^' || id::text || '/[0-9a-f-]{36}\.jpg$'));

-- Espace de stockage public en lecture, sans droit d'écriture : seul le serveur y dépose.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2000000, array['image/jpeg']);

create function public.set_site_position(p_establishment uuid, p_lat numeric, p_lng numeric) returns void
language sql set search_path = '' as $$
  update public.sites set lat = round(p_lat / 0.005) * 0.005, lng = round(p_lng / 0.005) * 0.005
  where establishment_id = p_establishment;
$$;

-- Renvoie l'ancienne photo, pour que le serveur efface le fichier.
create function public.set_photo(p_photo text) returns text
language plpgsql security definer set search_path = '' as $$
declare mine public.establishments;
begin
  select e.* into mine from public.establishments e where private.is_member(e.id) limit 1 for update;
  if mine.id is null then raise exception 'INTERDIT'; end if;
  update public.establishments set photo = p_photo where id = mine.id;
  return mine.photo;
end;
$$;

-- Distance en km entre deux points (formule de haversine).
create function private.distance_km(lat1 numeric, lng1 numeric, lat2 numeric, lng2 numeric)
returns numeric language sql immutable set search_path = '' as $$
  select round((6371 * 2 * asin(sqrt(
    sin(radians(lat2 - lat1) / 2) ^ 2
    + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2)))::numeric, 1);
$$;

---------------------------------------------------------------- Favoris et messages

create table public.favorites (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, job_id)
);

-- Une conversation par candidature. L'établissement l'ouvre en prenant contact.
create table public.messages (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.applications (id) on delete cascade,
  from_candidate boolean not null,
  body text not null check (char_length(body) between 1 and 2000),
  sent_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.messages (application_id, id);

do $$
declare t text;
begin
  foreach t in array array['favorites', 'messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

create policy lecture on public.favorites for select to authenticated using (profile_id = auth.uid());
-- La règle de applications décide déjà qui voit la candidature.
create policy lecture on public.messages for select to authenticated using (
  exists (select 1 from public.applications a where a.id = application_id)
);

create function private.is_favorite(p_job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.favorites where job_id = p_job and profile_id = auth.uid());
$$;

create function public.set_favorite(p_job uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.candidates where profile_id = auth.uid()) then
    raise exception 'PROFIL_REQUIS';
  end if;
  if not p_on then
    delete from public.favorites where job_id = p_job and profile_id = auth.uid();
  elsif private.is_public_job(p_job) then
    insert into public.favorites (profile_id, job_id) values (auth.uid(), p_job) on conflict do nothing;
  else
    raise exception 'OFFRE_FERMEE';
  end if;
end;
$$;

-- Renvoie true s'il faut prévenir par e-mail : un seul e-mail tant que rien n'est lu.
create function public.send_message(p_application uuid, p_body text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare application public.applications; candidate boolean; waiting boolean;
begin
  select a.* into application from public.applications a join public.jobs j on j.id = a.job_id
  where a.id = p_application and (a.candidate_id = auth.uid() or private.is_member(j.establishment_id))
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.suspended_at is null);
  if application.id is null then raise exception 'INTERDIT'; end if;
  if application.status not in ('contactee', 'entretien', 'retenue') then
    raise exception 'CONVERSATION_FERMEE';
  end if;
  candidate := application.candidate_id = auth.uid();
  select exists (select 1 from public.messages m
    where m.application_id = p_application and m.from_candidate = candidate and m.read_at is null) into waiting;
  insert into public.messages (application_id, from_candidate, body)
  values (p_application, candidate, btrim(p_body));
  return not waiting;
end;
$$;

create function public.read_messages(p_application uuid) returns void
language sql security definer set search_path = '' as $$
  update public.messages m set read_at = now()
  from public.applications a join public.jobs j on j.id = a.job_id
  where m.application_id = p_application and a.id = p_application and m.read_at is null
    and ((a.candidate_id = auth.uid() and not m.from_candidate)
      or (private.is_member(j.establishment_id) and m.from_candidate));
$$;

---------------------------------------------------------------- Lectures pour les écrans

create or replace function private.job_json(j public.jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', j.id, 'skill', s.name, 'skillId', j.skill_id, 'contract', j.contract,
    'startsOn', j.starts_on, 'endsOn', j.ends_on, 'schedule', j.schedule,
    'weeklyHours', j.weekly_hours, 'payAmount', j.pay_amount, 'payUnit', j.pay_unit,
    'meal', j.meal, 'tips', j.tips, 'housing', j.housing, 'dress', j.dress,
    'contactName', j.contact_name, 'description', j.description, 'status',
    case when j.status = 'publiee' and j.expires_at <= now() then 'expiree' else j.status end,
    'publishedAt', j.published_at, 'expiresAt', j.expires_at,
    'establishment', e.name, 'cuisine', e.cuisine, 'photo', e.photo,
    'city', si.city, 'district', si.district, 'lat', si.lat, 'lng', si.lng,
    'favorite', private.is_favorite(j.id))
  from public.skills s, public.establishments e, public.sites si
  where s.id = j.skill_id and e.id = j.establishment_id and si.id = j.site_id;
$$;

-- p_lat et p_lng : centre de la recherche. Une offre sans position reste trouvable par sa ville.
drop function public.search_jobs(text, text, text);
create function public.search_jobs(
  p_city text default null, p_lat numeric default null, p_lng numeric default null,
  p_radius_km numeric default 30, p_skills text[] default null, p_family text default null,
  p_contract text default null, p_before date default null, p_meal boolean default false,
  p_housing boolean default false
) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.job_json(f.j) || jsonb_build_object('distance', f.distance)
    order by (f.j).starts_on, f.distance nulls last, (f.j).published_at desc), '[]')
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
    order by j.starts_on, j.published_at desc limit 100
  ) f;
$$;

create function public.my_favorites() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.job_json(j) order by f.created_at desc), '[]')
  from public.favorites f join public.jobs j on j.id = f.job_id
  where private.is_public_job(j.id);
$$;

create function public.my_conversations() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'status', a.status, 'job', private.job_json(j), 'firstName', p.first_name,
    'lastBody', l.body, 'lastAt', coalesce(l.sent_at, a.answered_at),
    'unread', (select count(*) from public.messages m where m.application_id = a.id
      and m.read_at is null and m.from_candidate <> (a.candidate_id = auth.uid())))
    order by coalesce(l.sent_at, a.answered_at) desc), '[]')
  from public.applications a join public.jobs j on j.id = a.job_id
  left join public.profiles p on p.id = a.candidate_id
  left join lateral (select m.body, m.sent_at from public.messages m
    where m.application_id = a.id order by m.id desc limit 1) l on true
  where a.status in ('contactee', 'entretien', 'retenue') or l.body is not null;
$$;

create function public.get_conversation(p_application uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'status', a.status, 'job', private.job_json(j), 'firstName', p.first_name,
    'isCandidate', a.candidate_id = auth.uid(),
    'phone', case when a.candidate_id = auth.uid() then sp.phone else cp.phone end,
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'body', m.body,
      'sentAt', m.sent_at, 'mine', m.from_candidate = (a.candidate_id = auth.uid())) order by m.id), '[]')
      from public.messages m where m.application_id = a.id))
  from public.applications a join public.jobs j on j.id = a.job_id
  left join public.profiles p on p.id = a.candidate_id
  left join public.candidate_private cp on cp.profile_id = a.candidate_id
  left join public.site_private sp on sp.site_id = j.site_id
  where a.id = p_application
    and (a.status in ('contactee', 'entretien', 'retenue')
      or exists (select 1 from public.messages m where m.application_id = a.id));
$$;

create or replace function public.my_context() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'role', p.role, 'firstName', p.first_name, 'suspended', p.suspended_at is not null,
    'admin', exists (select 1 from public.admins a where a.profile_id = p.id),
    'unread', (select count(*) from public.messages m join public.applications a on a.id = m.application_id
      where m.read_at is null and m.from_candidate <> (a.candidate_id = p.id)),
    'establishment', (
      select jsonb_build_object('id', e.id, 'name', e.name, 'status', e.status, 'photo', e.photo)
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

create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'compte', (select jsonb_build_object('email', u.email, 'cree_le', u.created_at)
               from auth.users u where u.id = auth.uid()),
    'profil', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'candidat', (select to_jsonb(c) from public.candidates c where c.profile_id = auth.uid()),
    'coordonnees', (select to_jsonb(c) from public.candidate_private c where c.profile_id = auth.uid()),
    'metiers', (select jsonb_agg(s.skill_id) from public.candidate_skills s where s.profile_id = auth.uid()),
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

revoke execute on function private.distance_km(numeric, numeric, numeric, numeric), private.is_favorite(uuid),
  public.set_site_position(uuid, numeric, numeric), public.set_photo(text), public.set_favorite(uuid, boolean),
  public.send_message(uuid, text), public.read_messages(uuid), public.my_favorites(),
  public.my_conversations(), public.get_conversation(uuid),
  public.search_jobs(text, numeric, numeric, numeric, text[], text, text, date, boolean, boolean)
from public, anon, authenticated;
grant execute on function private.distance_km(numeric, numeric, numeric, numeric), private.is_favorite(uuid),
  public.search_jobs(text, numeric, numeric, numeric, text[], text, text, date, boolean, boolean)
to anon, authenticated, service_role;
grant execute on function public.set_photo(text), public.set_favorite(uuid, boolean),
  public.send_message(uuid, text), public.read_messages(uuid), public.my_favorites(),
  public.my_conversations(), public.get_conversation(uuid) to authenticated;
grant execute on function public.set_site_position(uuid, numeric, numeric) to service_role;
