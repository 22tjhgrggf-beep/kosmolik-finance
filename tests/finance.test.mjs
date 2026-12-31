// Проверка расчётов index.html без браузера. Запуск: node --test tests/finance.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>')).replace(/\nboot\(\);\s*$/, '\n');

/** Код страницы с «сегодня» = today, без отрисовки. */
function load(today) {
  class FakeDate extends Date {
    constructor(...a) { super(...(a.length ? a : [today + 'T12:00:00'])); }
  }
  const ctx = vm.createContext({ window: { addEventListener() {} }, Date: FakeDate, console, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
  vm.runInContext(script, ctx);
  return ctx;
}

test('список месяцев 31-го числа: без повторов и пропусков', () => {
  const months = load('2026-12-31').periodOptions('month').map((x) => x.v.slice(0, 7));
  assert.deepEqual([...months.slice(0, 4)], ['2026-12', '2026-11', '2026-10', '2026-09']);
  assert.equal(new Set(months).size, 15);
  const f = load('2027-03-30');
  assert.equal(f.toISO(f.addMonths(f.todayDate(), -1)), '2027-02-28');
});

test('суммы: тысячи, миллионы, разряды, копейки', () => {
  const f = load('2026-12-31');
  for (const [text, sum] of [
    ['Оплатил аренду 150 тыс', 150000],
    ['заплатил 1.5 тыс. за доставку', 1500],
    ['оплатил 2 тысячи банку', 2000],
    ['заплатил маркетологу 100к', 100000],
    ['100 к руб за рекламу', 100000],
    ['5000 к оплате', 5000],
    ['Пришло 1,5 млн от клиента', 1500000],
    ['пришло 1 млн 200 тыс', 1200000],
    ['пришло 1.500.000', 1500000],
    ['получили 100.000 от салона', 100000],
    ['купил расходники 12 500,50 руб', 12501],
    ['Заплатил 100000 за Яндекс Директ', 100000],
    ['Пришла оплата 700 000 ₽ за M22', 700000],
    ['без суммы', null],
  ]) assert.equal(f.parseAmount(text), sum, text);
});

test('дата не попадает в сумму, сумма — в дату', () => {
  const f = load('2026-12-31');
  for (const [text, date, sum] of [
    ['Оплатил 15.12.2026 логистике 1500', '2026-12-15', 1500],
    ['оплатил за аренду 95 000 25.12', '2026-12-25', 95000],
    ['25.12 95 000 аренда', '2026-12-25', 95000],
    ['25/12/26 оплатил 700', '2026-12-25', 700],
    ['пришло 1.500.000', '2026-12-31', 1500000],
    ['заплатил 1.5 тыс. за доставку', '2026-12-31', 1500],
    ['31.02 оплатил 500', '2026-12-31', 500],
    ['вчера оплатил 500', '2026-12-30', 500],
  ]) {
    assert.equal(f.parseDate(text), date, text);
    assert.equal(f.parseAmount(text), sum, text);
  }
});

test('контрагент без хвоста «за …» и без предлога', () => {
  const f = load('2026-12-31');
  assert.equal(f.parseCounterparty('Пришло 1,5 млн от клиники Лея за лазер'), 'Клиники Лея');
  assert.equal(f.parseCounterparty('оплатил за аренду 95 000'), '');
  assert.equal(f.parseCounterparty('заплатил маркетологу 100к'), 'Маркетологу');
});
