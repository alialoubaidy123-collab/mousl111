-- 3.20: إعجابات على الإعلانات وتعديل الإعلان بعد نشره (طُبّق على «طبقها» من علي 2026-12-22)
create or replace function public.hr_ann(p_token text, p_name text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare p jsonb := hr_private.need(p_token); r text := p->>'role'; staff boolean := r in ('admin','hr','hrmanager');
  a jsonb := coalesce(p_args, '{}'::jsonb); who text := coalesce(p->>'employee_id', p->>'id'); cid text := a->>'p_id'; rid text; c jsonb;
begin
  if r = 'kiosk' then raise exception 'غير متاح لهذا الحساب.'; end if;
  if p_name = 'like' then
    if not exists (select 1 from hr_rows where tbl = 'circulars' and id = cid) then raise exception 'الإعلان غير موجود.'; end if;
    rid := cid || ':' || who;
    if exists (select 1 from hr_rows where tbl = 'ann_likes' and id = rid) then
      delete from hr_rows where tbl = 'ann_likes' and id = rid;
    else
      insert into hr_rows (tbl, id, data) values ('ann_likes', rid, jsonb_build_object('circular_id', cid, 'by', who, 'name', p->>'full_name', 'at', now()));
    end if;
    perform hr_private.notify('ann_likes');
    return jsonb_build_object('n', (select count(*) from hr_rows where tbl = 'ann_likes' and data->>'circular_id' = cid),
      'mine', exists (select 1 from hr_rows where tbl = 'ann_likes' and id = rid));
  elsif p_name = 'likes' then
    if jsonb_typeof(a->'p_ids') <> 'array' or jsonb_array_length(a->'p_ids') > 80 then raise exception 'قائمة غير صالحة.'; end if;
    return coalesce((select jsonb_agg(jsonb_build_object('id', x.id,
        'n', (select count(*) from hr_rows l where l.tbl = 'ann_likes' and l.data->>'circular_id' = x.id),
        'mine', exists (select 1 from hr_rows l where l.tbl = 'ann_likes' and l.id = x.id || ':' || who),
        'names', coalesce((select jsonb_agg(n) from (select l.data->>'name' n from hr_rows l where l.tbl = 'ann_likes' and l.data->>'circular_id' = x.id order by l.updated_at limit 15) q), '[]'::jsonb)))
      from (select jsonb_array_elements_text(a->'p_ids') id) x), '[]'::jsonb);
  elsif p_name = 'edit' then
    if not staff then raise exception 'للموارد البشرية فقط.'; end if;
    select data into c from hr_rows where tbl = 'circulars' and id = cid;
    if c is null then raise exception 'الإعلان غير موجود.'; end if;
    if coalesce(btrim(a->>'p_body'), '') = '' then raise exception 'اكتب نص الإعلان.'; end if;
    update hr_rows set data = c || jsonb_build_object('title', left(coalesce(nullif(btrim(a->>'p_title'), ''), c->>'title'), 150), 'body', left(a->>'p_body', 4000),
      'edited_at', now(), 'edited_by', p->>'full_name'), updated_at = now() where tbl = 'circulars' and id = cid;
    perform hr_private.audit(p, 'circulars', 'UPDATE', jsonb_build_object('id', cid, 'title', c->>'title'), jsonb_build_object('id', cid, 'note', 'عُدّل الإعلان'));
    perform hr_private.notify('circulars');
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'عملية غير معروفة.';
end $$;
revoke all on function public.hr_ann(text, text, jsonb) from public;
grant execute on function public.hr_ann(text, text, jsonb) to anon, authenticated;
