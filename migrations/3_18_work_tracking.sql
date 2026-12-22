-- مسودة 3.18 (لم تُطبَّق): متابعة الموظفين بنبضات موقع أثناء الدوام فقط، داخل الموصل وخارجها. تُطبَّق فقط بعد موافقة علي.
-- متى تعمل؟
--  * دوام: بعد تسجيل الحضور من التطبيق اليوم، وحتى نهاية دوامه (دوامه في سجله، أو تكليف اليوم، أو دوام الإعدادات) + نصف ساعة.
--  * طلعة: أثناء طلعة معتمدة هو مسؤولها أو مرافق فيها، من قبل وقت الخروج بنصف ساعة حتى 3 ساعات بعد وقت العودة.
--  * لا نبضات في العطل والإجازات وخارج هذه الأوقات: القاعدة ترفض أي نبضة خارجها.
-- من يرى؟ الموارد البشرية الكل، وقائد الفريق أعضاء فريقه فقط. الموظف يرى أن المتابعة شغّالة.
-- الحفظ: نبضة كل دقيقتين كحد أقصى، وتُحذف النبضات الأقدم من 30 يوماً تلقائياً.
-- لا تمس أي بيانات موجودة: سجلات جديدة في hr_rows (tbl = 'track_pings') ودالة جديدة hr_trk فقط.

create or replace function hr_private.track_window(p_emp text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  loc timestamp := now() at time zone 'Asia/Baghdad'; day text := to_char(loc, 'YYYY-MM-DD');
  s jsonb; e jsonb; att jsonb; duty jsonb; t jsonb; en text; until timestamp;
begin
  if p_emp is null then return null; end if;
  -- طلعة معتمدة جارية
  for t in select hr_private.unseal('trips', data) from hr_rows where tbl = 'trips' loop
    if coalesce(t->>'status', '') = 'موافق عليها' and (t->>'employee_id' = p_emp or coalesce(t->'companions', '[]'::jsonb) ? p_emp)
       and loc::date between (t->>'start_date')::date and coalesce(nullif(t->>'end_date', ''), t->>'start_date')::date
       and (loc::date > (t->>'start_date')::date or loc::time >= coalesce(nullif(t->>'start_time', ''), '00:00')::time - interval '30 minutes') then
      until := coalesce(nullif(t->>'end_date', ''), t->>'start_date')::date + least(time '23:59', coalesce(nullif(t->>'end_time', ''), '23:59')::time + interval '3 hours');
      if loc <= until then return jsonb_build_object('reason', 'trip', 'trip_id', t->>'id', 'district', t->>'district', 'until', to_char(until, 'YYYY-MM-DD HH24:MI')); end if;
    end if;
  end loop;
  -- دوام بعد تسجيل الحضور اليوم
  att := hr_private.unseal('attendance', (select data from hr_rows where tbl = 'attendance' and id = p_emp || '_' || day));
  if att is null or not (att ? 'check_in') then return null; end if;
  select data into s from hr_rows where tbl = 'settings' limit 1;
  e := hr_private.unseal('employees', (select data from hr_rows where tbl = 'employees' and id = p_emp));
  duty := hr_private.unseal('duties', (select data from hr_rows where tbl = 'duties' and id = p_emp || '_' || day));
  en := coalesce(nullif(duty->>'to', ''), nullif(e->>'shift_end', ''), nullif(s->>'att_shift_end', ''), '14:00');
  until := loc::date + en::time + interval '30 minutes';
  if loc > until then return null; end if;
  return jsonb_build_object('reason', 'duty', 'until', to_char(until, 'YYYY-MM-DD HH24:MI'));
end $$;

create or replace function public.hr_trk(p_token text, p_name text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  p jsonb := hr_private.need(p_token);
  r text := p->>'role';
  me text := p->>'employee_id';
  staff boolean := r in ('admin', 'hr', 'hrmanager');
  a jsonb := coalesce(p_args, '{}'::jsonb);
  w jsonb; la numeric; lo numeric; ac numeric; last timestamptz; emp text; d text;
begin
  if r = 'kiosk' then raise exception 'غير متاح لهذا الحساب.'; end if;

  if p_name = 'window' then
    return coalesce(hr_private.track_window(me), 'null'::jsonb);

  elsif p_name = 'ping' then
    w := hr_private.track_window(me);
    if w is null then return jsonb_build_object('ok', false, 'stop', true); end if;
    la := (a->>'p_lat')::numeric; lo := (a->>'p_lng')::numeric; ac := coalesce((a->>'p_acc')::numeric, 0);
    if la is null or lo is null or la < 28 or la > 38.5 or lo < 38 or lo > 49 then raise exception 'إحداثيات غير صحيحة.'; end if;
    select max(updated_at) into last from hr_rows where tbl = 'track_pings' and data->>'employee_id' = me and data->>'day' = to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD');
    if last is not null and last > now() - interval '110 seconds' then return jsonb_build_object('ok', true, 'skipped', true); end if;
    insert into hr_rows (tbl, id, data) values ('track_pings', me || ':' || extract(epoch from now())::bigint,
      jsonb_build_object('employee_id', me, 'day', to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD'), 'lat', round(la, 6), 'lng', round(lo, 6),
        'acc', round(least(ac, 99999)), 'at', now(), 'reason', w->>'reason', 'trip_id', w->>'trip_id'));
    delete from hr_rows where tbl = 'track_pings' and updated_at < now() - interval '30 days';
    perform hr_private.notify('track_pings');
    return jsonb_build_object('ok', true, 'until', w->>'until');

  elsif p_name = 'now' then
    -- آخر نبضة اليوم لكل موظف: الموارد البشرية للكل، وقائد الفريق لفريقه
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

  else
    raise exception 'عملية غير معروفة.';
  end if;
end $$;

revoke all on function public.hr_trk(text, text, jsonb) from public;
grant execute on function public.hr_trk(text, text, jsonb) to anon, authenticated, service_role;
revoke all on function hr_private.track_window(text) from public, anon, authenticated;
