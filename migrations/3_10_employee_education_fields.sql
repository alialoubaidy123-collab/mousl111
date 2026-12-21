-- HR system 3.10 — employee name, gender and education fields
-- STATUS: draft for review. NOT applied to the live database (bgrhqvjnftfiuctjubft).
-- Employee records live encrypted in hr_rows (tbl='employees'); new fields are JSON keys, no column changes.
-- New keys: gender, edu_level, university, univ_dept, specialization.
-- Spelling suggestions (ة/ه, ى/ي, أ/إ/آ/ا) are done in the form; the server only cleans spaces, tatweel and diacritics.
-- Existing keys reused: full_name (four-part name), family_name (اللقب). The old free-text key
-- "qualification" is kept untouched as a historical note.

-- 1) Ordered education levels
create or replace function hr_private.edu_levels() returns text[]
language sql immutable set search_path = public as $$
  select array['يقرأ ويكتب','ابتدائية','متوسطة','إعدادية','دبلوم','بكالوريوس','دبلوم عالي','ماجستير','دكتوراه']
$$;

create or replace function hr_private.edu_rank(p text) returns int
language sql immutable set search_path = public as $$
  select array_position(hr_private.edu_levels(), p)
$$;

-- 1b) Text clean-up used on save: trim, collapse spaces, drop tatweel (ـ) and Arabic diacritics
create or replace function hr_private.clean_txt(p text) returns text
language sql immutable set search_path = public as $$
  select nullif(trim(regexp_replace(regexp_replace(coalesce(p, ''), '[\u0640\u064B-\u0652]', '', 'g'), '\s+', ' ', 'g')), '')
$$;

-- 2) Server-side validation on every employee write (insert, edit, Excel import)
create or replace function hr_private.emp_validate() returns trigger
language plpgsql security definer set search_path = public as $$
declare d jsonb; o jsonb; r int; uni_from int := hr_private.edu_rank('دبلوم');
begin
  if new.tbl <> 'employees' then return new; end if;
  d := hr_private.unseal('employees', new.data);
  -- spelling clean-up on save
  d := d || (select coalesce(jsonb_object_agg(k, to_jsonb(hr_private.clean_txt(d->>k))), '{}'::jsonb)
       from unnest(array['full_name','family_name','university','univ_dept','specialization']) k
       where jsonb_typeof(d->k) = 'string' and hr_private.clean_txt(d->>k) is not null);
  if tg_op = 'UPDATE' then o := hr_private.unseal('employees', old.data); else o := '{}'::jsonb; end if;

  -- four-part name: checked on new records and whenever the name changes
  if (tg_op = 'INSERT' or hr_private.clean_txt(d->>'full_name') is distinct from hr_private.clean_txt(o->>'full_name'))
     and coalesce(array_length(regexp_split_to_array(trim(coalesce(d->>'full_name','')), '\s+'), 1), 0) < 4 then
    raise exception 'اكتب الاسم الرباعي كاملاً (4 أسماء على الأقل).';
  end if;

  if coalesce(d->>'gender','') <> '' and d->>'gender' not in ('ذكر','أنثى') then
    raise exception 'الجنس: ذكر أو أنثى فقط.';
  end if;

  if coalesce(d->>'edu_level','') <> '' then
    r := hr_private.edu_rank(d->>'edu_level');
    if r is null then raise exception 'اختر الشهادة من القائمة.'; end if;
    if r < uni_from then
      -- below diploma: university, department and specialization are cleared (greyed out in the form)
      d := d - 'university' - 'univ_dept' - 'specialization';
    elsif d->>'edu_level' is distinct from o->>'edu_level'
       and coalesce(current_setting('hr.backfill', true), '') <> '1'
       and (coalesce(trim(d->>'university'),'') = '' or coalesce(trim(d->>'univ_dept'),'') = '' or coalesce(trim(d->>'specialization'),'') = '') then
      raise exception 'اكتب الجامعة أو المعهد والقسم والتخصص.';
    end if;
  end if;

  new.data := hr_private.seal('employees', d);
  return new;
end $$;

drop trigger if exists hr_emp_validate on public.hr_rows;
create trigger hr_emp_validate before insert or update on public.hr_rows
  for each row when (new.tbl = 'employees') execute function hr_private.emp_validate();

-- 3) Optional one-time backfill of edu_level from the old free-text "qualification" (run separately, after review).
--    Preview on 2026-12-21: 104 of 125 map automatically; 21 need manual review (students, "امية", "كاسب", empty, ...).
--    The backfill fills edu_level only; HR then adds university/department/specialization by hand.
-- select set_config('hr.backfill', '1', true);
-- update public.hr_rows set data = hr_private.seal('employees', hr_private.unseal('employees', data) || jsonb_build_object('edu_level', lvl))
-- from (select id as rid, case
--   when q ~ 'ماجستير' then 'ماجستير'
--   when q ~ 'دكتوراه' then 'دكتوراه'
--   when q ~ '(طالب|مرحلة|مرحله)' then null
--   when q ~ '(بكالوريوس|بكلوريوس|بكالريوس|بكلريوس|B\.Sc|كلية|هندسة|هندسه)' then 'بكالوريوس'
--   when q ~ '(دبلوم|معهد)' then 'دبلوم'
--   when q ~ '(اعدادي|إعدادي|سادس ادبي|سادس مهني|سادس علمي)' then 'إعدادية'
--   when q ~ '(متوسط|متواسط)' and q !~ '(اول|أول|ثاني)' then 'متوسطة'
--   when q ~ '(ابتدائ|أبتائي|اول متوسط|أول متوسط|ثاني متوسط|اول متواسط)' then 'ابتدائية'
--   when q ~ 'يقرا ويكتب' then 'يقرأ ويكتب' end lvl
--   from (select id, hr_private.unseal('employees', data)->>'qualification' q from public.hr_rows where tbl='employees') s) m
-- where tbl = 'employees' and id = m.rid and m.lvl is not null;
