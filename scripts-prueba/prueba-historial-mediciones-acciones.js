// Prueba de Corregir/Borrar mediciones en el Historial y de los textos de imprimir (28-dic-2026, sin grupo).
// Uso: node prueba-historial-mediciones-acciones.js [base]
const { chromium } = require('C:/Users/fcorg/Desktop/APP con Claude Code/Adsense/node_modules/playwright');
const BASE = process.argv[2] || 'http://localhost:3157';
const OUT = process.env.OUT || 'C:/Users/fcorg/AppData/Local/Temp/claude/s/431133403464/scratchpad/capturas';
require('fs').mkdirSync(OUT, { recursive: true });
const pad = (n) => String(n).padStart(2, '0');
const f = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoy = f(new Date()), ayer = f(new Date(Date.now() - 864e5));
let ok = 0, fallos = 0;
const c = (cond, msg) => { if (cond) ok++; else { fallos++; console.log('  ✗', msg); } };
(async () => {
  const browser = await chromium.launch();
  for (const ancho of [320, 360, 412]) {
    console.log(`\n=== ${ancho} px ===`);
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 740 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(({ hoy, ayer }) => {
      if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
      localStorage.clear(); localStorage.setItem('mgl_cookie_consent','denied');
      localStorage.setItem('cf_perfil', JSON.stringify({ nombre: 'Carmen' }));
      localStorage.setItem('cf_historial_vista', 'lista');
      localStorage.setItem('cf_mediciones', JSON.stringify([
        { id: 'a', tipo: 'tension', valor: 130, valor2: 80, persona: 'Carmen', fecha: hoy, hora: '09:00', notas: 'En reposo, después de comer algo largo para ver si salta de línea', registradaPor: '' },
        { id: 'b', tipo: 'glucosa', valor: 110, valor2: null, persona: 'Carmen', fecha: ayer, hora: '10:00', notas: '', registradaPor: '' }]));
    }, { hoy, ayer });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => { fallos++; console.log('  ✗ error JS', e.message); });
    await p.goto(BASE + '/historial?tab=mediciones'); await p.waitForTimeout(1500);
    const sinDesborde = async (m) => c(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'desborde horizontal ' + m);
    await sinDesborde('lista');
    // atajo y Calendario caben
    const cab = await p.evaluate(() => { const bs = [...document.querySelectorAll('button')]; const a = bs.find(b => /Ir a imprimir/.test(b.textContent)); const cal = bs.find(b => b.textContent.trim() === 'Calendario'); const r = (e) => e && e.getBoundingClientRect(); return { a: r(a), cal: r(cal) }; });
    c(cab.a && cab.a.right <= ancho && cab.a.height >= 44, 'atajo dentro de pantalla y ≥44px');
    c(cab.cal && cab.cal.width >= 60 && cab.cal.right <= (cab.a?.left ?? ancho) + 1, `Calendario cabe (ancho ${cab.cal && Math.round(cab.cal.width)})`);
    c(!(await p.locator('text=Resumen de todo en una hoja').count() === 0), 'texto bajo informe');
    c(await p.locator('text=Solo lo que ves en esta pestaña').count() === 1, 'texto bajo imprimir');
    // botones de cada fila ≥44 px
    const alt = await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /Corregir|Borrar/.test(b.textContent)).map(b => [Math.round(b.getBoundingClientRect().height), b.getBoundingClientRect().right <= innerWidth]));
    c(alt.length === 4 && alt.every(([h, d]) => h >= 44 && d), 'botones Corregir/Borrar ≥44px y visibles: ' + JSON.stringify(alt));
    await p.screenshot({ path: `${OUT}/lista-${ancho}.png` });
    // Corregir
    await p.getByRole('button', { name: /Corregir Tensión/ }).click();
    await p.waitForSelector('text=Corregir medición');
    await p.locator('input').filter({ hasNot: p.locator('x') }).evaluateAll((l) => l.length);
    await p.locator('[class*="z-\[60\]"] input').first().fill('141');
    await p.getByRole('button', { name: 'Guardar', exact: true }).click();
    await p.waitForTimeout(600);
    c(await p.locator('text=Corregir medición').count() === 0, 'modal se cierra al guardar');
    c(await p.evaluate(() => JSON.parse(localStorage.cf_mediciones).find(m => m.id === 'a').valor === 141), 'valor guardado');
    c(await p.evaluate(() => JSON.parse(localStorage.cf_mediciones).length === 2), 'no se duplica');
    // Borrar: No y luego Sí
    await p.getByRole('button', { name: /Borrar Azúcar/ }).click();
    c(await p.locator('text=¿Borrar esta medición?').count() === 1, 'pide confirmación');
    await p.getByRole('button', { name: 'No', exact: true }).click();
    c(await p.evaluate(() => JSON.parse(localStorage.cf_mediciones).length === 2), 'No no borra');
    await p.getByRole('button', { name: /Borrar Azúcar/ }).click();
    await p.getByRole('button', { name: 'Sí, borrar' }).click(); await p.waitForTimeout(400);
    c(await p.evaluate(() => JSON.parse(localStorage.cf_mediciones).map(m => m.id).join() === 'a'), 'Sí borra solo esa');
    // Calendario → panel del día
    await p.getByRole('button', { name: 'Calendario', exact: true }).click(); await p.waitForTimeout(500);
    await p.locator('button[aria-label*="Tensión"], button[aria-label*="medici"]').first().click({ timeout: 3000 }).catch(async () => {
      await p.locator(`button:has-text("${Number(hoy.slice(8))}")`).first().click();
    });
    await p.waitForSelector('[data-panel-dia]', { timeout: 3000 }).catch(() => {});
    c(await p.locator('[data-panel-dia] >> text=Corregir').count() >= 1, 'panel del día con Corregir');
    await sinDesborde('panel');
    await p.screenshot({ path: `${OUT}/panel-${ancho}.png` });
    await p.locator('[data-panel-dia]').getByRole('button', { name: /Corregir/ }).first().click();
    c(await p.locator('text=Corregir medición').count() === 1, 'panel abre el formulario');
    await p.getByRole('button', { name: 'Cancelar' }).click();
    // Impresión: sin botones
    await p.emulateMedia({ media: 'print' });
    c(await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /Corregir|Borrar/.test(b.textContent)).every(b => getComputedStyle(b.closest('.print\\:hidden') || b).display === 'none')), 'botones ocultos al imprimir');
    await ctx.close();
  }
  await browser.close();
  console.log(`\n${ok} bien, ${fallos} fallos`);
})();
