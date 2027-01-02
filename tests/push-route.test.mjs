import assert from 'node:assert/strict';
import { createECDH, createPublicKey, hkdfSync, createDecipheriv, randomBytes, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import test from 'node:test';
import { WebPushError, generateVAPIDKeys, sendNotification, setVapidDetails } from 'web-push';

const route = ['src/app/api/push/route.ts', 'src/lib/pushSend.ts'].map((file) => readFileSync(file, 'utf8')).join('\n');

// ── Lectura de fuente ──────────────────────────────────────────────────────

test('route.ts no importa web-push por default', () => {
  assert.doesNotMatch(route, /import\s+\w+\s+from\s+['"]web-push['"]/);
  assert.doesNotMatch(route, /import\s+\*\s+as\s+\w+\s+from\s+['"]web-push['"]/);
  assert.doesNotMatch(route, /webpush\./);
});

test('route.ts usa setVapidDetails y sendNotification con nombre', () => {
  assert.match(route, /import\s*\{[^}]*\bsetVapidDetails\b[^}]*\}\s*from\s*['"]web-push['"]/);
  assert.match(route, /import\s*\{[^}]*\bsendNotification\b[^}]*\}\s*from\s*['"]web-push['"]/);
  assert.match(route, /^setVapidDetails\(/m);
  assert.match(route, /await sendNotification\(/);
});

test('route.ts conserva la limpieza de suscripciones vencidas por 410/404', () => {
  assert.match(route, /'statusCode' in err/);
  assert.match(route, /statusCode === 410 \|\| statusCode === 404/);
  assert.match(route, /toDelete\.push\(sub\.endpoint\)/);
  assert.match(route, /from\('push_subscriptions'\)\.delete\(\)\.in\('endpoint', toDelete\)/);
});

// ── Envío real contra un servicio de push local ────────────────────────────

// web-push 4 siempre usa https.request. Este agente es un https.Agent (lo que
// pide la opción `agent`), pero abre una conexión TCP sin TLS, así el test
// puede usar un servidor HTTP local sin certificados.
class PlainAgent extends https.Agent {
  createConnection(options) {
    return net.connect({ host: options.host, port: options.port });
  }
}

function startPushService(status) {
  const received = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      received.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      res.writeHead(status);
      res.end(status >= 400 ? 'gone' : '');
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, received, endpoint: `http://127.0.0.1:${port}/push/abc123` });
    });
  });
}

function fakeSubscription(endpoint) {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return {
    ecdh,
    auth,
    subscription: {
      endpoint,
      keys: {
        p256dh: ecdh.getPublicKey().toString('base64url'),
        auth: auth.toString('base64url'),
      },
    },
  };
}

// Descifra un cuerpo aes128gcm (RFC 8188 + RFC 8291) con la clave privada del
// "navegador". Si el payload vuelve igual, el cifrado es el de Web Push.
function decryptAes128gcm(body, ecdh, auth) {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const asPublic = body.subarray(21, 21 + idlen);
  const ciphertext = body.subarray(21 + idlen);

  const secret = ecdh.computeSecret(asPublic);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), asPublic]);
  const ikm = Buffer.from(hkdfSync('sha256', secret, auth, keyInfo, 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));

  const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(ciphertext.subarray(-16));
  const padded = Buffer.concat([decipher.update(ciphertext.subarray(0, -16)), decipher.final()]);
  let end = padded.length - 1;
  while (end >= 0 && padded[end] === 0) end--;
  assert.equal(padded[end], 2, 'el último registro termina con el delimitador 0x02');
  return padded.subarray(0, end).toString('utf8');
}

function verifyVapidHeader(authorization, vapidKeys, endpoint) {
  const match = /^vapid t=([^,]+), k=(.+)$/.exec(authorization);
  assert.ok(match, `Authorization con formato VAPID: ${authorization}`);
  const [, jwt, k] = match;
  assert.equal(k, vapidKeys.publicKey);

  const [headerB64, claimsB64, signatureB64] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(headerB64, 'base64url')), { typ: 'JWT', alg: 'ES256' });
  const claims = JSON.parse(Buffer.from(claimsB64, 'base64url'));
  assert.equal(claims.aud, new URL(endpoint).origin);
  assert.equal(claims.sub, 'mailto:equipo@example.com');
  assert.ok(claims.exp > Date.now() / 1000);

  const raw = Buffer.from(vapidKeys.publicKey, 'base64url');
  const publicKey = createPublicKey({
    format: 'jwk',
    key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33, 65).toString('base64url') },
  });
  const signed = verify(
    'sha256',
    Buffer.from(`${headerB64}.${claimsB64}`),
    { key: publicKey, dsaEncoding: 'ieee-p1363' },
    Buffer.from(signatureB64, 'base64url')
  );
  assert.ok(signed, 'la firma del JWT corresponde a la clave VAPID');
}

const vapidKeys = generateVAPIDKeys();
setVapidDetails('mailto:equipo@example.com', vapidKeys.publicKey, vapidKeys.privateKey);

test('sendNotification envía el aviso cifrado (aes128gcm) con Authorization VAPID', async () => {
  const { server, received, endpoint } = await startPushService(201);
  try {
    const { subscription, ecdh, auth } = fakeSubscription(endpoint);
    const payload = JSON.stringify({ title: 'Domingo — Reunión', body: 'Misael agregó "Grande es tu fidelidad"', url: '/home' });

    const result = await sendNotification(subscription, payload, { agent: new PlainAgent() });

    assert.equal(result.statusCode, 201);
    assert.equal(received.length, 1);
    const [req] = received;
    assert.equal(req.method, 'POST');
    assert.equal(req.url, '/push/abc123');
    assert.equal(req.headers['content-encoding'], 'aes128gcm');
    assert.equal(req.headers['content-type'], 'application/octet-stream');
    assert.ok(Number(req.headers.ttl) > 0);
    assert.notEqual(req.body.toString('utf8'), payload, 'el cuerpo no viaja en claro');
    assert.equal(decryptAes128gcm(req.body, ecdh, auth), payload);
    verifyVapidHeader(req.headers.authorization, vapidKeys, endpoint);
  } finally {
    server.close();
  }
});

for (const status of [410, 404]) {
  test(`si el servicio responde ${status}, el error trae el statusCode que route.ts usa para borrar`, async () => {
    const { server, endpoint } = await startPushService(status);
    try {
      const { subscription } = fakeSubscription(endpoint);
      await assert.rejects(
        sendNotification(subscription, 'hola', { agent: new PlainAgent() }),
        (err) => {
          assert.ok(err instanceof WebPushError);
          assert.ok(err && typeof err === 'object' && 'statusCode' in err);
          assert.equal(err.statusCode, status);
          assert.equal(err.endpoint, endpoint);
          return true;
        }
      );
    } finally {
      server.close();
    }
  });
}
