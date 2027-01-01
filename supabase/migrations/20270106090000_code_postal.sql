-- Code postal : « Saint-Denis » existe près de Paris et à La Réunion. Rangé avec les données
-- privées, car il peut être plus précis que la ville. Vide pour les comptes déjà créés.

alter table public.candidate_private add column postcode text check (postcode ~ '^[0-9]{5}$');
alter table public.site_private add column postcode text check (postcode ~ '^[0-9]{5}$');

-- « 1 rue du Marché, 69001 Lyon ». Null si la personne n'a pas le droit de lire l'adresse.
create function private.full_address(p_address text, p_postcode text, p_city text) returns text
language sql immutable set search_path = '' as $$
  select p_address || coalesce(', ' || nullif(concat_ws(' ', p_postcode, p_city), ''), '');
$$;

-- Un argument de plus : on remplace la fonction, sinon les deux versions coexistent.
drop function public.save_candidate(text, text, text, text[], boolean, text, text);
create function public.save_candidate(
  p_first_name text, p_city text, p_experience text, p_skills text[], p_adult boolean,
  p_phone text default null, p_about text default null, p_postcode text default null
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
  insert into public.candidate_private (profile_id, email, phone, postcode)
  select me, u.email, nullif(p_phone, ''), p_postcode from auth.users u where u.id = me
  on conflict (profile_id) do update set email = excluded.email, phone = excluded.phone,
    postcode = excluded.postcode;
  delete from public.candidate_skills where profile_id = me;
  insert into public.candidate_skills select distinct me, s from unnest(p_skills) s;
end;
$$;

drop function public.create_establishment(text, text, text, text, text, text, text, text);
create function public.create_establishment(
  p_first_name text, p_name text, p_siret text, p_city text, p_address text, p_phone text,
  p_cuisine text default null, p_district text default null, p_postcode text default null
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
  insert into public.site_private (site_id, address, phone, postcode)
  values (new_site, btrim(p_address), p_phone, p_postcode);
  return new_id;
end;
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
        'phone', cp.phone, 'postcode', cp.postcode,
        'skills', (select coalesce(jsonb_agg(cs.skill_id), '[]') from public.candidate_skills cs
                   where cs.profile_id = c.profile_id))
      from public.candidates c join public.candidate_private cp using (profile_id)
      where c.profile_id = p.id))
  from public.profiles p where p.id = auth.uid();
$$;

create or replace function public.my_applications() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'status', a.status, 'sentAt', a.sent_at, 'job', private.job_json(j),
    'confirmedAt', a.confirmed_at,
    'toConfirm', a.status = 'retenue' and a.confirmed_at is null and j.urgent
      and j.status in ('publiee', 'pourvue') and coalesce(j.ends_on, j.starts_on) >= private.paris_today(),
    'address', private.full_address(sp.address, sp.postcode, si.city), 'phone', sp.phone) order by a.sent_at desc), '[]')
  from public.applications a join public.jobs j on j.id = a.job_id
  left join public.sites si on si.id = j.site_id
  left join public.site_private sp on sp.site_id = j.site_id
  where a.candidate_id = auth.uid();
$$;

create or replace function public.establishments_to_review() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'name', e.name, 'siret', e.siret, 'createdAt', e.created_at, 'city', si.city,
    'address', private.full_address(sp.address, sp.postcode, si.city), 'phone', sp.phone, 'result', k.result, 'officialName', k.official_name,
    'officialCity', k.official_city, 'activityCode', k.activity_code) order by e.created_at), '[]')
  from public.establishments e
  join public.sites si on si.establishment_id = e.id
  left join public.site_private sp on sp.site_id = si.id
  left join public.establishment_checks k on k.establishment_id = e.id
  where e.status = 'en_attente' and private.is_admin();
$$;

revoke execute on function private.full_address(text, text, text),
  public.save_candidate(text, text, text, text[], boolean, text, text, text),
  public.create_establishment(text, text, text, text, text, text, text, text, text)
from public, anon, authenticated;
grant execute on function private.full_address(text, text, text),
  public.save_candidate(text, text, text, text[], boolean, text, text, text),
  public.create_establishment(text, text, text, text, text, text, text, text, text)
to authenticated, service_role;
