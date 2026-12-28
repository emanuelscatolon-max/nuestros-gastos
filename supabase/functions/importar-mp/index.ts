// Trae los pagos hechos con Mercado Pago y los carga como gastos, sin repetir.
// Secretos (se cargan en Supabase, nunca en el código): MP_ACCESS_TOKEN, CRON_SECRET.
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
// Modo prueba: ?prueba=1 cuenta los pagos de los últimos 90 días y no guarda nada.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const PERSONA = "emmanuel"; // de quién es la cuenta de Mercado Pago
const ADIV: [RegExp, string][] = [
  [/supermerc|carrefour|coto|jumbo|disco|changomas|walmart|verduler|carnicer|panader|almacen/, "Supermercado"],
  [/shell|ypf|axion|uber|cabify|sube|peaje|estacionamiento/, "Transporte"],
  [/edenor|edesur|metrogas|aysa|claro|movistar|telecentro|fibertel|netflix|spotify|youtube|disney|expensas/, "Servicios"],
  [/farmac|medic|clinica|osde|swiss|galeno/, "Salud"],
  [/restaurant|resto|cafe|pedidosya|rappi|mcdonald|burger|heladeria|cine/, "Salidas"],
];
const norm = (t: string) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const rubroDe = (d: string) => {
  const n = norm(d);
  for (const [re, r] of ADIV) if (re.test(n)) return r;
  return "Sin rubro";
};
// Fecha del pago en hora de Argentina (UTC-3).
const fechaAR = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 10);

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.headers.get("x-cron") !== Deno.env.get("CRON_SECRET")) {
    return new Response("no autorizado", { status: 401 });
  }
  const prueba = url.searchParams.get("prueba") === "1";
  const token = Deno.env.get("MP_ACCESS_TOKEN");
  if (!token) return Response.json({ error: "falta MP_ACCESS_TOKEN" }, { status: 500 });
  const H = { Authorization: `Bearer ${token}` };

  const yo = await fetch("https://api.mercadopago.com/users/me", { headers: H });
  if (!yo.ok) return Response.json({ error: "Mercado Pago rechazó la clave", estado: yo.status }, { status: 502 });
  const { id } = await yo.json();

  const dias = prueba ? 90 : 4; // de noche alcanza con los últimos días; lo repetido se ignora
  const pagos: any[] = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const q = new URLSearchParams({
      sort: "date_created", criteria: "desc", range: "date_created",
      begin_date: `NOW-${dias}DAYS`, end_date: "NOW",
      "payer.id": String(id), limit: "100", offset: String(offset),
    });
    const r = await fetch(`https://api.mercadopago.com/v1/payments/search?${q}`, { headers: H });
    if (!r.ok) return Response.json({ error: "falló la búsqueda", estado: r.status }, { status: 502 });
    const j = await r.json();
    pagos.push(...(j.results || []));
    if ((j.results || []).length < 100) break;
  }
  const buenos = pagos.filter((p) => p.status === "approved" && Number(p.transaction_amount) > 0);

  if (prueba) {
    const f = buenos.map((p) => fechaAR(p.date_approved || p.date_created)).sort();
    return Response.json({
      pagos_encontrados: pagos.length, aprobados: buenos.length,
      desde: f[0] ?? null, hasta: f.at(-1) ?? null,
      ejemplo: buenos.slice(0, 5).map((p) => ({ fecha: fechaAR(p.date_approved || p.date_created), monto: p.transaction_amount, descripcion: p.description })),
    });
  }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let nuevos = 0;
  for (const p of buenos) {
    const ref = `id:${p.id}`;
    const { data: ya } = await sb.from("docs").select("id").eq("coleccion", "gastos").eq("data->>ref", ref).limit(1);
    if (ya?.length) continue;
    const fecha = fechaAR(p.date_approved || p.date_created);
    const desc = String(p.description || "Pago Mercado Pago").slice(0, 120);
    const { error } = await sb.from("docs").insert({
      coleccion: "gastos", id: `mp-${p.id}`, fecha,
      data: { fecha, monto: Number(p.transaction_amount), rubro: rubroDe(desc), pago: PERSONA, nota: desc, creado: new Date().toISOString(), ref, origen: "mercadopago" },
    });
    if (!error) nuevos++;
  }
  return Response.json({ revisados: buenos.length, nuevos });
});
