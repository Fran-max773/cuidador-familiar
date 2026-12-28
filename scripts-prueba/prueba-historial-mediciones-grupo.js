// Corregir y borrar una medición TEMPORAL en el grupo PRUEBA-0001 desde el Historial (28-dic-2026).
// Crea la medición desde /mediciones y la borra al final desde el Historial. No toca otras.
const { chromium } = require('C:/Users/fcorg/Desktop/APP con Claude Code/Adsense/node_modules/playwright');
const BASE = process.argv[2] || 'http://localhost:3157';
let ok = 0, fallos = 0; const c = (x, m) => { if (x) ok++; else { fallos++; console.log('  ✗', m); } };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 } });
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1'); localStorage.clear();
    localStorage.setItem('mgl_cookie_consent', 'denied');
    localStorage.setItem('cf_perfil', JSON.stringify({ nombre: 'Carmen' }));
    localStorage.setItem('cf_grupo_sesion', JSON.stringify({ grupoId: '969103ce-02a4-4b35-b863-d6c5b11e9940', codigo: 'PRUEBA-0001', miNombre: 'PruebaB', esPrincipal: false }));
  });
  const p = await ctx.newPage(); p.on('pageerror', (e) => { fallos++; console.log('  ✗ JS', e.message); });
  const MARCA = 'TEMP-HIST-28DIC';
  await p.goto(BASE + '/mediciones'); await p.waitForTimeout(2500);
  const antes = await p.locator('text=/\\d+\\/\\d+ mmHg/').count();
  await p.getByRole('button', { name: /Añadir/ }).first().click();
  await p.waitForSelector('text=Añadir medición');
  const inputs = p.locator('[class*="z-\\[60\\]"] input');
  await inputs.nth(0).fill('150'); await inputs.nth(1).fill('90');
  await p.locator('[class*="z-\\[60\\]"] input[type=text], [class*="z-\\[60\\]"] textarea').last().fill(MARCA).catch(() => {});
  await p.getByRole('button', { name: 'Guardar', exact: true }).click(); await p.waitForTimeout(1500);
  await p.goto(BASE + '/historial?tab=mediciones'); await p.waitForTimeout(3000);
  c(await p.locator('text=150/90').count() >= 1, 'la medición temporal sale en el Historial (grupo)');
  const fila = p.getByRole('button', { name: /Corregir Tensión 150\/90/ }).first();
  await fila.click(); await p.waitForSelector('text=Corregir medición');
  await p.locator('[class*="z-\\[60\\]"] input').first().fill('155');
  await p.getByRole('button', { name: 'Guardar', exact: true }).click(); await p.waitForTimeout(1500);
  c(await p.locator('text=155/90').count() >= 1, 'corregida en pantalla');
  await p.reload(); await p.waitForTimeout(3000);
  c(await p.locator('text=155/90').count() >= 1, 'corrección persiste tras recargar (Supabase)');
  await p.getByRole('button', { name: /Borrar Tensión 155\/90/ }).first().click();
  await p.getByRole('button', { name: 'Sí, borrar' }).click(); await p.waitForTimeout(1500);
  await p.reload(); await p.waitForTimeout(3000);
  c(await p.locator('text=155/90').count() === 0, 'borrada y no vuelve tras recargar');
  await b.close(); console.log(`${ok} bien, ${fallos} fallos`);
})();
