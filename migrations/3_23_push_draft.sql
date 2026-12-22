-- 3.23 (طُبّقت 2026-12-22 بموافقة علي «طبّقها»): إشعارات تصل والتطبيق مغلق (Web Push).
-- تضيف: (1) دالة hr_push لتسجيل جهاز الموظف أو إلغائه (تُحفظ في hr_rows tbl='push_subs'، بلا جدول جديد).
--       (2) دالة hr_private.push_to(targets, title, body, view) ترسل عبر pg_net (مثبّت) إلى خدمة الإرسال push-send.
--       (3) مشغّل على hr_rows يرسل إشعاراً عند: طلب إجازة/طلعة/أوفر تايم جديد (لمن عليه الموافقة)، والبت فيه (للموظف)،
--           وتعميم جديد (للجميع)، وفتح تحديث إجباري للمعلومات (للموظف)، وإضافة عهدة لذمته.
--       (4) سرّان في خزنة Supabase: push_url ورمز push_secret يتحقق منه الخادم. مفتاح VAPID الخاص يُحفظ سرّاً لخدمة الإرسال فقط.
-- لا يُحذف شيء ولا تتغير بيانات الموظفين.

create or replace function public.hr_push(p_token text, p_name text, p_args jsonb default '{}'::jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare p jsonb := hr_private.need(p_token); a jsonb := coalesce(p_args, '{}'::jsonb); ep text := a->'p_sub'->>'endpoint';
begin
  if p_name = 'subscribe' then
    if coalesce(ep, '') !~ '^https://' or jsonb_typeof(a->'p_sub'->'keys') <> 'object' then raise exception 'اشتراك غير صالح.'; end if;
    insert into hr_rows (tbl, id, data) values ('push_subs', md5(ep), jsonb_build_object('sub', a->'p_sub', 'profile_id', p->>'id', 'employee_id', p->>'employee_id', 'role', p->>'role', 'ua', left(coalesce(a->>'p_ua', ''), 120), 'at', now()))
      on conflict (tbl, id) do update set data = excluded.data, updated_at = now();
    return jsonb_build_object('ok', true);
  elsif p_name = 'unsubscribe' then
    delete from hr_rows where tbl = 'push_subs' and id = md5(coalesce(ep, '')) and data->>'profile_id' = p->>'id';
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'عملية غير معروفة';
end $f$;
revoke all on function public.hr_push(text, text, jsonb) from public; grant execute on function public.hr_push(text, text, jsonb) to anon, authenticated;

-- الإرسال: targets مصفوفة أرقام موظفين، أو 'staff' للموارد البشرية، أو 'all' للجميع
create or replace function hr_private.push_to(p_targets text[], p_title text, p_body text, p_view text default null)
 returns void language plpgsql security definer set search_path to 'public' as $f$
declare subs jsonb; url text; sec text;
begin
  select coalesce(jsonb_agg(data->'sub'), '[]'::jsonb) into subs from hr_rows where tbl = 'push_subs'
    and ('all' = any(p_targets) or data->>'employee_id' = any(p_targets) or ('staff' = any(p_targets) and data->>'role' in ('admin', 'hr', 'hrmanager')));
  if jsonb_array_length(subs) = 0 then return; end if;
  select decrypted_secret into url from vault.decrypted_secrets where name = 'push_url';
  select decrypted_secret into sec from vault.decrypted_secrets where name = 'push_secret';
  if url is null or sec is null then return; end if;
  perform net.http_post(url := url, headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', sec),
    body := jsonb_build_object('subs', subs, 'title', left(p_title, 80), 'body', left(p_body, 200), 'view', p_view));
end $f$;

create or replace function hr_private.push_trigger() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare d jsonb; o jsonb; e jsonb; who text; nm text;
begin
  if new.tbl not in ('leaves', 'trips', 'overtime', 'circulars', 'employees') then return new; end if;
  d := hr_private.unseal(new.tbl, new.data); o := case when tg_op = 'UPDATE' then hr_private.unseal(old.tbl, old.data) end;
  if new.tbl = 'circulars' and tg_op = 'INSERT' then
    perform hr_private.push_to(array['all'], 'تعميم جديد', coalesce(d->>'title', ''), 'circulars');
  elsif new.tbl = 'employees' and tg_op = 'UPDATE' then
    if coalesce((d->'upd'->>'open')::boolean, false) and not coalesce((o->'upd'->>'open')::boolean, false) then
      perform hr_private.push_to(array[new.id], 'تحديث معلوماتك', 'طلبت الموارد البشرية تحديث معلوماتك.', 'myinfo'); end if;
    if jsonb_array_length(coalesce(d->'custody', '[]'::jsonb)) > jsonb_array_length(coalesce(o->'custody', '[]'::jsonb)) then
      perform hr_private.push_to(array[new.id], 'عهدة جديدة', 'أُضيفت عهدة إلى ذمتك.', 'mycustody'); end if;
  elsif new.tbl in ('leaves', 'trips', 'overtime') then
    select hr_private.unseal('employees', data) into e from hr_rows where tbl = 'employees' and id = d->>'employee_id';
    nm := coalesce(e->>'full_name', d->>'name', '');
    if tg_op = 'INSERT' then
      who := case when new.tbl = 'overtime' then d->>'manager_id' else hr_private.approver2(e, d) end;
      perform hr_private.push_to(array_remove(array[who, 'staff'], null), 'طلب ينتظر موافقتك', nm || ': ' || case new.tbl when 'leaves' then 'إجازة ' || coalesce(d->>'type', '') when 'trips' then 'طلعة إلى ' || coalesce(d->>'district', '') else 'أوفر تايم' end,
        case new.tbl when 'trips' then 'triprq' when 'overtime' then 'overtime' else 'approve' end);
    elsif coalesce(o->>'status', '') <> coalesce(d->>'status', '') and d->>'status' <> 'معلّقة' and d->>'status' <> 'معلّق' then
      perform hr_private.push_to(array[d->>'employee_id'], 'نتيجة طلبك', case new.tbl when 'leaves' then 'الإجازة' when 'trips' then 'الطلعة' else 'الأوفر تايم' end || ': ' || coalesce(d->>'status', ''),
        case new.tbl when 'trips' then 'triprq' when 'overtime' then 'overtime' else 'leaves' end);
    elsif coalesce(o->>'lead_status', '') = '' and coalesce(d->>'lead_status', '') = 'موافق' and coalesce(d->>'mgr_status', '') = '' then
      perform hr_private.push_to(array[e->>'direct_manager_id'], 'طلب ينتظر موافقتك', nm || ': وافق قائد الفريق، والطلب عندك الآن.', case new.tbl when 'trips' then 'triprq' else 'approve' end);
    end if;
  end if;
  return new;
exception when others then return new; -- الإشعار لا يمنع أي حفظ
end $f$;
drop trigger if exists hr_push_trg on hr_rows;
create trigger hr_push_trg after insert or update on hr_rows for each row execute function hr_private.push_trigger();

-- الإعداد: عنوان خدمة الإرسال ورمزها ومفتاحا VAPID في خزنة Supabase (لا تُقرأ إلا بدور الخدمة)
select vault.create_secret('https://bgrhqvjnftfiuctjubft.supabase.co/functions/v1/push-send', 'push_url') where not exists (select 1 from vault.secrets where name = 'push_url');
select vault.create_secret('<سر>', 'push_secret') where not exists (select 1 from vault.secrets where name = 'push_secret');
select vault.create_secret('<VAPID_PUBLIC>', 'vapid_public') where not exists (select 1 from vault.secrets where name = 'vapid_public');
select vault.create_secret('<سر>', 'vapid_private') where not exists (select 1 from vault.secrets where name = 'vapid_private');
create or replace function public.hr_push_conf() returns jsonb language sql security definer set search_path to 'public' as $f$
  select jsonb_build_object('secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_secret'),
    'pub', (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public'), 'priv', (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private'));
$f$;
revoke all on function public.hr_push_conf() from public, anon, authenticated; grant execute on function public.hr_push_conf() to service_role;
create or replace function public.hr_push_gone(p_endpoints text[]) returns void language sql security definer set search_path to 'public' as $f$
  delete from hr_rows where tbl = 'push_subs' and data->'sub'->>'endpoint' = any(p_endpoints);
$f$;
revoke all on function public.hr_push_gone(text[]) from public, anon, authenticated; grant execute on function public.hr_push_gone(text[]) to service_role;
