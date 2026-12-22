-- 3.14: موقع البصمة (المنطقة/الجهاز + إحداثيات تطبيق BioTime إن وُجدت) ومتابعة قائد الفريق لفريقه.
-- لم يُطبَّق بعد: ينتظر موافقة علي.
alter table public.hr_punches add column if not exists lat double precision;
alter table public.hr_punches add column if not exists lng double precision;

create or replace function public.hr_bio_push(p_key text, p_emps jsonb DEFAULT '[]'::jsonb, p_punches jsonb DEFAULT '[]'::jsonb, p_info jsonb DEFAULT '{}'::jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare c jsonb := hr_private.bio_cfg(); n int := 0; e jsonb; old jsonb;
begin
  if coalesce(c->>'key_hash','') = '' or encode(sha256(convert_to(coalesce(p_key,''), 'UTF8')), 'hex') <> c->>'key_hash' then
    raise exception 'BIO_KEY: مفتاح الربط غير صحيح. أنشئ مفتاحاً جديداً من صفحة الحضور بالبصمة.';
  end if;
  if jsonb_typeof(p_punches) <> 'array' or jsonb_array_length(p_punches) > 5000 then raise exception 'BIO_SIZE'; end if;
  if jsonb_typeof(p_emps) = 'array' then
    for e in select * from jsonb_array_elements(p_emps) loop
      continue when coalesce(e->>'code','') = '';
      old := (select data from hr_rows where tbl='bio' and id='emp:' || (e->>'code'));
      insert into hr_rows(tbl, id, data, updated_at)
      values ('bio', 'emp:' || (e->>'code'), coalesce(old, '{}'::jsonb) || jsonb_build_object(
          'code', e->>'code', 'name', left(coalesce(e->>'name',''), 120), 'dept', left(coalesce(e->>'dept',''), 80)), now())
      on conflict (tbl, id) do update set data = excluded.data, updated_at = now()
      where hr_rows.data is distinct from excluded.data;
    end loop;
  end if;
  with ins as (
    insert into hr_punches(code, t, state, sn, area, lat, lng)
    select x->>'code', (x->>'t')::timestamptz, left(x->>'state', 30), left(x->>'sn', 60), left(x->>'area', 60),
      case when coalesce(x->>'lat','') ~ '^-?\d{1,2}(\.\d+)?$' and abs((x->>'lat')::double precision) between 0.0001 and 90 then (x->>'lat')::double precision end,
      case when coalesce(x->>'lng','') ~ '^-?\d{1,3}(\.\d+)?$' and abs((x->>'lng')::double precision) between 0.0001 and 180 then (x->>'lng')::double precision end
    from jsonb_array_elements(p_punches) x
    where coalesce(x->>'code','') <> '' and coalesce(x->>'t','') <> ''
    on conflict do nothing returning 1)
  select count(*) into n from ins;
  update hr_rows set data = data || jsonb_build_object('last_sync', now(), 'last_new', n,
      'agent', left(coalesce(p_info->>'agent',''), 60), 'host', left(coalesce(p_info->>'host',''), 60),
      'err', left(coalesce(p_info->>'err',''), 300)), updated_at = now()
  where tbl='bio' and id='cfg';
  if n > 0 then perform hr_private.notify('bio'); end if;
  return jsonb_build_object('ok', true, 'new', n, 'last', (select max(t) from hr_punches));
end $function$;

-- hr_bio_get: الموارد البشرية والمدير يرون الكل، قائد الفريق يرى فريقه فقط ولليوم الحالي والشهر الحالي، الموظف يرى نفسه.
-- يضيف مكان البصمة (a) والإحداثيات (la, lo).
create or replace function public.hr_bio_get(p_token text, p_from date, p_to date)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare p jsonb := hr_private.need(p_token); r text := p->>'role';
  staff boolean := r in ('admin','hr','hrmanager');
  wide boolean := r in ('admin','hr','hrmanager','manager');
  d1 date := p_from; d2 date := p_to; c jsonb := hr_private.bio_cfg(); ids text[];
begin
  if r = 'kiosk' or r = 'management' then raise exception 'HR_ONLY: غير متاح لهذا الحساب.'; end if;
  if d1 is null or d2 is null or d2 < d1 then raise exception 'حدد الفترة.'; end if;
  if not staff and d1 < date_trunc('month', now() at time zone 'Asia/Baghdad')::date then
    d1 := date_trunc('month', now() at time zone 'Asia/Baghdad')::date;
  end if;
  if d2 - d1 > 62 then d2 := d1 + 62; end if;
  if r = 'manager' then ids := hr_private.scope_ids(p); wide := ids is null; end if;
  if ids is null then
    select array_agg(e.id) into ids from hr_rows e
    where e.tbl='employees' and coalesce(e.data->>'status','مستمر')='مستمر'
      and (wide or e.id = p->>'employee_id'
           or (r='leader' and e.data->>'team_leader_id' = p->>'employee_id'));
  end if;
  return jsonb_build_object(
    'me', jsonb_build_object('role', r, 'staff', staff, 'wide', wide, 'id', p->>'employee_id', 'from', d1, 'to', d2),
    'cfg', jsonb_build_object('morning', c->>'morning', 'evening', c->>'evening', 'grace', (c->>'grace')::int,
        'last_sync', c->'last_sync', 'has_key', coalesce(c->>'key_hash','') <> '',
        'host', case when staff then c->>'host' end, 'err', case when staff then c->>'err' end),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', e.id,
        'name', hr_private.unseal('employees', e.data)->>'full_name',
        'wh', hr_private.unseal('employees', e.data)->>'working_hours',
        'loc', hr_private.unseal('employees', e.data)->>'work_location',
        'leader', e.data->>'team_leader_id',
        'code', (select b.data->>'code' from hr_rows b where b.tbl='bio' and b.id like 'emp:%' and b.data->>'emp_id' = e.id limit 1))
        order by hr_private.unseal('employees', e.data)->>'full_name')
      from hr_rows e where e.tbl='employees' and e.id = any(ids)), '[]'::jsonb),
    'punches', coalesce((select jsonb_agg(jsonb_build_object('c', h.code, 't', h.t, 's', h.state, 'a', h.area, 'la', h.lat, 'lo', h.lng) order by h.t)
      from hr_punches h
      where h.t >= (d1::timestamp at time zone 'Asia/Baghdad') and h.t < ((d2 + 1)::timestamp at time zone 'Asia/Baghdad')
        and h.code in (select b.data->>'code' from hr_rows b where b.tbl='bio' and b.id like 'emp:%' and b.data->>'emp_id' = any(ids))), '[]'::jsonb),
    'leaves', coalesce((select jsonb_agg(jsonb_build_object('e', l.data->>'employee_id', 'type', l.data->>'type',
        's', l.data->>'start_date', 'en', l.data->>'end_date', 'h', l.data->>'hours'))
      from hr_rows l where l.tbl='leaves' and l.data->>'status' = 'موافق عليها'
        and l.data->>'employee_id' = any(ids)
        and l.data->>'start_date' <= d2::text and coalesce(l.data->>'end_date', l.data->>'start_date') >= d1::text), '[]'::jsonb),
    'bio', case when staff then coalesce((select jsonb_agg(jsonb_build_object('code', b.data->>'code', 'name', b.data->>'name',
        'dept', b.data->>'dept', 'emp_id', b.data->>'emp_id',
        'n', (select count(*) from hr_punches h where h.code = b.data->>'code' and h.t > now() - interval '30 days'))
        order by b.data->>'name') from hr_rows b where b.tbl='bio' and b.id like 'emp:%'), '[]'::jsonb) end,
    'stamp', (select max(updated_at) from hr_rows where tbl='bio'));
end $function$;
