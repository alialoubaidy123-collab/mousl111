-- 3.21b: حماية نبضات الموقع من المواقع الوهمية (طُبّق على «اوفق على كلشي» من علي 2026-12-22)
-- تسجيل الحضور (att_check) كان محمياً أصلاً: برنامج موقع مزيف، دقة ضعيفة، خارج الموقع، قفزة مستحيلة، الوجه.
-- هنا: نبضات المتابعة ترفض الموقع المزيف والدقة الصفرية والقفزة المستحيلة، وتسجّل المرفوض في سجل العمليات،
-- والموارد البشرية تقرأ المرفوض (حضور ونبضات) من 'flags'. الإشارة الضعيفة جداً تُتجاهل بصمت ولا تُعدّ غشاً.
create or replace function public.hr_trk(p_token text, p_name text, p_args jsonb default '{}'::jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  p jsonb := hr_private.need(p_token);
  r text := p->>'role';
  me text := p->>'employee_id';
  staff boolean := r in ('admin', 'hr', 'hrmanager');
  a jsonb := coalesce(p_args, '{}'::jsonb);
  w jsonb; la numeric; lo numeric; ac numeric; last timestamptz; emp text; d text; prev jsonb; dist float8; spd float8; why text;
begin
  if r = 'kiosk' then raise exception 'غير متاح لهذا الحساب.'; end if;

  if p_name = 'window' then
    return coalesce(hr_private.track_window(me), 'null'::jsonb);

  elsif p_name = 'ping' then
    w := hr_private.track_window(me);
    if w is null then return jsonb_build_object('ok', false, 'stop', true); end if;
    la := (a->>'p_lat')::numeric; lo := (a->>'p_lng')::numeric; ac := (a->>'p_acc')::numeric;
    if la is null or lo is null or la < 28 or la > 38.5 or lo < 38 or lo > 49 then raise exception 'إحداثيات غير صحيحة.'; end if;
    -- إشارة ضعيفة جداً: لا تُحفظ ولا تُعدّ غشاً
    if ac is not null and ac > 1000 then return jsonb_build_object('ok', true, 'skipped', true, 'weak', true); end if;
    select max(updated_at) into last from hr_rows where tbl = 'track_pings' and data->>'employee_id' = me and data->>'day' = to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD');
    if last is not null and last > now() - interval '110 seconds' then return jsonb_build_object('ok', true, 'skipped', true); end if;
    -- كشف الموقع الوهمي
    if coalesce((a->>'p_mock')::boolean, false) then why := 'mock';
    elsif ac is not null and ac <= 0 then why := 'acc0';
    else
      select data into prev from hr_rows where tbl = 'track_pings' and data->>'employee_id' = me and updated_at > now() - interval '3 hours' order by updated_at desc limit 1;
      if prev is not null then
        dist := hr_private.dist_m(la::float8, lo::float8, (prev->>'lat')::float8, (prev->>'lng')::float8);
        spd := dist / greatest(60, extract(epoch from now() - (prev->>'at')::timestamptz)) * 3.6;
        if spd > 150 and dist > 5000 then why := 'jump'; end if;
      end if;
    end if;
    if why is not null then
      perform hr_private.audit(p, 'track_pings', 'TRK_FAIL', null, jsonb_build_object('employee_id', me, 'reason', why, 'lat', round(la, 6), 'lng', round(lo, 6), 'acc', ac, 'kmh', round(coalesce(spd, 0)::numeric), 'at', now()));
      return jsonb_build_object('ok', false, 'reason', why, 'error', case why when 'mock' then 'تم كشف برنامج موقع مزيف. أوقفه ثم أعد فتح النظام. أُبلغت الموارد البشرية.'
        when 'jump' then 'تغيّر موقعك بشكل غير طبيعي. أُبلغت الموارد البشرية.' else 'الموقع غير طبيعي. أُبلغت الموارد البشرية.' end);
    end if;
    insert into hr_rows (tbl, id, data) values ('track_pings', me || ':' || extract(epoch from now())::bigint,
      jsonb_build_object('employee_id', me, 'day', to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD'), 'lat', round(la, 6), 'lng', round(lo, 6),
        'acc', round(least(coalesce(ac, 0), 99999)), 'at', now(), 'reason', w->>'reason', 'trip_id', w->>'trip_id'));
    delete from hr_rows where tbl = 'track_pings' and updated_at < now() - interval '30 days';
    perform hr_private.notify('track_pings');
    return jsonb_build_object('ok', true, 'until', w->>'until');

  elsif p_name = 'now' then
    if not staff and r <> 'leader' then raise exception 'لقائد الفريق والموارد البشرية.'; end if;
    return coalesce((select jsonb_agg(x.data) from (
      select distinct on (t.data->>'employee_id') t.data from hr_rows t
      where t.tbl = 'track_pings' and t.data->>'day' = to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD')
        and (staff or exists (select 1 from hr_rows e where e.tbl = 'employees' and e.id = t.data->>'employee_id' and e.data->>'team_leader_id' = me))
      order by t.data->>'employee_id', t.updated_at desc) x), '[]'::jsonb);

  elsif p_name = 'path' then
    emp := a->>'p_emp'; d := coalesce(nullif(a->>'p_day', ''), to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD'));
    if not (staff or (r = 'leader' and exists (select 1 from hr_rows e where e.tbl = 'employees' and e.id = emp and e.data->>'team_leader_id' = me))) then
      raise exception 'يرى المسار قائد الفريق لفريقه والموارد البشرية فقط.'; end if;
    return coalesce((select jsonb_agg(data order by updated_at) from hr_rows where tbl = 'track_pings' and data->>'employee_id' = emp and data->>'day' = d), '[]'::jsonb);

  elsif p_name = 'flags' then
    -- المرفوض خلال آخر 7 أيام: الحضور (ATT_FAIL) والنبضات (TRK_FAIL)، للموارد البشرية فقط
    if not staff then raise exception 'للموارد البشرية فقط.'; end if;
    return coalesce((select jsonb_agg(x order by x->>'at' desc) from (
      select hr_private.unaudit(data) x from hr_audit where data->>'action' in ('ATT_FAIL', 'TRK_FAIL') and (data->>'at')::timestamptz > now() - interval '7 days' order by id desc limit 300) q), '[]'::jsonb);

  else
    raise exception 'عملية غير معروفة.';
  end if;
end $function$;
