-- مسودة 3.11 (لم تُطبَّق): التعاميم مع تأكيد القراءة، تبديل الدوام، الشكاوى والمقترحات، المتقدمون للتوظيف، توقيع الأوامر الإدارية، المحادثات، طلبات الشراء.
-- تُطبَّق فقط بعد موافقة علي. لا تمس أي بيانات موجودة: جداول جديدة داخل hr_rows ودالة جديدة hr_x.

-- 1) السماح للموارد البشرية بكتابة الجداول الجديدة عبر hr_op (تعديل سطر القائمة فقط)
-- في public.hr_op: أضف 'circulars', 'candidates' إلى قائمة الجداول المسموحة.

-- 2) دالة لغير الموارد البشرية
create or replace function public.hr_x(p_token text, p_name text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  p jsonb := hr_private.need(p_token);
  r text := p->>'role';
  me text := p->>'employee_id';
  staff boolean := r in ('admin', 'hr', 'hrmanager');
  a jsonb := coalesce(p_args, '{}'::jsonb);
  rid text; row jsonb; e jsonb; o jsonb;
begin
  if r = 'kiosk' then raise exception 'غير متاح لهذا الحساب.'; end if;

  if p_name = 'circular_list' then
    return coalesce((select jsonb_agg(c.data || jsonb_build_object('read', exists (select 1 from hr_rows x where x.tbl = 'circ_reads' and x.id = c.id || ':' || coalesce(me, p->>'id')),
        'reads', case when staff then (select count(*) from hr_rows x where x.tbl = 'circ_reads' and x.id like c.id || ':%') end) order by c.data->>'date' desc)
      from hr_rows c where c.tbl = 'circulars' and coalesce(c.data->>'date', '') >= to_char(now() - interval '180 days', 'YYYY-MM-DD')), '[]'::jsonb);

  elsif p_name = 'circular_read' then
    rid := (a->>'p_id') || ':' || coalesce(me, p->>'id');
    insert into hr_rows (tbl, id, data) values ('circ_reads', rid, jsonb_build_object('circular_id', a->>'p_id', 'employee_id', me, 'name', p->>'full_name', 'at', now()))
      on conflict (tbl, id) do nothing;
    return jsonb_build_object('ok', true);

  elsif p_name = 'circular_readers' then
    if not staff then raise exception 'للموارد البشرية فقط.'; end if;
    return coalesce((select jsonb_agg(data) from hr_rows where tbl = 'circ_reads' and id like (a->>'p_id') || ':%'), '[]'::jsonb);

  elsif p_name = 'swap_request' then
    -- الموظف يطلب تبديل دوام يوم مع زميل من فريقه
    select hr_private.unseal('employees', data) into e from hr_rows where tbl = 'employees' and id = me;
    if e is null then raise exception 'حسابك غير مرتبط بسجل موظف.'; end if;
    if not exists (select 1 from hr_rows where tbl = 'employees' and id = a->>'p_with' and data->>'team_leader_id' = e->>'team_leader_id' and data->>'status' <> 'منفك') then
      raise exception 'التبديل مع زميل من فريقك فقط.'; end if;
    if coalesce(a->>'p_date', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'حدّد اليوم.'; end if;
    rid := gen_random_uuid()::text;
    insert into hr_rows (tbl, id, data) values ('swaps', rid, jsonb_build_object('id', rid, 'employee_id', me, 'with_id', a->>'p_with', 'date', a->>'p_date', 'date2', a->>'p_date2',
      'note', left(coalesce(a->>'p_note', ''), 300), 'leader_id', e->>'team_leader_id', 'status', 'معلّق', 'created_at', now()));
    perform hr_private.notify('swaps');
    return jsonb_build_object('ok', true, 'id', rid);

  elsif p_name = 'swap_list' then
    return coalesce((select jsonb_agg(data order by data->>'date' desc) from hr_rows where tbl = 'swaps'
      and (staff or data->>'employee_id' = me or data->>'with_id' = me or data->>'leader_id' = me) and data->>'date' >= to_char(now() - interval '60 days', 'YYYY-MM-DD')), '[]'::jsonb);

  elsif p_name = 'swap_decide' then
    select data into row from hr_rows where tbl = 'swaps' and id = a->>'p_id' for update;
    if row is null then raise exception 'الطلب غير موجود.'; end if;
    if not (staff or row->>'leader_id' = me) then raise exception 'يوافق عليه قائد الفريق.'; end if;
    update hr_rows set data = row || jsonb_build_object('status', case when (a->>'p_ok')::boolean then 'موافق' else 'مرفوض' end, 'decided_by', p->>'full_name', 'decided_at', now()), updated_at = now()
      where tbl = 'swaps' and id = a->>'p_id';
    perform hr_private.audit(p, 'swaps', 'UPDATE', row, null);
    perform hr_private.notify('swaps');
    return jsonb_build_object('ok', true);

  elsif p_name = 'feedback_submit' then
    -- شكوى أو مقترح؛ عند اختيار «بدون اسم» لا يُحفظ أي شيء يدل على المرسل ولا يُسجَّل في السجل
    if coalesce(a->>'p_text', '') = '' then raise exception 'اكتب الشكوى أو المقترح.'; end if;
    rid := gen_random_uuid()::text;
    insert into hr_rows (tbl, id, data) values ('feedback', rid, jsonb_build_object('id', rid, 'kind', case when a->>'p_kind' = 'شكوى' then 'شكوى' else 'مقترح' end,
      'text', left(a->>'p_text', 2000), 'date', to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD'),
      'employee_id', case when coalesce((a->>'p_anon')::boolean, false) then null else me end,
      'name', case when coalesce((a->>'p_anon')::boolean, false) then null else p->>'full_name' end, 'status', 'جديد'));
    return jsonb_build_object('ok', true);

  elsif p_name = 'feedback_list' then
    if not staff then
      return coalesce((select jsonb_agg(data order by data->>'date' desc) from hr_rows where tbl = 'feedback' and data->>'employee_id' = me), '[]'::jsonb);
    end if;
    return coalesce((select jsonb_agg(data order by data->>'date' desc) from hr_rows where tbl = 'feedback'), '[]'::jsonb);

  elsif p_name = 'feedback_reply' then
    if not staff then raise exception 'للموارد البشرية فقط.'; end if;
    update hr_rows set data = data || jsonb_build_object('status', coalesce(a->>'p_status', 'تمت المعالجة'), 'reply', left(coalesce(a->>'p_reply', ''), 1000), 'replied_at', now()), updated_at = now()
      where tbl = 'feedback' and id = a->>'p_id';
    return jsonb_build_object('ok', true);

  elsif p_name = 'order_sign' then
    -- المسؤول المباشر للموظف يوقّع الأمر الإداري من حسابه
    select data into row from hr_rows where tbl = 'documents' and id = a->>'p_id' for update;
    if row is null then raise exception 'الأمر غير موجود.'; end if;
    o := hr_private.unseal('documents', row);
    if not exists (select 1 from hr_rows where tbl = 'employees' and id = o->>'employee_id' and data->>'direct_manager_id' = me) then
      raise exception 'يوقّعه المسؤول المباشر للموظف فقط.'; end if;
    o := o || jsonb_build_object('order', (o->'order') || jsonb_build_object('signed_on', to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD'), 'signed_by', p->>'full_name'));
    update hr_rows set data = hr_private.seal('documents', o), updated_at = now() where tbl = 'documents' and id = a->>'p_id';
    perform hr_private.audit(p, 'documents', 'UPDATE', null, jsonb_build_object('id', a->>'p_id', 'note', 'توقيع أمر إداري'));
    return jsonb_build_object('ok', true);

  elsif p_name = 'chat_list' then
    -- قنوات المحادثة: team:<leader_id> لأعضاء الفريق وقائده، hr:<employee_id> بين الموظف والموارد البشرية
    if not (staff or a->>'p_channel' = 'hr:' || me or a->>'p_channel' = 'team:' || coalesce((select data->>'team_leader_id' from hr_rows where tbl = 'employees' and id = me), '')
            or a->>'p_channel' = 'team:' || me) then raise exception 'ليست لديك صلاحية لهذه المحادثة.'; end if;
    return coalesce((select jsonb_agg(data order by data->>'at') from (select data from hr_rows where tbl = 'chat' and data->>'channel' = a->>'p_channel' order by data->>'at' desc limit 200) z), '[]'::jsonb);

  elsif p_name = 'chat_send' then
    if not (staff or a->>'p_channel' = 'hr:' || me or a->>'p_channel' = 'team:' || coalesce((select data->>'team_leader_id' from hr_rows where tbl = 'employees' and id = me), '')
            or a->>'p_channel' = 'team:' || me) then raise exception 'ليست لديك صلاحية لهذه المحادثة.'; end if;
    if coalesce(btrim(a->>'p_text'), '') = '' then raise exception 'اكتب الرسالة.'; end if;
    rid := gen_random_uuid()::text;
    insert into hr_rows (tbl, id, data) values ('chat', rid, jsonb_build_object('id', rid, 'channel', a->>'p_channel', 'text', left(a->>'p_text', 1000),
      'from_id', coalesce(me, p->>'id'), 'from_name', p->>'full_name', 'from_role', r, 'at', now()));
    perform hr_private.notify('chat');
    return jsonb_build_object('ok', true);

  elsif p_name = 'chat_channels' then
    if staff then
      return coalesce((select jsonb_agg(distinct data->>'channel') from hr_rows where tbl = 'chat'), '[]'::jsonb);
    end if;
    return jsonb_build_array('hr:' || me) || case when r = 'leader' then jsonb_build_array('team:' || me)
      else coalesce((select jsonb_build_array('team:' || (data->>'team_leader_id')) from hr_rows where tbl = 'employees' and id = me and data->>'team_leader_id' is not null), '[]'::jsonb) end;

  elsif p_name = 'purchase_request' then
    -- طلب شراء: الموظف ← قائد الفريق ← المسؤول المباشر ← الموارد البشرية
    select hr_private.unseal('employees', data) into e from hr_rows where tbl = 'employees' and id = me;
    if e is null then raise exception 'حسابك غير مرتبط بسجل موظف.'; end if;
    if coalesce(btrim(a->>'p_item'), '') = '' then raise exception 'اكتب ما تريد شراءه.'; end if;
    rid := gen_random_uuid()::text;
    insert into hr_rows (tbl, id, data) values ('purchases', rid, jsonb_build_object('id', rid, 'employee_id', me, 'name', p->>'full_name', 'item', left(a->>'p_item', 200),
      'qty', least(greatest(coalesce((a->>'p_qty')::int, 1), 1), 9999), 'est_cost', nullif(regexp_replace(coalesce(a->>'p_cost', ''), '\D', '', 'g'), '')::bigint,
      'reason', left(coalesce(a->>'p_reason', ''), 500), 'leader_id', e->>'team_leader_id', 'manager_id', e->>'direct_manager_id',
      'stage', case when e->>'team_leader_id' is not null and e->>'team_leader_id' <> me then 'leader' when e->>'direct_manager_id' is not null and e->>'direct_manager_id' <> me then 'manager' else 'hr' end,
      'status', 'معلّق', 'created_at', now()));
    perform hr_private.notify('purchases');
    return jsonb_build_object('ok', true, 'id', rid);

  elsif p_name = 'purchase_list' then
    return coalesce((select jsonb_agg(data order by data->>'created_at' desc) from hr_rows where tbl = 'purchases'
      and (staff or data->>'employee_id' = me or data->>'leader_id' = me or data->>'manager_id' = me) and data->>'created_at' >= (now() - interval '180 days')::text), '[]'::jsonb);

  elsif p_name = 'purchase_decide' then
    select data into row from hr_rows where tbl = 'purchases' and id = a->>'p_id' for update;
    if row is null then raise exception 'الطلب غير موجود.'; end if;
    if row->>'status' <> 'معلّق' then raise exception 'حُسم هذا الطلب.'; end if;
    if not ((row->>'stage' = 'leader' and row->>'leader_id' = me) or (row->>'stage' = 'manager' and row->>'manager_id' = me) or (row->>'stage' = 'hr' and staff)) then
      raise exception 'ليس دورك في هذا الطلب.'; end if;
    if not coalesce((a->>'p_ok')::boolean, false) then
      row := row || jsonb_build_object('status', 'مرفوض', 'decided_by', p->>'full_name', 'decided_at', now(), 'note', left(coalesce(a->>'p_note', ''), 300));
    elsif row->>'stage' = 'leader' then
      row := row || jsonb_build_object('stage', case when row->>'manager_id' is not null then 'manager' else 'hr' end, 'lead_ok', p->>'full_name');
    elsif row->>'stage' = 'manager' then
      row := row || jsonb_build_object('stage', 'hr', 'mgr_ok', p->>'full_name');
    else
      row := row || jsonb_build_object('status', 'موافق', 'decided_by', p->>'full_name', 'decided_at', now(), 'note', left(coalesce(a->>'p_note', ''), 300));
    end if;
    update hr_rows set data = row, updated_at = now() where tbl = 'purchases' and id = a->>'p_id';
    perform hr_private.audit(p, 'purchases', 'UPDATE', null, jsonb_build_object('id', a->>'p_id', 'status', row->>'status', 'stage', row->>'stage'));
    perform hr_private.notify('purchases');
    return jsonb_build_object('ok', true);

  elsif p_name = 'orders_to_sign' then
    return coalesce((select jsonb_agg(hr_private.unseal('documents', d.data) - 'file') from hr_rows d where d.tbl = 'documents' and d.data->>'category' = 'أمر إداري'
      and exists (select 1 from hr_rows x where x.tbl = 'employees' and x.id = d.data->>'employee_id' and x.data->>'direct_manager_id' = me)), '[]'::jsonb);
  end if;
  raise exception 'عملية غير معروفة';
end $$;

revoke all on function public.hr_x(text, text, jsonb) from public;
grant execute on function public.hr_x(text, text, jsonb) to anon, authenticated;
