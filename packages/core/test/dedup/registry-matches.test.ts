import { describe, expect, it } from 'vitest';
import { registryMatches } from '../../src/dedup/registry-matches';
import type { RegistryEntry } from '../../src/dedup/registry-matches';
import type { Snapshot } from '../../src/projection/snapshot';
import { R, c, d, snapshotEmpty, tx } from '../projection/helpers';

const start = d('2026-01-01');
const rent = { id: 'rent', description: 'Aluguel', amount: R(80000), recurrence: 'monthly' as const, dueDay: 20, dueMonth: null, start, end: null };
const power = { ...rent, id: 'power', description: 'Luz', amount: R(20000), dueDay: 12 };
const salary = { id: 'salary', description: 'Salário', type: 'fixed' as const, amount: R(300000), floor: null, day: 5, referenceMonth: null, start, end: null };
const extra = { ...salary, id: 'extra', description: 'Bicos', type: 'variable' as const, amount: null, floor: R(100000), day: null };
const s = (over: Partial<Snapshot> = {}): Snapshot => ({ ...snapshotEmpty(), ...over });
const expense = (over: Partial<RegistryEntry> = {}): RegistryEntry => ({ type: 'expense', amount: R(80000), date: d('2027-01-28'), description: 'Pix João', ...over });
const income = (over: Partial<RegistryEntry> = {}): RegistryEntry => ({ type: 'income', amount: R(300000), date: d('2027-02-08'), description: 'TED', ...over });
const ids = (snapshot: Snapshot, entry: RegistryEntry) => registryMatches(snapshot, entry).map((m) => `${m.id} ${m.referenceMonth}`);

describe('registryMatches: bills', () => {
  it('the same amount in the month of the bill, paid late', () => {
    expect(registryMatches(s({ bills: [rent] }), expense())).toEqual([
      { kind: 'bill', id: 'rent', name: 'Aluguel', referenceMonth: '2027-01', amount: 80000, dueAt: '2027-01-20' },
    ]);
  });
  it('another amount only when the name says it, up to half away', () => {
    const bills = s({ bills: [power] });
    expect(ids(bills, expense({ amount: R(24500), date: d('2027-01-12') }))).toEqual([]);
    expect(ids(bills, expense({ amount: R(24500), date: d('2027-01-12'), description: 'Conta de LUZ' }))).toEqual(['power 2027-01']);
    expect(ids(bills, expense({ amount: R(30100), date: d('2027-01-12'), description: 'luz' }))).toEqual([]);
  });
  it('a name is a whole word, without accents: "Cruzeiro" is not "Luz"', () => {
    expect(ids(s({ bills: [power] }), expense({ amount: R(19000), date: d('2027-01-12'), description: 'Loja Cruzluz' }))).toEqual([]);
    const water = { ...power, id: 'water', description: 'Água e esgoto' };
    expect(ids(s({ bills: [water] }), expense({ amount: R(19000), date: d('2027-01-12'), description: 'agua' }))).toEqual(['water 2027-01']);
  });
  it('an empty description matches no name', () => {
    expect(ids(s({ bills: [power] }), expense({ amount: R(19000), date: d('2027-01-12'), description: '' }))).toEqual([]);
  });
  it('never offers what is already paid', () => {
    const paid = tx('p', { billId: 'rent', referenceMonth: c('2027-01') });
    expect(ids(s({ bills: [rent], transactions: [paid] }), expense())).toEqual([]);
  });
  it('paid early or late across the turn of the year, up to 10 days', () => {
    const first = { ...rent, dueDay: 4 };
    expect(ids(s({ bills: [first] }), expense({ date: d('2026-12-28') }))).toEqual(['rent 2027-01']);
    const last = { ...rent, dueDay: 28 };
    expect(ids(s({ bills: [last] }), expense({ date: d('2027-01-05') }))).toEqual(['rent 2026-12']);
  });
  it('an income is never a bill, nor the other way round', () => {
    expect(ids(s({ bills: [rent], incomes: [{ ...salary, amount: R(80000) }] }), income({ amount: R(80000) }))).toEqual(['salary 2027-02']);
    expect(ids(s({ incomes: [{ ...salary, amount: R(80000) }] }), expense({ date: d('2027-02-05') }))).toEqual([]);
  });
  it('the one with the same name comes first, then the nearest date; at most three', () => {
    const same = [1, 2, 3, 4].map((n) => ({ ...rent, id: `b${n}`, description: `Conta ${n}`, dueDay: 10 + n }));
    const entry = expense({ date: d('2027-01-11'), description: 'pix conta 4' });
    expect(ids(s({ bills: same }), entry)).toEqual(['b4 2027-01', 'b1 2027-01', 'b2 2027-01']);
  });
});

describe('registryMatches: incomes', () => {
  it('up to 20% away from the registered one', () => {
    const snapshot = s({ incomes: [salary] });
    expect(registryMatches(snapshot, income({ amount: R(240000) }))).toEqual([
      { kind: 'income', id: 'salary', name: 'Salário', referenceMonth: '2027-02', amount: 300000, dueAt: '2027-02-05' },
    ]);
    expect(ids(snapshot, income({ amount: R(360000) }))).toEqual(['salary 2027-02']);
    expect(ids(snapshot, income({ amount: R(239999) }))).toEqual([]);
    expect(ids(snapshot, income({ amount: R(360001) }))).toEqual([]);
  });
  it('a variable one from 80% of its floor on, without an upper limit; a floor of zero adds nothing to the projection', () => {
    expect(ids(s({ incomes: [extra] }), income({ amount: R(500000) }))).toEqual(['extra 2027-02']);
    expect(ids(s({ incomes: [extra] }), income({ amount: R(79999) }))).toEqual([]);
    expect(ids(s({ incomes: [{ ...extra, floor: R(0) }] }), income({ amount: R(500000) }))).toEqual([]);
  });
  it('the salary of next month received early belongs to next month when this one was already received', () => {
    const received = tx('r', { type: 'income', incomeId: 'salary', referenceMonth: c('2027-02') });
    expect(ids(s({ incomes: [salary], transactions: [received] }), income({ date: d('2027-02-26') }))).toEqual(['salary 2027-03']);
    expect(ids(s({ incomes: [salary], transactions: [received] }), income({ date: d('2027-02-08') }))).toEqual([]);
  });
  it('a blank name is no name', () => {
    expect(registryMatches(s({ incomes: [{ ...salary, description: ' ' }] }), income())).toMatchObject([{ id: 'salary', name: null }]);
  });
  it('without a name registered, says so', () => {
    const { id, type, amount, floor, day, referenceMonth, end } = salary;
    expect(registryMatches(s({ incomes: [{ id, type, amount, floor, day, referenceMonth, start, end }] }), income())[0]?.name).toBeNull();
  });
});
