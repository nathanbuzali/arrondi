import { describe, expect, it, beforeEach } from 'vitest'
import { formatMoney, parseAmount, roundHalfEven, toEurCents, fromEurCents } from './money'
import { addDays, daysInMonth, longDay, relativeDay, todayISO } from './dates'
import { ArrondiDB } from '../db'
import { seedIfEmpty } from './seed'
import { addTx, deleteTx, restoreTx, repeatTx, totals, updateTx, rankCategoriesByUse, isBeforeParis } from './tx'
import { createBackup, parseBackup, restoreBackup, summarizeBackup, BackupError } from './backup'
import { toCSV } from './csv'

describe('redondeo bancario', () => {
  it('redondea .5 al par más cercano', () => {
    expect(roundHalfEven(0.5)).toBe(0)
    expect(roundHalfEven(1.5)).toBe(2)
    expect(roundHalfEven(2.5)).toBe(2)
    expect(roundHalfEven(3.5)).toBe(4)
    expect(roundHalfEven(-2.5)).toBe(-2)
  })
  it('redondea normal lo que no es .5', () => {
    expect(roundHalfEven(2.4)).toBe(2)
    expect(roundHalfEven(2.6)).toBe(3)
  })
})

describe('leer montos escritos', () => {
  it.each([
    ['4,50', 450], ['4.50', 450], ['4,5', 450], ['4.5', 450], ['12', 1200], ['0,99', 99],
    ['1.234,50', 123450], ['1,234.50', 123450], ['1,234', 123400], ['1.234.567', 123456700],
    [' €3,20 ', 320], ['4,', 400], [',5', 50],
  ])('"%s" → %i céntimos', (s, c) => expect(parseAmount(s)).toBe(c))
  it('rechaza basura', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('-4')).toBeNull()
  })
})

describe('formato de números', () => {
  it('mexicano', () => {
    expect(formatMoney(123450)).toBe('€1,234.50')
    expect(formatMoney(450)).toBe('€4.50')
    expect(formatMoney(-2000)).toBe('−€20.00')
  })
  it('europeo', () => {
    expect(formatMoney(123450, 'EUR', 'eu')).toBe('1 234,50 €')
  })
  it('sin decimales', () => {
    expect(formatMoney(123456, 'EUR', 'mx', { decimals: false })).toBe('€1,234')
  })
})

describe('conversión de monedas (base para Fase 3)', () => {
  it('GBP a EUR con redondeo bancario', () => {
    expect(toEurCents(1000, 0.85)).toBe(1176) // 11.7647 → 11.76
  })
  it('EUR a MXN', () => {
    expect(fromEurCents(450, 20.5)).toBe(9225)
  })
})

describe('fechas', () => {
  it('días por mes', () => {
    expect(daysInMonth(2027, 2)).toBe(28)
    expect(daysInMonth(2026, 12)).toBe(31)
  })
  it('sumar días cruza meses y años', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  })
  it('hoy en París aunque en México sea otro día', () => {
    // 23:30 en CDMX del 31/12 = 06:30 del 1/1 en París
    const d = new Date('2027-01-01T05:30:00Z')
    expect(todayISO('Europe/Paris', d)).toBe('2027-01-01')
    expect(todayISO('America/Mexico_City', d)).toBe('2026-12-31')
  })
  it('etiquetas en español', () => {
    expect(longDay('2027-01-15')).toBe('Viernes 15 de enero')
    expect(relativeDay('2027-01-15', '2027-01-15')).toBe('Hoy')
    expect(relativeDay('2027-01-14', '2027-01-15')).toBe('Ayer')
  })
  it('antes de París', () => {
    expect(isBeforeParis({ date: '2027-01-01' })).toBe(true) // día del vuelo
    expect(isBeforeParis({ date: '2027-01-02' })).toBe(false) // llegada
  })
})

describe('movimientos en la base de datos', () => {
  let db: ArrondiDB
  beforeEach(async () => {
    db = new ArrondiDB('test-' + Math.random())
    await seedIfEmpty(db)
  })

  it('precarga 16 categorías de gasto y 4 formas de pago', async () => {
    expect(await db.categories.where('kind').equals('expense').count()).toBe(16)
    expect(await db.paymentMethods.count()).toBe(4)
    await seedIfEmpty(db) // no duplica
    expect(await db.categories.count()).toBe(20)
  })

  it('guarda un café como entero en céntimos', async () => {
    const t = await addTx({ kind: 'expense', amount: 450, currency: 'EUR', categoryId: 'cafe', date: '2027-01-15', paymentMethodId: 'pm-3' }, db)
    const saved = await db.transactions.get(t.id)
    expect(saved?.amount).toBe(450)
    expect(saved?.eurAmount).toBe(450)
    expect(saved?.rate).toBe(1)
    expect(saved?.rateSource).toBe('base')
    expect((await db.settings.get('lastPaymentMethodId'))?.value).toBe('pm-3')
  })

  it('rechaza montos de cero o con decimales', async () => {
    await expect(addTx({ kind: 'expense', amount: 0, currency: 'EUR', categoryId: 'cafe', date: '2027-01-15' }, db)).rejects.toThrow()
    await expect(addTx({ kind: 'expense', amount: 4.5, currency: 'EUR', categoryId: 'cafe', date: '2027-01-15' }, db)).rejects.toThrow()
  })

  it('borrar y deshacer deja todo idéntico', async () => {
    const t = await addTx({ kind: 'expense', amount: 2130, currency: 'EUR', categoryId: 'groceries', note: 'Monoprix', date: '2027-01-15' }, db)
    const deleted = await deleteTx(t.id, db)
    expect(await db.transactions.count()).toBe(0)
    await restoreTx(deleted!, db)
    expect(await db.transactions.get(t.id)).toEqual(t)
  })

  it('editar conserva id y fecha de creación', async () => {
    const t = await addTx({ kind: 'expense', amount: 450, currency: 'EUR', categoryId: 'cafe', date: '2027-01-15' }, db)
    const { after } = await updateTx(t.id, { kind: 'expense', amount: 500, currency: 'EUR', categoryId: 'cafe', date: '2027-01-14' }, db)
    expect(after.id).toBe(t.id)
    expect(after.createdAt).toBe(t.createdAt)
    expect((await db.transactions.get(t.id))?.amount).toBe(500)
  })

  it('repetir crea un gasto nuevo con la fecha dada', async () => {
    const t = await addTx({ kind: 'expense', amount: 450, currency: 'EUR', categoryId: 'cafe', note: 'Ten Belles', date: '2027-01-15' }, db)
    const r = await repeatTx(t, '2027-01-16', db)
    expect(r.id).not.toBe(t.id)
    expect(r.note).toBe('Ten Belles')
    expect(r.date).toBe('2027-01-16')
  })

  it('totales separan gastos de ingresos', async () => {
    await addTx({ kind: 'expense', amount: 450, currency: 'EUR', categoryId: 'cafe', date: '2027-01-15' }, db)
    await addTx({ kind: 'expense', amount: 2130, currency: 'EUR', categoryId: 'groceries', date: '2027-01-15' }, db)
    await addTx({ kind: 'income', amount: 80000, currency: 'EUR', categoryId: 'in-parents', date: '2027-01-01' }, db)
    expect(totals(await db.transactions.toArray())).toEqual({ expense: 2580, income: 80000, count: 3 })
  })

  it('ordena categorías por uso', () => {
    const cats = [{ id: 'a', order: 0 }, { id: 'b', order: 1 }, { id: 'c', order: 2 }]
    const ranked = rankCategoriesByUse(cats, [{ categoryId: 'c' }, { categoryId: 'c' }, { categoryId: 'b' }])
    expect(ranked.map((c) => c.id)).toEqual(['c', 'b', 'a'])
  })

  it('respaldo: exportar, borrar todo y restaurar deja todo idéntico', async () => {
    await addTx({ kind: 'expense', amount: 450, currency: 'EUR', categoryId: 'cafe', date: '2026-12-31' }, db)
    await addTx({ kind: 'expense', amount: 98000, currency: 'EUR', categoryId: 'flights', date: '2026-12-01' }, db)
    await addTx({ kind: 'income', amount: 80000, currency: 'EUR', categoryId: 'in-parents', date: '2027-01-01' }, db)
    await db.categories.update('cafe', { name: 'Cafecitos' })
    const snapshot = await createBackup(db)
    const text = JSON.stringify(snapshot)

    await Promise.all([db.transactions.clear(), db.categories.clear(), db.paymentMethods.clear(), db.settings.clear()])
    expect(await db.transactions.count()).toBe(0)

    const parsed = parseBackup(text)
    expect(summarizeBackup(parsed)).toMatchObject({ expenses: 2, incomes: 1, from: '01/12/26', to: '01/01/27' })
    await restoreBackup(db, parsed)
    const after = await createBackup(db, new Date(snapshot.exportedAt))
    const sortById = <T extends { id: string }>(a: T[]) => [...a].sort((x, y) => x.id.localeCompare(y.id))
    expect(sortById(after.data.transactions)).toEqual(sortById(snapshot.data.transactions))
    expect(sortById(after.data.categories)).toEqual(sortById(snapshot.data.categories))
    expect(sortById(after.data.paymentMethods)).toEqual(sortById(snapshot.data.paymentMethods))
    expect((await db.categories.get('cafe'))?.name).toBe('Cafecitos')
  })

  it('respaldo: rechaza archivos que no son de Arrondi', () => {
    expect(() => parseBackup('hola')).toThrow(BackupError)
    expect(() => parseBackup('{"app":"otra"}')).toThrow(BackupError)
    expect(() => parseBackup(JSON.stringify({ app: 'arrondi', version: 99, data: {} }))).toThrow(/más nueva/)
  })

  it('CSV con acentos, comillas y montos legibles', async () => {
    await addTx({ kind: 'expense', amount: 450, currency: 'EUR', categoryId: 'cafe', note: 'Café "Ten Belles", rue', date: '2027-01-15', paymentMethodId: 'pm-1' }, db)
    const csv = toCSV(await db.transactions.toArray(), await db.categories.toArray(), await db.paymentMethods.toArray())
    expect(csv.startsWith('﻿Fecha,')).toBe(true)
    expect(csv).toContain('2027-01-15,Gasto,Cafés y panaderías,"Café ""Ten Belles"", rue",4.50,EUR,4.50')
    expect(csv).toContain('Débito (México)')
  })
})
