import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseChart } from '../src/lib/chart.ts';
import { markSection, moveInRoute, needsImport, placeNotes, prepareInsert, withRoute } from '../src/lib/chartEdit.ts';
import { importChart } from '../src/lib/chartImport.ts';
import { searchLinks, sourceOf } from '../src/lib/chartSources.ts';

// chartStore usa el cliente de src/lib/supabase.ts, que se crea al importarlo: con valores de prueba no pide nada.
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { loadChart, loadChartedSongs, saveChart } = await import('../src/lib/chartStore.ts');

const read = (file) => readFileSync(file, 'utf8');

// ── Buscadores ─────────────────────────────────────────────────────────────

test('los buscadores van en orden, Cifra Club y La Cuerda, por Google y con el sitio fijo', () => {
  const links = searchLinks('Luz de mi camino', 'Los de Prueba & Cía');
  assert.deepEqual(links.map((l) => l.label), ['Buscar en Cifra Club', 'Buscar en La Cuerda']);
  const queries = links.map(({ url }) => {
    const { origin, pathname, searchParams } = new URL(url);
    assert.equal(origin + pathname, 'https://www.google.com/search');
    return searchParams.get('q');
  });
  assert.deepEqual(queries, [
    'site:cifraclub.com Luz de mi camino Los de Prueba & Cía',
    'site:lacuerda.net Luz de mi camino Los de Prueba & Cía',
  ]);
});

test('sin artista busca solo por el título', () => {
  assert.equal(new URL(searchLinks(' Luz ', null)[0].url).searchParams.get('q'), 'site:cifraclub.com Luz');
});

test('el origen sale del enlace, y solo del dominio', () => {
  assert.equal(sourceOf('https://www.cifraclub.com.br/x/y/'), 'cifraclub');
  assert.equal(sourceOf('https://www.cifraclub.com/x/y/'), 'cifraclub');
  assert.equal(sourceOf('https://acordes.lacuerda.net/x/y'), 'lacuerda');
  assert.equal(sourceOf('https://ejemplo.com/cifraclub.com'), 'manual');
  assert.equal(sourceOf('https://nocifraclub.com/'), 'manual');
  assert.equal(sourceOf(''), 'manual');
});

// ── Importar o dejar como está ─────────────────────────────────────────────

const OWN = '{orden: V1 C V1}\n{Verso 1}\n[D]Cuando llega la ma[A]ñana\n{Coro}\n[G]Luz de mi ca[D]mino';

test('nuestro formato no se importa', () => {
  assert.equal(needsImport(OWN), false);
  assert.equal(needsImport(OWN, true), false);
  assert.equal(needsImport('{Coro}\nLa la la\n[G]Luz de mi ca[D]mino'), false);
});

test('acordes sobre la letra, ChordPro y títulos sueltos se importan', () => {
  const over = 'Coro\nG           D\nLuz de mi camino';
  assert.equal(needsImport(over), true);
  assert.equal(needsImport(over, true), true);
  assert.equal(needsImport('{title: Luz}\n{soc}\n[G]Luz de mi ca[D]mino\n{eoc}'), true);
  assert.equal(needsImport('{Coro}\nG           D\nLuz de mi camino'), true);
  assert.equal(needsImport('[G]Luz de mi ca[D]mino\n[A]siempre'), true);
  assert.equal(needsImport('[Coro]\nLuz de mi camino', true), true);
});

test('un pedacito pegado en un texto ya empezado queda tal cual', () => {
  assert.equal(needsImport('mañana', true), false);
  assert.equal(needsImport('[G]Luz de mi ca[D]mino\n[A]siempre', true), false);
  assert.equal(needsImport('Luz de mi camino\nsiempre', true), false);
});

test('lo importado se suma sin recorrido ni título inventado', () => {
  assert.equal(prepareInsert('{orden: C V1 C}\n{Coro}\n[G]Luz\n{Verso}\nSiempre'), '{Coro}\n[G]Luz\n{Verso}\nSiempre');
  assert.equal(prepareInsert('{Canción}\n[G]Luz'), '[G]Luz');
});

// ── Avisos al lado de su renglón ───────────────────────────────────────────

test('los avisos del pegado se ubican en el renglón donde quedó su texto', () => {
  const pasted = 'Capo 2\nCoro\nG   Hx  D\nLuz de mi camino\ne|--3--2--0--|\nB|--0--1--0--|\nsiempre';
  const { body, issues } = importChart(pasted);
  const { placed, loose } = placeNotes(issues, body);
  const lines = body.split('\n');
  for (const note of placed) assert.equal(lines[note.line - 1], note.text);
  assert.ok(placed.some((n) => n.text.includes('Hx')), 'el renglón dudoso quedó como letra y se señala ahí');
  assert.ok(loose.some((n) => n.reason.includes('capo 2')));
  assert.equal(placed.length + loose.length, issues.length);
});

test('un aviso ubicado desaparece cuando se corrige su renglón', () => {
  const note = { line: 9, text: 'G Hx D', reason: 'x' };
  assert.deepEqual(placeNotes([note], '{Coro}\nG Hx D').placed, [{ ...note, line: 2 }]);
  assert.deepEqual(placeNotes([note], '{Coro}\n[G]Luz').placed, []);
});

// ── Recorrido ──────────────────────────────────────────────────────────────

test('el recorrido se escribe en {orden} sin tocar el resto del texto', () => {
  const body = '{Verso 1}\n[D]Luz  \n\n{Coro}\n[G]Siempre\n';
  const changed = withRoute(body, ['V1', 'C', 'V1']);
  assert.equal(changed, `{orden: V1 C V1}\n${body}`);
  assert.deepEqual(parseChart(changed).chart.route, ['V1', 'C', 'V1']);
  assert.equal(withRoute(changed, ['C', 'V1']), `{orden: C V1}\n${body}`);
  // El orden escrito no necesita {orden}.
  assert.equal(withRoute(changed, ['V1', 'C']), body);
});

test('subir y bajar no se salen del recorrido', () => {
  assert.deepEqual(moveInRoute(['V1', 'C', 'F'], 1, -1), ['C', 'V1', 'F']);
  assert.deepEqual(moveInRoute(['V1', 'C', 'F'], 1, 1), ['V1', 'F', 'C']);
  assert.deepEqual(moveInRoute(['V1', 'C'], 0, -1), ['V1', 'C']);
  assert.deepEqual(moveInRoute(['V1', 'C'], 1, 1), ['V1', 'C']);
});

// ── Guardar, con un cliente simulado ───────────────────────────────────────

const SONG = '00000000-0000-4000-8000-000000000001';
const CHART = {
  song_id: SONG, body: OWN, original_key: 'D', source: 'manual', source_url: null, reviewed: true, updated_by: null,
};

/** Imita lo que hace la base: clave única, `version` que sube sola y filtros por igualdad. */
function fakeClient(rows = [], failure = null) {
  const calls = [];
  return {
    rows,
    calls,
    from(table) {
      const filters = [];
      let op = { type: 'select' };
      const matches = () => rows.filter((r) => filters.every(([col, value]) => r[col] === value));
      const run = () => {
        calls.push({ table, ...op, filters });
        if (failure) return { data: null, error: failure };
        if (op.type === 'insert') {
          if (rows.some((r) => r.song_id === op.row.song_id)) return { data: null, error: { code: '23505' } };
          rows.push({ ...op.row, version: 1 });
          return { data: null, error: null };
        }
        const found = matches();
        if (op.type === 'update') for (const r of found) Object.assign(r, op.row, { version: r.version + 1 });
        return { data: found, error: null };
      };
      const query = {
        select: () => query,
        insert: (row) => ((op = { type: 'insert', row }), query),
        update: (row) => ((op = { type: 'update', row }), query),
        eq: (col, value) => (filters.push([col, value]), query),
        maybeSingle: async () => {
          const { data, error } = run();
          return { data: data?.[0] ?? null, error };
        },
        then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
      };
      return query;
    },
  };
}

test('la primera vez agrega los acordes', async () => {
  const client = fakeClient();
  assert.equal(await saveChart(CHART, null, client), 'saved');
  assert.equal(client.rows[0].body, OWN);
  // La versión y la fecha las pone la base.
  assert.ok(!('version' in client.calls[0].row) && !('updated_at' in client.calls[0].row));
});

test('si otro los cargó primero, avisa y no los pisa', async () => {
  const client = fakeClient([{ ...CHART, body: '{Coro}\nde Caro', version: 1 }]);
  assert.equal(await saveChart(CHART, null, client), 'conflict');
  assert.equal(client.rows[0].body, '{Coro}\nde Caro');
});

test('guarda solo sobre la versión que se abrió', async () => {
  const client = fakeClient([{ ...CHART, version: 3 }]);
  assert.equal(await saveChart({ ...CHART, body: '{Coro}\nmío' }, 3, client), 'saved');
  assert.equal(client.rows[0].body, '{Coro}\nmío');
  assert.equal(client.rows[0].version, 4);

  assert.equal(await saveChart({ ...CHART, body: '{Coro}\nviejo' }, 3, client), 'conflict');
  assert.equal(client.rows[0].body, '{Coro}\nmío');
  // «Guardar los míos igual»: sobre la versión que ahora está.
  assert.equal(await saveChart({ ...CHART, body: '{Coro}\nviejo' }, 4, client), 'saved');
});

test('un corte es un error, no un conflicto', async () => {
  const client = fakeClient([], { code: '', message: 'Failed to fetch' });
  assert.equal(await saveChart(CHART, null, client), 'error');
  assert.equal(await saveChart(CHART, 2, client), 'error');
});

test('loadChart distingue «no tiene» de «no se pudo leer»', async () => {
  assert.equal(await loadChart(SONG, fakeClient()), null);
  assert.equal((await loadChart(SONG, fakeClient([{ ...CHART, version: 2 }]))).version, 2);
  await assert.rejects(loadChart(SONG, fakeClient([], { code: 'PGRST205', message: 'no existe la tabla' })));
});

test('si la tabla todavía no existe, las filas no dicen ni una cosa ni la otra', async () => {
  assert.deepEqual(await loadChartedSongs(fakeClient([{ ...CHART }])), new Set([SONG]));
  assert.equal(await loadChartedSongs(fakeClient([], { code: 'PGRST205' })), null);
});

// ── Pantallas ──────────────────────────────────────────────────────────────

test('las filas ofrecen «Tocar» o «Agregar acordes» y siguen abriendo la edición al tocarlas', () => {
  const action = read('src/components/chart/ChartAction.tsx');
  assert.match(action, /'Tocar'/);
  assert.match(action, /'Agregar acordes'/);
  for (const file of ['src/components/service/SongRow.tsx', 'src/components/songs/CatalogRow.tsx']) {
    const row = read(file);
    assert.equal(row.match(/<ChartAction/g)?.length, 2, `${file}: en la fila y en la tabla`);
    assert.match(row, /<button\s+type='button'\s+onClick=\{onEdit\}/);
  }
});

test('las pantallas que ya existían no dependen de la tabla nueva', () => {
  for (const file of ['src/app/service/[id]/page.tsx', 'src/app/canciones/page.tsx']) {
    const page = read(file);
    assert.match(page, /loadChartedSongs\(\)/);
    // Adentro de otra consulta, si falta la tabla fallaría la pantalla entera.
    assert.doesNotMatch(page, /song_charts/);
  }
});

test('el editor pide el tono, avisa antes de pisar y antes de salir', () => {
  const editor = read('src/components/chart/ChartEditor.tsx');
  assert.match(editor, /Elegí el tono original/);
  assert.match(editor, /guardó cambios mientras editabas/);
  assert.match(editor, /Ver los suyos/);
  assert.match(editor, /Guardar los míos igual/);
  assert.match(editor, /useLeaveGuard\(/);
  assert.match(read('src/components/chart/VersionsSheet.tsx'), /Volver a esta/);
});

test('marcar una parte la abre en el renglón del cursor o renombra la que ya empieza ahí', () => {
  const mark = (text, near, name) => {
    const { start, end, text: added } = markSection(text, text.indexOf(near) + 1, name);
    return text.slice(0, start) + added + text.slice(end);
  };
  assert.equal(mark('{Canción}\nuno\ndos\ntres', 'dos', 'Coro'), '{Canción}\nuno\n{Coro}\ndos\ntres');
  assert.equal(mark('{Canción}\nuno\ndos', 'uno', 'Verso'), '{Verso 1}\nuno\ndos');
  assert.equal(mark('{Verso 1}\nuno\n{Coro}\ndos', 'Coro', 'Puente'), '{Verso 1}\nuno\n{Puente}\ndos');
  assert.equal(mark('{Verso 1}\nuno\n{Coro}\ndos\ntres', 'tres', 'Coro'), '{Verso 1}\nuno\n{Coro}\ndos\n{Coro 2}\ntres');
  assert.equal(mark('{Verso 1}\nuno\ndos', 'dos', 'Verso'), '{Verso 1}\nuno\n{Verso 2}\ndos');
  assert.equal(mark('uno', 'uno', 'Intro'), '{Intro}\nuno');
});

test('al marcar una parte, el recorrido la acompaña', () => {
  const text = '{orden: V1 C V2 C}\n{Verso 1}\nuno\n{Coro}\ndos\n{Verso 2}\ntres\ncuatro';
  const mark = (near, name) => {
    const { start, end, text: added } = markSection(text, text.indexOf(near) + 1, name);
    return text.slice(0, start) + added + text.slice(end);
  };
  assert.equal(mark('tres', 'Puente'), text.replace('V2', 'Pu').replace('Verso 2', 'Puente'));
  assert.equal(mark('cuatro', 'Puente'), text.replace('V2', 'V2 Pu').replace('cuatro', '{Puente}\ncuatro'));
  assert.deepEqual(parseChart(mark('dos', 'Final')).chart.route, ['V1', 'F', 'V2', 'F']);
});
