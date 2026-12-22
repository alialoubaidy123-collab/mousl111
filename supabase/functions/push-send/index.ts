// خدمة إرسال الإشعارات (Web Push). لا تقبل إلا طلب القاعدة (رمز سري يُقارن بما في خزنة Supabase).
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
let conf: { secret: string; pub: string; priv: string } | null = null;
async function getConf() {
  if (conf) return conf;
  const { data, error } = await db.rpc("hr_push_conf");
  if (error || !data) throw new Error("no conf");
  conf = data; webpush.setVapidDetails("mailto:noreply@nbtel-hr.invalid", conf!.pub, conf!.priv);
  return conf!;
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("no", { status: 405 });
  const c = await getConf().catch(() => null);
  if (!c || req.headers.get("x-push-secret") !== c.secret) return new Response("no", { status: 403 });
  const { subs = [], title = "", body = "", view = null } = await req.json();
  const payload = JSON.stringify({ title, body, view });
  let ok = 0; const gone: string[] = [];
  await Promise.all((subs as webpush.PushSubscription[]).slice(0, 500).map(async (s) => {
    try { await webpush.sendNotification(s, payload, { TTL: 86400, urgency: "high" }); ok++; }
    catch (e) { const st = (e as { statusCode?: number }).statusCode; if (st === 404 || st === 410) gone.push(s.endpoint); }
  }));
  if (gone.length) await db.rpc("hr_push_gone", { p_endpoints: gone });
  return Response.json({ ok, gone: gone.length });
});
