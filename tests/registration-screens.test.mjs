import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { GUIDES, TITLES, isOldIOS, nextText, pushSituation } from '../src/lib/registrationText.ts';

const read = (file) => readFileSync(file, 'utf8');
const list = read('src/components/registration/StepList.tsx');
const push = read('src/components/registration/PushStep.tsx');
const card = read('src/components/registration/PendingCard.tsx');
const perfil = read('src/app/perfil/page.tsx');
const home = read('src/app/home/page.tsx');

const situation = (over = {}) => pushSituation({ permission: 'default', active: false, elsewhere: false, installState: 'unavailable', oldIOS: false, ...over });

test('los avisos, según el celular', () => {
  assert.equal(situation({ permission: 'unknown' }), 'loading');
  assert.equal(situation({ permission: 'unsupported', installState: 'ios' }), 'install-ios');
  assert.equal(situation({ permission: 'unsupported', installState: 'ios', oldIOS: true }), 'old-ios');
  assert.equal(situation({ permission: 'unsupported' }), 'unsupported');
  assert.equal(situation({ permission: 'denied' }), 'blocked');
  assert.equal(situation(), 'ready');
  assert.equal(situation({ permission: 'granted' }), 'ready');
  assert.equal(situation({ permission: 'granted', elsewhere: true }), 'elsewhere');
  assert.equal(situation({ permission: 'granted', active: true }), 'confirm');
});

test('un iPhone anterior a iOS 16.4 no recibe avisos', () => {
  const ua = (version) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${version} like Mac OS X) AppleWebKit/605.1.15`;
  for (const old of ['15_7', '16_3_1']) assert.equal(isOldIOS(ua(old)), true, old);
  for (const fine of ['16_4', '17_0', '18_6']) assert.equal(isOldIOS(ua(fine)), false, fine);
  assert.equal(isOldIOS('Mozilla/5.0 (Linux; Android 13; 2209116AG)'), false);
});

test('cada instructivo tiene de 3 a 5 pasos y nombra botones que existen', () => {
  const code = [
    push, list, perfil,
    read('src/components/sing/MeasureVoice.tsx'), read('src/components/sing/FindKey.tsx'), read('src/components/sing/SaveMelody.tsx'),
  ].join('\n');
  for (const [id, lines] of Object.entries(GUIDES)) {
    assert.ok(TITLES[id], id);
    assert.ok(lines.length >= 3 && lines.length <= 5, id);
    for (const [, name] of lines.join(' ').matchAll(/«([^»]+)»/g)) {
      if (name === 'Permitir') continue; // lo pone el celular
      assert.ok(code.includes(name), `${id}: no existe «${name}»`);
    }
  }
});

test('la tarjeta de Inicio nombra lo primero que falta', () => {
  const step = (id, done, more = {}) => ({ id, done, ...more });
  assert.equal(nextText([step('avisos', true), step('voz', false), step('canciones', false)]), 'Te falta: tu registro vocal');
  assert.equal(nextText([step('avisos', false, { lapsed: true })]), 'Dejaron de llegarte los avisos');
  assert.equal(nextText([step('avisos', true)]), null);
});

test('la lista va arriba de todo en Perfil, y la tarjeta antes de la semana en Inicio', () => {
  assert.ok(perfil.indexOf('<StepList') > 0 && perfil.indexOf('<StepList') < perfil.indexOf('{/* Identidad */}'));
  assert.ok(home.indexOf('<PendingCard') > 0 && home.indexOf('<PendingCard') < home.indexOf("aria-labelledby='semana-titulo'"));
  assert.match(card, /href='\/perfil'/);
  assert.match(card, /if \(!next\) return null;/);
});

test('sin datos se dice y se puede reintentar; no se inventa nada', () => {
  assert.match(list, /No pudimos cargar lo que te falta/);
  assert.match(list, /Reintentar/);
});

test('quien abre el aviso de prueba encuentra la pregunta, aunque sea otra ventana', () => {
  assert.match(push, /get\('aviso'\) === 'prueba'/);
  for (const text of ['Sí, me llegó', 'No me llegó', 'Mandar otro']) assert.ok(push.includes(text), text);
  assert.doesNotMatch(push, /requestPermission/);
});

test('al volver de los ajustes del celular se mira todo de nuevo: el permiso, el perfil y lo que falta', () => {
  const hook = read('src/hooks/usePushSubscription.ts');
  assert.match(hook, /addEventListener\('visibilitychange'/);
  assert.match(hook, /\}, \[profileId, checks\]\);/);
  assert.match(read('src/hooks/useRegistration.ts'), /visibilityState === 'visible'\) window\.dispatchEvent\(new Event\(PROFILE_UPDATED_EVENT\)\)/);
});

test('reactivar borra la confirmación vieja, y «Mi voz» no tapa lo que se midió desde la lista', () => {
  assert.match(push, /if \(profile\.push_confirmed_at\) await unconfirmPush\(profile\.id\)/);
  assert.match(read('src/hooks/useVoiceRange.ts'), /changed\?\.of === profile \? changed\.range : rangeOf\(profile\)/);
});
