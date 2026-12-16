// Cortafuegos propio de Matices en Amplify (plan Pro). El gratis no se puede
// ajustar y da 403 a textos legítimos: un mensaje de WhatsApp o un correo con
// «<script>», «../../» o un enlace a una IP se perdería. Este lleva las mismas
// protecciones, menos cuatro reglas que leen el cuerpo del mensaje (solo
// cuentan), y deja pasar a la base lo que firma el servidor.
//   node scripts/aws/firewall.mjs check            revisa las reglas, sin crear nada
//   node scripts/aws/firewall.mjs apply            lo crea o lo pone al día (no lo conecta)
//   node scripts/aws/firewall.mjs test <https://…> comprueba un sitio ya conectado
// Conectarlo: aws amplifygen3 app edit --firewall-web-acl <arn que imprime apply>
// Regresar al gratis: aws amplifygen3 app edit --firewall-web-acl ""
import { execFileSync } from 'node:child_process'

const NAME = 'matices'
const text = value => Buffer.from(value).toString('base64')
const visible = MetricName => ({ SampledRequestsEnabled: true, CloudWatchMetricsEnabled: true, MetricName })
const header = (Name, PositionalConstraint, value) => ({ ByteMatchStatement: {
  FieldToMatch: { SingleHeader: { Name } }, PositionalConstraint, SearchString: text(value), TextTransformations: [{ Priority: 0, Type: 'NONE' }],
} })
const count = (...names) => names.map(Name => ({ Name, ActionToUse: { Count: {} } }))
const managed = (Priority, Name, extra = {}) => ({
  Name, Priority, OverrideAction: { None: {} }, VisibilityConfig: visible(Name),
  Statement: { ManagedRuleGroupStatement: { VendorName: 'AWS', Name: `AWSManagedRules${Name}`, ...extra } },
})
// Lo que el servidor le pide a la base va firmado: si la firma es falsa, la base lo rechaza
const signedToBackend = { AndStatement: { Statements: [
  header('host', 'ENDS_WITH', '.backend.amplify.app'), header('authorization', 'STARTS_WITH', 'AWS4-HMAC-SHA256 '),
] } }
const notSigned = { ScopeDownStatement: { NotStatement: { Statement: signedToBackend } } }

export const RULES = [
  managed(0, 'KnownBadInputsRuleSet', notSigned),
  managed(1, 'AmazonIpReputationList'),
  managed(2, 'CommonRuleSet', {
    ...notSigned,
    RuleActionOverrides: count(
      'SizeRestrictions_BODY', 'NoUserAgent_HEADER',
      // Leen el texto de mensajes, notas y correos: la app no los ejecuta ni los mete en consultas
      'CrossSiteScripting_BODY', 'GenericLFI_BODY', 'GenericRFI_BODY', 'EC2MetaDataSSRF_BODY',
    ),
  }),
  {
    Name: 'SinUserAgent', Priority: 3, Action: { Block: {} }, VisibilityConfig: visible('SinUserAgent'),
    Statement: { NotStatement: { Statement: { SizeConstraintStatement: {
      FieldToMatch: { SingleHeader: { Name: 'user-agent' } }, ComparisonOperator: 'GT', Size: 0, TextTransformations: [{ Priority: 0, Type: 'NONE' }],
    } } } },
  },
]

// CLOUDFRONT siempre vive en us-east-1, aunque la app esté en otra región
const waf = (...args) => JSON.parse(execFileSync('aws', ['wafv2', ...args, '--scope', 'CLOUDFRONT', '--region', 'us-east-1', '--output', 'json', '--cli-binary-format', 'base64'], { encoding: 'utf8' }) || '{}')
const rules = ['--rules', JSON.stringify(RULES)]

async function testSite(site) {
  const risky = {
    'etiqueta HTML': '<script>alert(1)</script>', 'ruta con puntos': '../../etc/passwd', 'enlace a una IP': 'http://192.168.1.20/panel',
    'correo con HTML': '<a href="javascript:void(0)" onclick="x()">Ver</a><img src=x onerror=alert(1)>',
  }
  let bad = 0
  const ask = async (name, url, init, ok) => {
    const res = await fetch(url, { redirect: 'manual', ...init })
    const body = await res.text()
    const blocked = res.status === 403 && /Request blocked/i.test(body)
    if (blocked === ok) bad++
    console.log(`${blocked === ok ? '✖' : '✔'} ${name}: ${res.status}${blocked ? ' (lo detuvo el cortafuegos)' : ''}`)
  }
  for (const [name, value] of Object.entries(risky)) {
    // Sin firma ni sesión: la app contesta que no, pero el texto llegó hasta ella
    const init = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texto: value }) }
    for (const path of ['/api/webhooks/whatsapp', '/api/webhooks/stripe', '/api/email/send']) await ask(`${name} en ${path}`, site + path, init, true)
  }
  await ask('sigue deteniendo un ataque en la dirección', `${site}/?q=${encodeURIComponent('<script>alert(1)</script>')}`, {}, false)
  await ask('sigue deteniendo la búsqueda de secretos', `${site}/.env`, {}, false)
  process.exitCode = bad ? 1 : 0
}

const [action, site] = process.argv.slice(2)
if (action === 'check') console.log(`Reglas válidas: ${RULES.length} reglas, ${waf('check-capacity', ...rules).Capacity} unidades`)
else if (action === 'apply') {
  const same = ['--name', NAME, '--default-action', 'Allow={}', '--visibility-config', JSON.stringify(visible(NAME)), ...rules]
  const found = waf('list-web-acls').WebACLs.find(w => w.Name === NAME)
  if (found) waf('update-web-acl', '--id', found.Id, '--lock-token', found.LockToken, ...same)
  const arn = found?.ARN ?? waf('create-web-acl', ...same).Summary.ARN
  console.log(`${found ? 'Al día' : 'Creado'}: ${arn}`)
} else if (action === 'test' && site) await testSite(new URL(site).origin)
else { console.error('Uso: node scripts/aws/firewall.mjs check | apply | test <https://sitio>'); process.exitCode = 1 }
