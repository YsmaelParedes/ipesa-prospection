require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { blockedPushHelp } = require('../lib/pushHelp.ts')

const SAFARI_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
const CHROME_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'

const device = (ua, more = {}) => ({ ua, platform: 'MacIntel', maxTouchPoints: 0, standalone: false, host: 'www.matices.app', ...more })
const text = help => help.steps.join(' ')

test('Mac con la app de Safari en el Dock: Privacidad de la app y Configuración del Sistema', () => {
  const help = blockedPushHelp(device(SAFARI_MAC, { standalone: true }))
  assert.match(text(help), /Matices › Configuración › Privacidad/)
  assert.match(text(help), /Configuración del Sistema › Notificaciones/)
  assert.match(text(help), /Cmd \+ Q/)
  assert.match(help.extra, /Compartir › Agregar al Dock/)
})

test('Mac en Safari (navegador): Safari › Configuración › Sitios web, con el dominio', () => {
  const help = blockedPushHelp(device(SAFARI_MAC))
  assert.match(text(help), /Safari › Configuración › Sitios web/)
  assert.match(text(help), /www\.matices\.app/)
  assert.equal(help.extra, undefined)
})

test('Chrome en Mac: el ícono junto a la dirección; instalada: Información de la app', () => {
  assert.match(text(blockedPushHelp(device(CHROME_MAC))), /izquierda de la dirección/)
  assert.match(text(blockedPushHelp(device(CHROME_MAC, { standalone: true }))), /Información de la app/)
})

test('iPhone y iPad (que se presenta como Mac) van a Ajustes › Notificaciones › Matices', () => {
  assert.match(text(blockedPushHelp(device(IPHONE, { platform: 'iPhone', maxTouchPoints: 5, standalone: true }))), /Notificaciones › Matices/)
  assert.match(text(blockedPushHelp(device(SAFARI_MAC, { maxTouchPoints: 5, standalone: true }))), /Notificaciones › Matices/)
})

test('Android con la app instalada: Información de la app', () => {
  const help = blockedPushHelp(device(CHROME_ANDROID, { platform: 'Linux armv8l', maxTouchPoints: 5, standalone: true }))
  assert.match(text(help), /Mantén presionado el ícono/)
})
