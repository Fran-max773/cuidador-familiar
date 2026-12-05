// Prueba del arreglo de fechas en hora local de Citas y Bienestar (5-dic-2026).
// Reloj del navegador fijado a las 00:30 del 6-dic en España (23:30 UTC del 5-dic): con el fallo, "hoy" era el 5-dic.
// Grupo de prueba PRUEBA-0001 (miembro PruebaB): crea una cita TEMPORAL del 6-dic y la borra al final.
// Uso: node scripts-prueba/prueba-fechas-locales.js <url base>   (p. ej. http://localhost:3123 o https://cuidador-familiar.vercel.app)
const fs = require('fs');
const path = require('path');
const { chromium } = require(path.join(__dirname, '..', '..', 'Tograndparents', 'node_modules', 'playwright'));
const env = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8');
const URL_SB = env.match(/NEXT_PUBLIC_SUPABASE_URL=(\S+)/)[1];
const KEY = env.match(/NEXT_PUBLIC_SUPABASE_ANON_KEY=(\S+)/)[1];
const GRUPO = '969103ce-02a4-4b35-b863-d6c5b11e9940';
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=representation' };
const base = process.argv[2] || 'http://localhost:3123';
const AHORA = new Date('2026-12-05T23:30:00Z'); // 00:30 del 6-dic en Madrid

(async () => {
  const [cita] = await (await fetch(`${URL_SB}/rest/v1/citas`, { method: 'POST', headers: H, body: JSON.stringify({
    grupo_id: GRUPO, tipo: 'medico', titulo: 'PRUEBA-FECHAS (borrar)', fecha: '2026-12-06', hora: '10:00' }) })).json();
  const browser = await chromium.launch();
  const res = {};
  try {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    await ctx.addInitScript(([g]) => {
      localStorage.setItem('cf_grupo_sesion', JSON.stringify({ grupoId: g, codigo: 'PRUEBA-0001', miNombre: 'PruebaB', esPrincipal: false }));
      localStorage.setItem('cf_bienestar', JSON.stringify([{ id: 'x', fecha: '2026-12-06', comoTeEncuentras: 4, hasDormidoBien: 4, tesSientesAgotado: 2, hasTenidoTiempoParaTi: 4, puntuacionTotal: 8, nivel: 'bajo' }]));
    }, [GRUPO]);
    const pg = await ctx.newPage();
    await pg.clock.setFixedTime(AHORA);
    await pg.goto(base + '/', { waitUntil: 'networkidle' });
    await pg.waitForTimeout(3000);
    res.relojNavegador = await pg.evaluate(() => new Date().toString());
    res.citaHoy = await pg.getByText('¡Cita hoy!').count() > 0;
    await pg.goto(base + '/bienestar', { waitUntil: 'networkidle' });
    await pg.waitForTimeout(1500);
    // Con el registro del 6-dic reconocido como "hoy" no sale el cuestionario, sale el resultado
    res.bienestarHoyReconocido = await pg.evaluate(() => !document.body.innerText.includes('¿Cómo te encuentras'));
    res.grafico = await pg.evaluate(() => document.body.innerText.match(/(lun|mar|mié|jue|vie|sáb|dom)\.?/g)?.slice(-7).join(' '));
  } finally {
    await browser.close();
    const d = await fetch(`${URL_SB}/rest/v1/citas?id=eq.${cita.id}`, { method: 'DELETE', headers: H });
    res.citaTemporalBorrada = d.status;
  }
  console.log(base, JSON.stringify(res, null, 1));
})();
