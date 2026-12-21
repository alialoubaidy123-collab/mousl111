// إعدادات الاتصال. المفتاح هنا هو المفتاح العام (publishable) فقط، وهو مصمَّم ليكون مكشوفاً.
// الحماية الحقيقية في دوال القاعدة (hr_private.need) لا في هذا الملف.
window.HR = window.HR || {};
HR.config = Object.freeze({
  version: '3.10.0-preview',
  supabaseUrl: 'https://bgrhqvjnftfiuctjubft.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJncmhxdmpuZnRmaXVjdGp1YmZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5MTM2NDEsImV4cCI6MjEwODQ4OTY0MX0.S-ApM_xG91E14ettfkFBukv0WnDs9SJ6eyL92-scqXo',
  refreshSeconds: 60
});
