// Almacén de archivos de un ambiente de Amplify: crea el bucket privado (o lo
// deja como debe estar) y lo conecta. Se puede repetir.
//   node scripts/aws/files.mjs <preview|production> <https://sitio> [https://otro-sitio…]
// Los sitios son los que pueden subir archivos desde el navegador.
import { execFileSync } from 'node:child_process'
import {
  CreateBucketCommand, HeadBucketCommand, PutBucketCorsCommand, PutBucketLifecycleConfigurationCommand,
  PutBucketPolicyCommand, PutBucketVersioningCommand, PutPublicAccessBlockCommand, S3Client,
} from '@aws-sdk/client-s3'

const [env, ...sites] = process.argv.slice(2)
const region = process.env.AWS_REGION
if (!['preview', 'production'].includes(env) || !sites.length || !sites.every(s => new URL(s).origin === s) || !region) {
  console.error('Uso: AWS_PROFILE=… AWS_REGION=… node scripts/aws/files.mjs <preview|production> <https://sitio> […]')
  process.exit(1)
}
const Bucket = `matices-archivos-${env}`
const s3 = new S3Client({ region })
const exists = await s3.send(new HeadBucketCommand({ Bucket })).then(() => true, e => { if (e.$metadata?.httpStatusCode === 404) return false; throw e })
if (!exists) await s3.send(new CreateBucketCommand({ Bucket, CreateBucketConfiguration: { LocationConstraint: region } }))

// Nada público y solo por HTTPS
await s3.send(new PutPublicAccessBlockCommand({ Bucket, PublicAccessBlockConfiguration: { BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true } }))
await s3.send(new PutBucketPolicyCommand({ Bucket, Policy: JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Sid: 'SoloHTTPS', Effect: 'Deny', Principal: '*', Action: 's3:*', Resource: [`arn:aws:s3:::${Bucket}`, `arn:aws:s3:::${Bucket}/*`], Condition: { Bool: { 'aws:SecureTransport': 'false' } } }],
}) }))
// Lo borrado o reemplazado por error se puede recuperar durante 30 días
await s3.send(new PutBucketVersioningCommand({ Bucket, VersioningConfiguration: { Status: 'Enabled' } }))
await s3.send(new PutBucketLifecycleConfigurationCommand({ Bucket, LifecycleConfiguration: { Rules: [
  // Adjuntos de paso de Correo: un respaldo de la limpieza diaria de la app
  { ID: 'correo-de-paso', Status: 'Enabled', Filter: { Prefix: 'mail-files/' }, Expiration: { Days: 2 }, NoncurrentVersionExpiration: { NoncurrentDays: 1 } },
  { ID: 'versiones-viejas', Status: 'Enabled', Filter: { Prefix: '' }, NoncurrentVersionExpiration: { NoncurrentDays: 30 }, AbortIncompleteMultipartUpload: { DaysAfterInitiation: 1 } },
] } }))
await s3.send(new PutBucketCorsCommand({ Bucket, CORSConfiguration: { CORSRules: [
  { AllowedOrigins: sites, AllowedMethods: ['PUT'], AllowedHeaders: ['content-type', 'if-none-match'], MaxAgeSeconds: 3600 },
] } }))
console.log(`${Bucket}: ${exists ? 'revisado' : 'creado'} en ${region}; sube desde ${sites.join(', ')}`)

const cli = (...args) => execFileSync('aws', ['amplifygen3', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const name = `archivos-${env}`
let connected = false
try { connected = cli('integration', 'get', '--name', name).includes(env) } catch { /* aún no existe */ }
if (connected) console.log(`${name}: ya estaba conectado a ${env}`)
else { cli('integration', 'connect', 's3', '--name', name, '--id', Bucket, '--env', env); console.log(`${name}: conectado a ${env} (vale desde la siguiente publicación)`) }
