-- 3.22: إزالة المحادثات إزالة جذرية بطلب علي (2026-12-22 15:14 «ازالة جذرية» + «الموافقة انا اوافق عليه").
-- نسخة احتياطية قبل الحذف: /mnt/project-files/hr-system/backups/chat-backup-2026-12-22.json (رسالتان).
do $m$
declare d text; n text;
begin
  d := pg_get_functiondef('public.hr_x(text,text,jsonb)'::regprocedure);
  n := regexp_replace(d, E'  elsif p_name = ''chat_list'' then.*?(  elsif p_name = ''orders_to_sign'')', E'\\1', 's');
  if n = d or n ~ 'chat_send' then raise exception 'chat branches not found'; end if;
  execute n;
end $m$;
delete from hr_rows where tbl = 'chat';
