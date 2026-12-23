/**
 * Datos inventados del video del hero y las respuestas de /api que la app
 * espera (las formas son las de cada route.ts). Una sola historia: Ferretería
 * Arce pasa de pendiente a venta en un martes de Pinturas del Valle, la tienda
 * de ejemplo del sitio. `world()` guarda el estado: al registrar algo en la app,
 * las siguientes respuestas ya lo traen.
 */
export const TODAY = '2026-12-15'
/** La hora de la tienda (UTC−6) a la que ocurre cada escena. */
export const at = (hhmm, day = TODAY) => `${day}T${hhmm}:00-06:00`
const iso = (hhmm, day = TODAY) => new Date(at(hhmm, day)).toISOString()

const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const TEAM = [
  { id: uuid(901), name: 'Valeria Soto', role: 'admin' },
  { id: uuid(902), name: 'Karen Ruiz', role: 'employee' },
  { id: uuid(903), name: 'Luis Herrera', role: 'employee' },
  { id: uuid(904), name: 'Diego Mora', role: 'employee' },
]
const [VALERIA, KAREN, LUIS, DIEGO] = TEAM
export const ARCE = uuid(1)
export const ARCE_PHONE = '2225550117'
const ARCE_AMOUNT = 17005

const MODULES = { whatsapp: true, campaigns: true, formulas: false }
const ME = {
  user: { id: VALERIA.id, email: 'valeria@example.com', name: VALERIA.name },
  store: {
    id: uuid(900), slug: 'pinturas-del-valle', name: 'Pinturas del Valle', phone: '222 555 0142', email: null, address: null, city: 'Puebla', state: 'Puebla',
    logoUrl: null, status: 'active', timezone: 'America/Mexico_City', plan: 'cubeta', planLabel: 'Cubeta', maxUsers: 10, allowAdmins: true,
    limits: { contacts: null, products: null }, salesTeam: true, reports: true, mail: { enabled: false, providers: [] }, locks: [],
    planIncludesWhatsApp: true, whatsappSignup: true, subscription: null, billingPortal: false, paidUntil: null, trialEndsAt: null, trialEndedAt: null,
    access: 'full', modules: MODULES, onboardingCompleted: true, whatsappRequestedAt: null,
  },
  role: 'admin', isAdmin: true, litroBlocked: false,
  stores: [{ id: uuid(900), name: 'Pinturas del Valle', role: 'admin', logoUrl: null }],
}

/* ── Clientes ── */
const contact = (id, name, person, segment, zone, owner, status, extra = {}) => ({
  id, name: person ?? name, company: person ? name : null, phone: `22255501${String(Number(id.slice(-3))).padStart(2, '0')}`, email: null, address: null, postal_code: null, colonia: null,
  zone, segment, acquisition_channel: 'Recomendación', wa_opt_out: false, line_type: 'whatsapp', owner_id: owner.id, owner_name: owner.name,
  commercial_status: status, next_action: null, next_action_at: null, last_activity_at: iso('11:00', '2026-12-11'), last_result: 'contactado', last_note: null,
  no_answer_streak: 0, priority: 'media', potential_monthly: null, origin: null, created_at: iso('10:00', '2026-09-02'), updated_at: iso('10:00', '2026-12-11'), ...extra,
})
const CONTACTS = () => [
  contact(ARCE, 'Ferretería Arce', 'Roberto Arce', 'Ferretería', 'Centro', VALERIA, 'cotizacion', {
    phone: ARCE_PHONE, address: 'Av. Reforma 1420', colonia: 'Centro', postal_code: '72000', acquisition_channel: 'Visita en tienda',
    next_action: 'Confirmar la cotización', next_action_at: TODAY, last_activity_at: iso('12:10', '2026-12-12'), last_result: 'cotizacion', last_note: '12 cubetas de vinílica blanca 19 L',
  }),
  contact(uuid(2), 'Hotel Sol', 'Mariana Vega', 'Hotel', 'Angelópolis', VALERIA, 'cotizacion', { next_action: 'Confirmar la cotización', next_action_at: TODAY }),
  contact(uuid(3), 'José Pérez', null, 'Pintor', 'San Manuel', VALERIA, 'contactado', { next_action: 'Dar seguimiento', next_action_at: TODAY }),
]

/* ── Oportunidades ── */
const opp = (n, stage, name, amount, owner, extra = {}) => ({
  key: `${stage}-${n}`, stage, id: uuid(n), name, company: name, phone: '2225550100', segment: 'Constructora', zone: 'Centro', owner_id: owner.id, owner_name: owner.name,
  amount, folio: null, note: null, next_action: stage === 'cotizacion' ? 'Confirmar la cotización' : 'Dar seguimiento',
  next_action_at: '2026-12-17', days_idle: 2, quoted_on: '2026-12-12', closed_on: null, ...extra,
})
const OPEN_ARCE = opp(1, 'cotizacion', 'Ferretería Arce', ARCE_AMOUNT, VALERIA, { folio: 128, note: '12 cubetas de vinílica 19 L', days_idle: 0, next_action_at: TODAY })
const OPPS = () => [
  opp(21, 'contactado', 'José Pérez', null, VALERIA, { note: 'Pinta tres casas en enero', next_action_at: TODAY }),
  opp(22, 'contactado', 'Taller Morales', null, LUIS, { note: 'Pide esmalte para herrería', next_action_at: '2026-12-16' }),
  opp(23, 'contactado', 'Arq. Laura Méndez', null, KAREN, { note: 'Fachada de consultorio', next_action_at: '2026-12-17' }),
  opp(24, 'contactado', 'Colegio Juárez', null, DIEGO, { note: 'Pintan en vacaciones', next_action_at: '2026-12-18' }),
  OPEN_ARCE,
  opp(12, 'cotizacion', 'Constructora Ávila', 54000, KAREN, { folio: 131, note: 'Esmalte y sellador, obra norte', days_idle: 2 }),
  opp(13, 'cotizacion', 'Hotel Sol', 18700, VALERIA, { folio: 133, note: 'Mantenimiento anual', days_idle: 1 }),
  opp(14, 'cotizacion', 'Condominio Las Palmas', 36450, LUIS, { folio: 134, note: 'Impermeabilizante 5 años', days_idle: 0 }),
  opp(31, 'ganada', 'María José López', 6840, VALERIA, { note: 'Sala y comedor', closed_on: '2026-12-14' }),
  opp(32, 'ganada', 'Constructora Robles', 48300, KAREN, { note: '20 cubetas de vinílica', closed_on: '2026-12-11' }),
  opp(33, 'ganada', 'Clínica San Ángel', 21900, LUIS, { note: 'Pintura lavable', closed_on: '2026-12-09' }),
  opp(41, 'perdida', 'Bodega Atlixco', 12400, DIEGO, { note: 'Compró por precio', closed_on: '2026-12-10' }),
]

/* ── Inicio ── */
const MONTHS = ['2025-12', ...Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)]
const row = (month, user, sold, sales, quoted, quotes, calls, effectiveCalls, effective) => ({ month, user, sold, sales, quoted, quotes, calls, effectiveCalls, effective })
/** Vendido por mes (miles); diciembre va a la mitad. */
const CURVE = [172, 148, 163, 181, 176, 204, 221, 213, 246, 262, 251, 298, 214]
const monthRows = won => MONTHS.flatMap((m, i) => {
  const k = CURVE[i], last = i === MONTHS.length - 1
  return TEAM.map((p, j) => {
    const part = [0.34, 0.29, 0.22, 0.15][j]
    const sale = won && last && !j ? ARCE_AMOUNT : 0
    return row(m, p.id, Math.round(k * 1000 * part / 10) * 10 + sale, Math.round(k * part / 5.2) + (sale ? 1 : 0), Math.round(k * 2100 * part), Math.round(k * part / 2.7), Math.round(k * part * 3.1), Math.round(k * part * 1.9), Math.round(k * part * 2.4))
  })
})
const SAME_DAYS = TEAM.map((p, j) => {
  const part = [0.34, 0.29, 0.22, 0.15][j], k = 183
  return row('2026-11', p.id, Math.round(k * 1000 * part), Math.round(k * part / 5.4), Math.round(k * 2000 * part), Math.round(k * part / 2.9), Math.round(k * part * 3), Math.round(k * part * 1.8), Math.round(k * part * 2.2))
})
const reminder = (n, name, nota, time, type) => ({
  id: uuid(700 + n), lead_id: null, contact_id: uuid(n), lead_name: name, nota, fecha_recordatorio: `${TODAY}T${time}:00`, completado: false, completado_at: null, type, priority: 'medium', mine: true, owner_name: null,
})
const REMINDERS = [
  reminder(2, 'Hotel Sol', 'Llevar muestras de color', '11:30', 'meeting'),
  reminder(5, 'Taller Morales', 'Mandar lista de precios', '13:00', 'whatsapp'),
]

/* ── WhatsApp ── */
const msg = (n, direction, body, time, status = 'read', day = TODAY) => ({
  id: uuid(500 + n), phone: ARCE_PHONE, body, direction, status, created_at: iso(time, day), wa_message_id: `wamid.${n}`, contact_id: ARCE, user_id: direction === 'outbound' ? VALERIA.id : null,
  media_type: null, media_id: null, template_name: null, error_message: null, error_code: null, read_at: iso(time, day), profile_name: 'Roberto Arce', reply_to: null, reactions: null, campaign_id: null,
})
const chat = (n, name, last, time, extra = {}) => ({
  phone: `22255502${String(n).padStart(2, '0')}`, contactId: uuid(n), name, profileName: null, segment: null, optOut: false, lastBody: last, lastDirection: 'inbound', lastStatus: 'received',
  lastMediaType: null, lastTemplate: null, lastAt: iso(time), unread: 0, lastInboundAt: iso(time), windowOpen: true, noWhatsApp: false, ...extra,
})

/* ── Equipo hoy ── */
const GOALS = { calls: 30, effective: 15, quotes: 6, followups: 10, sales: 2 }
const day = (calls, effective, quotes, followups, sales, quoted, sold) => ({ calls, effective, quotes, followups, sales, quoted, sold, emails: 0 })
/** Como compliance() de lib/commercial.ts: el promedio de sus cinco metas. */
const complianceOf = (d, goals) => Object.keys(GOALS).reduce((sum, k) => sum + Math.min(1, d[k] / goals[k]), 0) / Object.keys(GOALS).length
const TEAM_DAY = [
  [VALERIA, day(27, 15, 5, 9, 2, 41250, 23845)],
  [KAREN, day(24, 12, 5, 8, 1, 62300, 14600)],
  [LUIS, day(21, 10, 3, 7, 1, 28900, 9780)],
  [DIEGO, day(15, 7, 2, 5, 0, 11400, 0)],
]

export function world() {
  let contacts = CONTACTS()
  let opportunities = OPPS()
  let won = false
  let messages = [
    msg(1, 'inbound', 'Buenas tardes, Valeria. Gracias por la visita.', '17:48', 'received', '2026-12-08'),
    msg(2, 'outbound', 'Al contrario, Roberto. ¿Cuántas cubetas necesitas para enero?', '17:52', 'read', '2026-12-08'),
    msg(3, 'inbound', 'Unas 12 de vinílica blanca, de 19 litros.', '18:10', 'received', '2026-12-08'),
    msg(4, 'outbound', 'Te mando tu cotización #128: 12 cubetas por $17,005.', '12:10', 'read', '2026-12-12'),
    msg(5, 'inbound', 'Gracias, la reviso con mi socio.', '12:31', 'received', '2026-12-12'),
    msg(6, 'outbound', 'Como te dije por teléfono, te respeto el precio. Cualquier duda aquí estoy.', '09:05'),
    msg(7, 'inbound', 'Gracias, Valeria. ¿Me la entregas mañana en la ferretería?', '11:18', 'received'),
  ]
  const activity = (n, kind, result, note, when, extra = {}) => ({
    id: uuid(600 + n), contact_id: ARCE, contact_name: 'Ferretería Arce', user_id: VALERIA.id, user_name: VALERIA.name, kind, result, note, quote_amount: null, sale_amount: null,
    next_action: null, next_action_at: null, is_followup: true, created_at: when, ...extra,
  })
  let activities = [
    activity(1, 'whatsapp', 'cotizacion', '12 cubetas de vinílica blanca 19 L', iso('12:10', '2026-12-12'), { quote_amount: ARCE_AMOUNT, next_action_at: TODAY }),
    activity(2, 'visita', 'contactado', 'Quiere surtir para enero', iso('17:30', '2026-12-08')),
  ]
  const arce = () => contacts.find(c => c.id === ARCE)

  /** El cliente ya escribió que sí (después de contestarle). */
  const reply = body => { messages = [...messages, msg(9, 'inbound', body, '11:21', 'received')] }

  function answer(method, url, body) {
    const p = url.pathname
    if (p === '/api/me') return ME
    if (p === '/api/version') return { version: null }
    if (p === '/api/data/first-steps') return { steps: [] }
    if (p === '/api/data/commercial/due') return { due: 3 }
    if (p === '/api/whatsapp/unread') return { unread: 2 }
    if (p === '/api/data/config') return { items: [] }
    if (p === '/api/client-errors') { console.error('  la app falló:', body?.message); return {} }
    if (p === '/api/data/reminders') return { reminders: url.searchParams.get('contact_id') ? [] : REMINDERS }
    if (p === '/api/data/dashboard') return {
      today: TODAY,
      numbers: { months: MONTHS, rows: monthRows(won), sameDays: { from: '2026-11-01', to: '2026-11-15', rows: SAME_DAYS } },
      sellers: TEAM.map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'es')),
      base: {
        total: 1248, newThisMonth: 36,
        segments: [['Pintor', 386], ['Hogar', 312], ['Constructora', 204], ['Ferretería', 158], ['Arquitecto', 97], ['Hotel', 41], ['Empresa', 32]].map(([name, count]) => ({ name, count })),
      },
      calls: {
        count: 3, overdue: 1, fresh: 38,
        next: [
          { id: ARCE, name: 'Ferretería Arce', action: 'Confirmar la cotización', when: 'today' },
          { id: uuid(6), name: 'Pinturas La Luz', action: 'Volver a llamar', when: 'late' },
          { id: uuid(3), name: 'José Pérez', action: 'Dar seguimiento', when: 'today' },
        ],
      },
      chats: { unread: 2, latest: [
        { phone: '2225550231', name: 'María José López', text: '¿Tienen el blanco ostión en 4 litros?', at: iso('07:48') },
        { phone: '2225550232', name: 'Constructora Ávila', text: 'Buenos días, ¿ya salió mi pedido?', at: iso('07:41') },
      ] },
    }
    if (p === `/api/data/commercial/contacts/${ARCE}`) return { today: TODAY, contact: arce(), canWork: true, team: TEAM.map(t => ({ user_id: t.id, name: t.name, role: t.role })) }
    if (p === '/api/data/commercial/activities') {
      if (method === 'POST') {
        const next = body.result === 'venta' ? { commercial_status: 'cliente', next_action: 'Ofrecer recompra' } : { next_action: 'Dar seguimiento' }
        contacts = contacts.map(c => c.id === body.contact_id ? { ...c, ...next, next_action_at: body.next_action_at, last_result: body.result, last_activity_at: iso('09:04') } : c)
        activities = [activity(10 + activities.length, body.kind, body.result, body.note, iso('09:04'), { quote_amount: body.quote_amount, sale_amount: body.sale_amount, next_action_at: body.next_action_at }), ...activities]
        if (body.result === 'venta') {
          won = true
          // La más reciente va primero en su columna (sortStage en lib/opportunities.ts)
          const rest = opportunities.filter(o => o !== OPEN_ARCE), first = rest.findIndex(o => o.stage === 'ganada')
          opportunities = [...rest.slice(0, first), { ...OPEN_ARCE, key: 'ganada-1', stage: 'ganada', amount: body.sale_amount, closed_on: TODAY, days_idle: 0 }, ...rest.slice(first)]
        }
        return { contact: arce() }
      }
      return { activities, events: [] }
    }
    if (p === '/api/data/quotes') return { quotes: [{
      id: uuid(128), folio: 128, status: won ? 'accepted' : 'sent', display_status: won ? 'accepted' : 'sent', title: null, client_name: 'Roberto Arce', client_company: 'Ferretería Arce', contact_id: ARCE, total: ARCE_AMOUNT, issued_on: '2026-12-12', valid_until: '2026-12-27',
      created_at: iso('12:08', '2026-12-12'), sent_at: iso('12:10', '2026-12-12'), viewed_at: iso('08:20', '2026-12-13'), activity_id: null, seller_name: VALERIA.name, kind: 'made',
    }], total: 1 }
    if (p === '/api/data/commercial/opportunities') return { today: TODAY, team: true, salesTeam: true, reports: true, period: 'month', opportunities }
    if (p === '/api/data/commercial') return { today: TODAY, uid: VALERIA.id, isAdmin: true, salesTeam: true, reports: true, zones: [], segments: [], goals: GOALS, counts: day(0, 0, 0, 0, 0, 0, 0), due: [], dueTotal: 0, fresh: [], freshTotal: 0, freshMineTotal: 0, visit: [], visitTotal: 0, visitMineTotal: 0, found: null, offset: 0 }
    if (p === '/api/data/contacts') return { contacts, total: contacts.length }
    if (p === `/api/data/contacts/${ARCE}`) return arce()
    if (p === '/api/whatsapp/conversations') {
      const last = messages.at(-1)
      const rows = [
        chat(17, 'Ferretería Arce', last.body, '11:18', { phone: ARCE_PHONE, contactId: ARCE, segment: 'Ferretería', lastDirection: last.direction, lastStatus: last.status, lastAt: last.created_at }),
        chat(33, 'José Pérez', 'Paso por el sellador en la tarde', '10:05', { segment: 'Pintor' }),
        chat(34, 'Hotel Sol', 'Nos vemos a las 11:30', '09:40', { segment: 'Hotel' }),
        chat(35, 'Arq. Laura Méndez', 'Me gustó el tono arena', '09:12', { segment: 'Arquitecto' }),
        chat(36, 'Taller Morales', '¿A cómo el esmalte negro?', '08:55', { segment: 'Herrero' }),
        chat(31, 'María José López', '¿Tienen el blanco ostión en 4 litros?', '07:48', { unread: 1, segment: 'Hogar' }),
        chat(32, 'Constructora Ávila', 'Buenos días, ¿ya salió mi pedido?', '07:41', { unread: 1, segment: 'Constructora' }),
      ]
      return { conversations: rows, hasMore: false }
    }
    if (p === `/api/whatsapp/conversations/${ARCE_PHONE}`) {
      if (method === 'POST') {
        const sent = msg(8, 'outbound', body.body, '11:20', 'read')
        messages = [...messages, sent]
        return { message: sent, ...sent }
      }
      const c = arce()
      return {
        phone: ARCE_PHONE, messages, contact: c, profileName: 'Roberto Arce', lastInboundAt: iso('11:18'), windowOpen: true, windowClosesAt: iso('11:18', '2026-12-16'), noWhatsApp: false, markedRead: 0,
        commercial: { status: c.commercial_status, next_action: c.next_action, next_action_at: c.next_action_at, last_note: c.last_note, mine: true },
      }
    }
    if (p === '/api/whatsapp/quick-replies') return { items: [] }
    if (p === '/api/whatsapp/status') return { config: { connected: true, source: 'store', businessAccount: true, appSecret: true }, health: null, graphVersion: 'v21.0' }
    if (p === '/api/data/commercial/control') {
      const goals = Object.fromEntries(Object.entries(GOALS).map(([k, v]) => [k, v * TEAM.length]))
      const total = Object.fromEntries(Object.keys(TEAM_DAY[0][1]).map(k => [k, TEAM_DAY.reduce((s, [, d]) => s + d[k], 0)]))
      return {
        today: TODAY, teamGoals: GOALS, sellerGoals: true,
        people: TEAM_DAY.map(([m, d]) => ({ user_id: m.id, name: m.name, role: m.role, goals: GOALS, custom: false, day: d, dayCompliance: complianceOf(d, GOALS) })),
        team: { day: total, goals, compliance: complianceOf(total, goals) },
        byResult: [['contactado', 'Contactado', 20], ['no_contesta', 'Sin contacto', 43], ['cotizacion', 'Cotización enviada', 15], ['venta', 'Venta', 4], ['no_interesado', 'No interesado', 5]].map(([result, label, count]) => ({ result, label, count })),
        options: { sellers: TEAM.map(t => ({ id: t.id, name: t.name })), zones: ['Angelópolis', 'Centro', 'San Manuel'], segments: ['Constructora', 'Ferretería', 'Hogar', 'Hotel', 'Pintor'] },
      }
    }
    return null
  }
  return { answer, reply }
}
