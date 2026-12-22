#!/bin/sh
# يجمع نشر mousl111: الواجهة الجديدة (/v3) هي الواجهة الوحيدة، والرابط الرئيسي يحوّل إليها؛ ملفات الموقع السابق تبقى كما هي.
# الاستخدام: scripts/assemble-mousl111.sh <مجلد الموقع الحالي المفكوك من Download deploy> <مجلد الإخراج>
set -eu
OLD="$1"; OUT="$2"
[ -f "$OLD/index.html" ] || { echo "لا يوجد index.html في مجلد الموقع الحالي" >&2; exit 1; }
[ ! -e "$OUT" ] || { echo "مجلد الإخراج موجود مسبقاً" >&2; exit 1; }
cp -a "$OLD" "$OUT"
[ ! -e "$OUT/v3" ] || { echo "المسار v3 موجود في الموقع الحالي، توقف" >&2; exit 1; }
cp -a public "$OUT/v3"
rm -f "$OUT/v3/_headers"
# ترويسات v3 تُلحق بملف الترويسات الحالي دون تعديل سطوره
{ [ -f "$OLD/_headers" ] && cat "$OLD/_headers"; echo; echo "# --- الواجهة الجديدة 3.10 ---"; sed -e 's#^/\*$#/v3/*#' -e 's#^/index.html$#/v3/index.html#' -e 's#^/js/\*$#/v3/js/*#' -e 's#^/fonts/\*$#/v3/fonts/*#' public/_headers; } > "$OUT/_headers.new"
mv "$OUT/_headers.new" "$OUT/_headers"
# تحقق: كل ملفات الموقع الحالي موجودة ومطابقة بايتاً ببايت ما عدا _headers و plan-link.js و car.js (المعدّلة عمداً)
python3 scripts/patch-old-site.py "$OUT"
# واجهة واحدة: الرابط الرئيسي يفتح الواجهة الجديدة. الواجهة السابقة تبقى في legacy.html للموارد البشرية فقط عند الحاجة.
cp "$OUT/index.html" "$OUT/legacy.html"
cat > "$OUT/index.html" <<'HTML'
<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0; url=v3/">
<meta name="referrer" content="no-referrer">
<title>الموارد البشرية</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eef3fa;color:#2e6db4;font:700 18px Tahoma,sans-serif}a{color:inherit}</style>
</head>
<body><p>جارٍ فتح النظام… <a href="v3/">اضغط هنا إن لم يفتح</a></p></body>
</html>
HTML
( cd "$OLD" && find . -type f ! -name _headers ! -name plan-link.js ! -name car.js ! -name version.json ! -name index.html -print0 | sort -z | xargs -0 sha256sum ) > /tmp/old.sum
( cd "$OUT" && sha256sum -c /tmp/old.sum --quiet ) && echo "الموقع الحالي محفوظ كما هو: $(wc -l < /tmp/old.sum) ملف"
