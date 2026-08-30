// Interop test: does the browser-side crypto in app.html speak the same
// wire format as umbra's Node EncryptedChannel (src/p2p/crypto/EncryptedChannel.ts)?
// Desktop side = faithful port of umbra's Node code. Phone side = the exact
// functions shipped in app.html. Run: node test-interop.js
'use strict';

const nodeCrypto = require('crypto');

// ─────────────────────────────────────────────────────────────
// DESKTOP SIDE — faithful port of umbra's EncryptedChannel (Node)
// ─────────────────────────────────────────────────────────────
const PROTOCOL_VERSION = 1;

function generateDesktopKeyPair() {
  const { privateKey, publicKey } = nodeCrypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  return { privateKey, publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
}

function desktopDeriveSharedSecret(ownPrivateKey, peerPublicKeyPem) {
  const peer = nodeCrypto.createPublicKey(peerPublicKeyPem);
  return nodeCrypto.diffieHellman({ privateKey: ownPrivateKey, publicKey: peer });
}

class NodeEncryptedChannel {
  constructor(sharedSecret) {
    this.key = nodeCrypto.createHash('sha256').update(sharedSecret).digest();
  }
  encrypt(payload) {
    const plain = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const iv = nodeCrypto.randomBytes(12);
    const cipher = nodeCrypto.createCipheriv('aes-256-gcm', this.key, iv);
    const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: enc.toString('base64'), v: PROTOCOL_VERSION };
  }
  decrypt(msg) {
    if (msg.v !== PROTOCOL_VERSION) throw new Error('bad version');
    const decipher = nodeCrypto.createDecipheriv('aes-256-gcm', this.key, Buffer.from(msg.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(msg.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(msg.data, 'base64')), decipher.final()]).toString('utf8');
  }
}

// ─────────────────────────────────────────────────────────────
// PHONE SIDE — the exact functions from app.html (browser WebCrypto)
// ─────────────────────────────────────────────────────────────
const subtle = globalThis.crypto.subtle;

function bytesToB64(bytes) {
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    const chunk = bytes.subarray(i, i + CH);
    for (let j = 0; j < chunk.length; j++) bin += String.fromCharCode(chunk[j]);
  }
  return btoa(bin);
}
function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function pemToBuf(pem) {
  const body = pem.replace(/-----BEGIN [^-]+-----/, '').replace(/-----END [^-]+-----/, '').replace(/\s/g, '');
  return b64ToBytes(body);
}
function bufToPem(buf) {
  const b64 = bytesToB64(buf);
  const lines = [];
  for (let i = 0; i < b64.length; i += 64) lines.push(b64.slice(i, i + 64));
  return '-----BEGIN PUBLIC KEY-----\n' + lines.join('\n') + '\n-----END PUBLIC KEY-----';
}

// deriveKey — mirrors app.html (bogus importKey step removed)
function deriveKey(peerSpki) {
  return subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
    .then(function (keys) {
      return subtle.importKey('spki', pemToBuf(peerSpki), { name: 'ECDH', namedCurve: 'P-256' }, false, [])
        .then(function (peerPub) { return { keys, peerPub }; });
    })
    .then(function (ctx) {
      return subtle.deriveBits({ name: 'ECDH', public: ctx.peerPub }, ctx.keys.privateKey, 256)
        .then(function (bits) { return { bits, pub: ctx.keys.publicKey }; });
    })
    .then(function (ctx) {
      return subtle.digest('SHA-256', ctx.bits).then(function (hash) {
        return subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']).then(function (k) {
          return { key: k, pubSpki: ctx.pub };
        });
      });
    })
    .then(function (r) {
      return subtle.exportKey('spki', r.pubSpki).then(function (spki) {
        return { key: r.key, pubPem: bufToPem(new Uint8Array(spki)) };
      });
    });
}

function encText(aesKey, text) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(text);
  return subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, data).then(function (combined) {
    const c = new Uint8Array(combined);
    return { iv: bytesToB64(iv), tag: bytesToB64(c.subarray(c.length - 16)), data: bytesToB64(c.subarray(0, c.length - 16)), v: 1 };
  });
}

function decMsg(aesKey, enc) {
  const iv = b64ToBytes(enc.iv);
  const tag = b64ToBytes(enc.tag);
  const data = b64ToBytes(enc.data);
  const combined = new Uint8Array(data.length + 16);
  combined.set(data, 0);
  combined.set(tag, data.length);
  return subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, combined).then(function (pt) {
    return JSON.parse(new TextDecoder().decode(pt));
  });
}

// ─────────────────────────────────────────────────────────────
// FULL HANDSHAKE SIMULATION
// ─────────────────────────────────────────────────────────────
(async function main() {
  const failures = [];
  function check(name, cond, extra) {
    console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  (' + extra + ')' : ''));
    if (!cond) failures.push(name);
  }

  // 1. Desktop generates its keypair + pairing payload (PairingManager)
  const desktop = generateDesktopKeyPair();
  const payload = {
    sessionId: 'test-session',
    host: '192.168.1.5',
    port: 9444,
    publicKeyPem: desktop.publicKeyPem,
    expiresAt: Date.now() + 300000,
    deviceId: 'umbra-test'
  };

  // 2. Phone derives its key from the payload (app.html deriveKey)
  const phone = await deriveKey(payload.publicKeyPem);

  // 3. Desktop completes pairing with the phone's public key
  const shared = desktopDeriveSharedSecret(desktop.privateKey, phone.pubPem);
  const desktopChannel = new NodeEncryptedChannel(shared);

  // 4. Round trip A: phone → desktop (phone encrypts, Node decrypts)
  const cmdPlain = JSON.stringify({ t: 'cmd', action: 'status', params: {}, reqId: 'r1' });
  const fromPhone = await encText(phone.key, cmdPlain);
  const desktopSaw = desktopChannel.decrypt(fromPhone);
  check('phone→desktop encrypted command decrypts on umbra Node side', desktopSaw === cmdPlain, desktopSaw);

  // 5. Round trip B: desktop → phone (Node encrypts, phone decrypts)
  const resultPlain = JSON.stringify({ t: 'result', reqId: 'r1', ok: true, result: '{"active":true}' });
  const fromDesktop = desktopChannel.encrypt(resultPlain);
  const phoneSaw = await decMsg(phone.key, fromDesktop);
  check('desktop→phone encrypted result decrypts on browser side', JSON.stringify(phoneSaw) === resultPlain, JSON.stringify(phoneSaw));

  // 6. Known-answer: a Node channel built purely from SHA-256(shared secret)
  //    must decrypt the phone's ciphertext — proves identical keys.
  // NodeEncryptedChannel already hashes the secret (SHA-256), exactly like
  // the phone side — so feed it the raw shared secret.
  const knownAnswerChannel = new NodeEncryptedChannel(shared);
  const kaPlain = JSON.stringify({ t: 'ping' });
  const kaCipher = await encText(phone.key, kaPlain);
  const kaDecrypted = knownAnswerChannel.decrypt(kaCipher);
  check('both sides derive the same AES-256-GCM key (SHA-256 of ECDH secret)', kaDecrypted === kaPlain, kaDecrypted);

  // 7. Tamper detection: a flipped byte in ciphertext must fail decryption
  const tampered = Object.assign({}, fromPhone);
  const bytes = b64ToBytes(tampered.data);
  bytes[0] ^= 0xff;
  tampered.data = bytesToB64(bytes);
  let rejected = false;
  try {
    desktopChannel.decrypt(tampered);
  } catch (e) { rejected = true; }
  check('tampered ciphertext is rejected (GCM auth)', rejected);

  console.log(failures.length ? '\n' + failures.length + ' FAILURE(S)' : '\nAll interop checks passed — app.html is wire-compatible with umbra.');
  process.exit(failures.length ? 1 : 0);
})().catch(function (e) {
  console.error('FATAL', e);
  process.exit(2);
});
