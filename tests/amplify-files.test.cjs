// Archivos en Amazon S3 (MATICES_DB=amplify) con la forma de Supabase Storage.
// Sin red: se revisa lo que se le pide a S3 y cómo quedan las direcciones.
require('./register-typescript.cjs')
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { S3Client } = require('@aws-sdk/client-s3')

Object.assign(process.env, {
  MATICES_DB: 'amplify', BUCKET_NAME: 'almacen', BUCKET_REGION: 'us-east-2', NEXT_PUBLIC_SITE_URL: 'https://sitio.example/',
  AWS_ACCESS_KEY_ID: 'AKIAEJEMPLO', AWS_SECRET_ACCESS_KEY: 'de-ejemplo',
})
const { amplifyFiles } = require('../lib/amplifyFiles.ts')

let sent, answer
S3Client.prototype.send = async command => {
  sent.push({ name: command.constructor.name, ...command.input })
  return answer(command)
}
beforeEach(() => { sent = []; answer = () => ({}) })

test('cada carpeta de siempre es el primer tramo de la ruta y no se puede salir de ella', async () => {
  const files = amplifyFiles('quote-files')
  assert.deepEqual(await files.upload('t/a.pdf', Buffer.from('x'), { contentType: 'application/pdf' }), { data: { path: 't/a.pdf' }, error: null })
  assert.equal(sent[0].Key, 'quote-files/t/a.pdf')
  assert.equal(sent[0].IfNoneMatch, '*')  // sin upsert no reemplaza, como Supabase
  for (const bad of ['../mail-files/x', '/x', '', 'a/../../b']) assert.ok((await files.download(bad)).error, bad)
  assert.equal(sent.length, 1)
})

test('subir desde el navegador: solo ese peso y tipo, y una sola vez', async () => {
  const { data, error } = await amplifyFiles('quote-files').createUploadTarget('t/a.pdf', { size: 123, mime: 'application/pdf' })
  assert.equal(error, null)
  const url = new URL(data.signedUrl)
  assert.equal(url.origin, 'https://almacen.s3.us-east-2.amazonaws.com')
  assert.equal(url.searchParams.get('X-Amz-SignedHeaders'), 'content-length;content-type;host;if-none-match')
  assert.ok(![...url.searchParams.keys()].some(k => /checksum/i.test(k)))
  assert.deepEqual(data.headers, { 'If-None-Match': '*' })
})

test('listar junta archivos y carpetas, por páginas, y respeta el límite', async () => {
  const at = new Date('2026-12-01T00:00:00Z')
  answer = c => c.input.ContinuationToken
    ? { Contents: [{ Key: 'mail-files/b.txt', LastModified: at }] }
    : { CommonPrefixes: [{ Prefix: 'mail-files/uno/' }], Contents: [{ Key: 'mail-files/a.txt', LastModified: at }], NextContinuationToken: 'sigue' }
  const { data } = await amplifyFiles('mail-files').list('', { limit: 10 })
  assert.deepEqual(data.map(f => [f.name, f.created_at]), [['uno', null], ['a.txt', at.toISOString()], ['b.txt', at.toISOString()]])
})

test('si S3 no borra un archivo, se reporta; y un archivo que no existe no da dirección', async () => {
  answer = () => ({ Errors: [{ Key: 'quote-files/x', Message: 'no' }] })
  assert.match((await amplifyFiles('quote-files').remove(['x'])).error.message, /no/)
  answer = () => { throw Object.assign(new Error('no está'), { name: 'NotFound' }) }
  assert.equal((await amplifyFiles('quote-files').createSignedUrl('x', 60)).data, null)
})

test('los archivos públicos los entrega el propio sitio', () => {
  assert.equal(amplifyFiles('store-assets').getPublicUrl('t/logo.png').data.publicUrl, 'https://sitio.example/archivos/store-assets/t/logo.png')
})
