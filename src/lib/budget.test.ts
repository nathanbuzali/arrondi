import { describe, expect, it, beforeEach } from 'vitest'
import type { RecurringRule, Tx } from '../db'
import { ArrondiDB } from '../db'
import { buildTx, deleteTx, restoreTx, updateTx } from './tx'
import { cushion, daily, DEFAULT_BUDGET, leftover, monthBase, monthPeriod, pendingCarry, semester, type BudgetConfig, type Ctx } from './budget'
import { dueDates, generateRecurring } from './recurring'
import { seedIfEmpty } from './seed'
import { applyConfig, parseConfig, ConfigError } from './config'
import { createBackup, parseBackup, restoreBackup } from './backup'

const cfg = (over: Partial<BudgetConfig> = {}): BudgetConfig => ({ ...DEFAULT_BUDGET, monthlyVariable: 120000, semesterTotal: 800000, ...over })
const ex = (date: string, amount: number, extra: Partial<Tx> = {}): Tx => ({
  ...buildTx({ kind: 'expense', amount, currency: 'EUR', categoryId: 'cafe', date }),
  ...extra,
})
const ctx = (tx: Tx[], over: Partial<BudgetConfig> = {}): Ctx => ({ cfg: cfg(over), tx, external: new Set(['pm-parents']) })

describe('prorrateo de enero y mayo', () => {
  it('enero: llegas el 2 → 30 de 31 días', () => {
    expect(monthPeriod('2027-01', cfg())).toMatchObject({ from: '2027-01-02', to: '2027-01-31', days: 30, monthDays: 31 })
    expect(monthBase('2027-01', cfg())).toBe(116129) // 1200 × 30/31 = 1161.29
  })
  it('mayo: te vas el 15 → 15 de 31 días', () => {
    expect(monthPeriod('2027-05', cfg())).toMatchObject({ from: '2027-05-01', to: '2027-05-15', days: 15 })
    expect(monthBase('2027-05', cfg())).toBe(58065) // 1200 × 15/31 = 580.645 → 580.65
  })
  it('febrero completo y meses fuera del intercambio', () => {
    expect(monthBase('2027-02', cfg())).toBe(120000)
    expect(monthPeriod('2026-12', cfg())).toBeNull()
    expect(monthPeriod('2027-06', cfg())).toBeNull()
  })
  it('si cambias la fecha de llegada, el prorrateo se ajusta', () => {
    expect(monthBase('2026-12', cfg({ start: '2026-12-30' }))).toBe(7742) // 1200 × 2/31
  })
})

describe('Disponible hoy (fórmula de la sección 6)', () => {
  it('el primer día: presupuesto del mes ÷ días del mes', () => {
    const d = daily('2027-01-02', ctx([]))!
    expect(d.daysLeft).toBe(30)
    expect(d.allowance).toBe(3871) // 1161.29 ÷ 30 = 38.71
    expect(d.available).toBe(3871)
    expect(d.status).toBe('ok')
  })

  it('a mitad de mes, con gasto de días anteriores y de hoy', () => {
    const tx = [ex('2027-01-05', 40000), ex('2027-01-15', 1500)]
    const d = daily('2027-01-15', ctx(tx))!
    // (1161.29 − 400) ÷ 17 días (15 al 31) = 44.78 ; menos 15 de hoy = 29.78
    expect(d.spentBefore).toBe(40000)
    expect(d.daysLeft).toBe(17)
    expect(d.allowance).toBe(4478)
    expect(d.available).toBe(2978)
  })

  it('gastar poco un día sube lo disponible los siguientes', () => {
    const poco = daily('2027-01-11', ctx([ex('2027-01-10', 1000)]))!
    const mucho = daily('2027-01-11', ctx([ex('2027-01-10', 8000)]))!
    expect(poco.available).toBeGreaterThan(mucho.available)
  })

  it('NO cuentan: fijos, pagados por tus papás, ingresos ni lo de antes de París', () => {
    const tx = [
      ex('2027-01-03', 9000, { isFixed: true }),
      ex('2027-01-03', 300000, { paymentMethodId: 'pm-parents' }),
      { ...ex('2027-01-03', 50000), kind: 'income' as const },
      ex('2027-01-01', 3000), // día del vuelo
    ]
    expect(daily('2027-01-04', ctx(tx))!.spentBefore).toBe(0)
  })

  it('te pasaste: número negativo y estado rojo; justo: ámbar', () => {
    expect(daily('2027-01-02', ctx([ex('2027-01-02', 5000)]))!.status).toBe('over')
    expect(daily('2027-01-02', ctx([ex('2027-01-02', 5000)]))!.available).toBe(-1129)
    expect(daily('2027-01-02', ctx([ex('2027-01-02', 2500)]))!.status).toBe('tight') // quedan 13.71 < 19.36
  })

  it('cambio de mes: febrero arranca limpio con su propio presupuesto', () => {
    const d = daily('2027-02-01', ctx([ex('2027-01-31', 99999)]))!
    expect(d.monthBudget).toBe(120000)
    expect(d.spentBefore).toBe(0)
    expect(d.allowance).toBe(4286) // 1200 ÷ 28
  })

  it('fuera del intercambio o sin presupuesto no hay número', () => {
    expect(daily('2026-12-20', ctx([]))).toBeNull()
    expect(daily('2027-05-16', ctx([]))).toBeNull()
    expect(daily('2027-01-10', ctx([], { monthlyVariable: 0 }))).toBeNull()
  })

  it('último día de mayo (15): todo lo que queda es para hoy', () => {
    const d = daily('2027-05-15', ctx([ex('2027-05-03', 50000)]))!
    expect(d.daysLeft).toBe(1)
    expect(d.allowance).toBe(8065)
  })
})

describe('proyección y barra del mes', () => {
  it('(gasto hasta hoy ÷ días transcurridos) × días del mes', () => {
    const d = daily('2027-02-10', ctx([ex('2027-02-01', 30000), ex('2027-02-10', 2000)]))!
    expect(d.daysElapsed).toBe(10)
    expect(d.projection).toBe(89600) // 320 ÷ 10 × 28
    expect(d.expectedByToday).toBe(42857) // 1200 × 10/28
  })
})

describe('lo que sobra de un mes', () => {
  const tx = [ex('2027-01-10', 100000)] // enero: 1161.29 − 1000 = 161.29
  it('pregunta qué hacer al empezar el mes siguiente', () => {
    expect(pendingCarry('2027-01-31', ctx(tx))).toBeNull()
    expect(pendingCarry('2027-02-01', ctx(tx))).toEqual({ month: '2027-01', amount: 16129 })
    expect(pendingCarry('2027-02-01', ctx(tx, { carry: { '2027-01': 'cushion' } }))).toBeNull()
  })
  it('"pasarlo al siguiente mes" lo suma a febrero', () => {
    const d = daily('2027-02-01', ctx(tx, { carry: { '2027-01': 'next' } }))!
    expect(d.monthBudget).toBe(136129)
    expect(d.carryIn).toBe(16129)
  })
  it('"al colchón" lo guarda aparte y no cambia febrero', () => {
    const c = ctx(tx, { carry: { '2027-01': 'cushion' } })
    expect(daily('2027-02-01', c)!.monthBudget).toBe(120000)
    expect(cushion(c)).toBe(16129)
  })
  it('si te pasaste, no se arrastra deuda al siguiente mes', () => {
    const c = ctx([ex('2027-01-10', 150000)], { carry: { '2027-01': 'next' } })
    expect(leftover('2027-01', c)).toBeLessThan(0)
    expect(daily('2027-02-01', c)!.monthBudget).toBe(120000)
  })
})

describe('semestre', () => {
  it('cuenta fijos y variables con tu dinero; no lo que pagaron tus papás', () => {
    const tx = [
      ex('2027-01-05', 10000),
      ex('2027-01-05', 9000, { isFixed: true }),
      ex('2027-02-01', 300000, { paymentMethodId: 'pm-parents' }),
      ex('2026-12-10', 400000, { paymentMethodId: 'pm-parents' }),
      ex('2026-12-20', 5000), // antes de París, con tu dinero
    ]
    const s = semester('2027-01-10', ctx(tx))!
    expect(s.spent).toBe(24000)
    expect(s.preParisSpent).toBe(5000)
    expect(s.remaining).toBe(800000 - 24000)
    expect(s.daysTotal).toBe(134)
    expect(s.daysLeft).toBe(126) // 10 ene → 15 may
    expect(semester('2027-01-10', ctx(tx, { includePreParis: false }))!.spent).toBe(19000)
  })
})

describe('recurrentes', () => {
  let db: ArrondiDB
  const rule = (over: Partial<RecurringRule> = {}): RecurringRule => ({
    id: 'r1', kind: 'income', amount: 50000, currency: 'EUR', categoryId: 'in-parents', note: 'Ingreso de prueba',
    dayOfMonth: 15, isFixed: false, startDate: '2027-01-01', endDate: '2027-05-15', active: true, ...over,
  })
  beforeEach(async () => {
    db = new ArrondiDB('rec-' + Math.random())
    await seedIfEmpty(db)
  })

  it('genera los meses que ya tocaban, ni uno más', () => {
    expect(dueDates(rule(), '2027-03-10').map((d) => d.date)).toEqual(['2027-01-15', '2027-02-15'])
    expect(dueDates(rule(), '2027-12-31').at(-1)?.date).toBe('2027-05-15')
  })
  it('día 31 en febrero → último día del mes', () => {
    expect(dueDates(rule({ dayOfMonth: 31 }), '2027-03-01').map((d) => d.date)).toEqual(['2027-01-31', '2027-02-28'])
  })
  it('es idempotente (abrir la app dos veces no duplica)', async () => {
    await db.recurring.add(rule())
    expect(await generateRecurring('2027-03-20', db)).toBe(3)
    expect(await generateRecurring('2027-03-20', db)).toBe(0)
    await Promise.all([generateRecurring('2027-04-20', db), generateRecurring('2027-04-20', db)])
    expect(await db.transactions.count()).toBe(4)
  })
  it('si borras uno generado no regresa; si deshaces, vuelve', async () => {
    await db.recurring.add(rule())
    await generateRecurring('2027-01-20', db)
    const t = await deleteTx('rec-r1:2027-01', db)
    await generateRecurring('2027-01-20', db)
    expect(await db.transactions.count()).toBe(0)
    await restoreTx(t!, db)
    expect(await db.transactions.count()).toBe(1)
  })
  it('editar uno generado conserva su marca', async () => {
    await db.recurring.add(rule())
    await generateRecurring('2027-01-20', db)
    await updateTx('rec-r1:2027-01', { kind: 'income', amount: 90000, currency: 'EUR', categoryId: 'in-parents', date: '2027-01-15' }, db)
    await generateRecurring('2027-01-20', db)
    expect(await db.transactions.count()).toBe(1)
    expect((await db.transactions.get('rec-r1:2027-01'))?.amount).toBe(90000)
  })
  it('pausado no genera', async () => {
    await db.recurring.add(rule({ active: false }))
    expect(await generateRecurring('2027-03-20', db)).toBe(0)
  })
  it('un pago único (inicio = fin) se registra solo en su fecha', async () => {
    await db.recurring.add(rule({ id: 'feb', kind: 'expense', dayOfMonth: 1, startDate: '2027-02-01', endDate: '2027-02-01' }))
    expect(await generateRecurring('2027-01-31', db)).toBe(0)
    expect(await generateRecurring('2027-04-01', db)).toBe(1)
  })
  it('respaldo v2 incluye recurrentes; un respaldo v1 se sigue pudiendo restaurar', async () => {
    await db.recurring.add(rule())
    const b = await createBackup(db)
    await db.recurring.clear()
    await restoreBackup(db, parseBackup(JSON.stringify(b)))
    expect(await db.recurring.count()).toBe(1)
    const v1 = { ...b, version: 1, data: { ...b.data, recurring: undefined } }
    await restoreBackup(db, parseBackup(JSON.stringify(v1)))
    expect(await db.recurring.count()).toBe(0)
  })
})

describe('importar configuración', () => {
  let db: ArrondiDB
  beforeEach(async () => {
    db = new ArrondiDB('cfg-' + Math.random())
    await seedIfEmpty(db)
  })
  const file = {
    app: 'arrondi-config', version: 1,
    budget: { monthlyVariable: 120000 },
    paymentMethods: { upsert: [{ id: 'pm-nu', name: 'Nu', order: 0, hidden: false }], hide: ['pm-3'], default: 'pm-nu' },
    transactions: [{ ...ex('2026-12-10', 400000), id: 'cfg-school' }],
  }
  it('agrega sin borrar lo que ya había, y reimportar no duplica', async () => {
    await db.transactions.add(ex('2026-12-11', 450))
    await applyConfig(parseConfig(JSON.stringify(file)), db)
    await applyConfig(parseConfig(JSON.stringify(file)), db)
    expect(await db.transactions.count()).toBe(2)
    expect(((await db.settings.get('budget'))?.value as BudgetConfig).monthlyVariable).toBe(120000)
    expect(((await db.settings.get('budget'))?.value as BudgetConfig).end).toBe('2027-05-15')
    expect((await db.paymentMethods.get('pm-3'))?.hidden).toBe(true)
    expect((await db.settings.get('lastPaymentMethodId'))?.value).toBe('pm-nu')
  })
  it('rechaza texto incompleto con un mensaje claro', () => {
    expect(() => parseConfig('{"app":"arrondi-config"')).toThrow(ConfigError)
    expect(() => parseConfig('{"app":"otra"}')).toThrow(/no es una configuración/)
  })
})
