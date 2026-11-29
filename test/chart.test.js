// Кривая месяца: траты нарастающим итогом, линия плана к норме, прогноз пунктиром (только текущий месяц). Числа придуманы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curve, BOX } from '../js/chart.js';

const NOW = { days: 30, closed: false, norm: 200000, spent: 80000, forecast: 218182,
  curve: [[1, 2000], [2, 20000], [11, 80000]] };

test('последняя точка — «Потрачено», дни слева направо, в рамке', () => {
  const c = curve(NOW);
  const pts = c.line.split(' ').map((p) => p.split(',').map(Number));
  assert.equal(pts.length, 3);
  assert.deepEqual([c.end.x, c.end.y], pts.at(-1));
  assert.ok(pts.every(([x, y], i) => x >= BOX.left && x <= BOX.right && y >= BOX.top && y <= BOX.bottom
    && (i === 0 || x > pts[i - 1][0])));
  assert.ok(c.normY > BOX.top && c.normY < BOX.bottom);
  assert.ok(c.forecast.y < c.normY);                         // прогноз выше нормы — выше черты нормы
  assert.equal(c.plan.to.y, c.normY);                        // план к концу месяца — ровно норма
});

test('шкала Y покрывает и норму, и траты, и прогноз; подписи — в тысячах', () => {
  const c = curve(NOW);
  assert.ok(c.grid.length >= 2 && c.grid.length <= 5);
  assert.equal(c.grid[0].label, '0');
  assert.match(c.grid[1].label, /^\d+ тыс\.$/);
  assert.deepEqual(c.days.map((d) => d.label), ['1', '10', '20', '30']);
});

test('прошлый месяц — без прогноза; подпись для экранного диктора', () => {
  const c = curve({ ...NOW, closed: true, forecast: null, days: 31, curve: [[1, 50000], [31, 500000]], spent: 500000 });
  assert.equal(c.forecast, null);
  assert.equal(c.aria, 'Траты нарастающим итогом: 500 000 на 31-е число, норма 200 000');
  assert.match(curve(NOW).aria, /прогноз на конец месяца 218 182/);
});

test('R-21: черта нормы меньше нуля — «норма −20 тыс.» знаком минус, не дефисом', async () => {
  const { curve } = await import('../js/chart.js');
  const c = curve({ norm: -20000, spent: 242036, forecast: 300000, days: 30, closed: false, curve: [[1, 1000], [26, 242036]] });
  assert.equal(c.normLabel, 'норма −20 тыс.');
});

// M5 (раунд 16): подпись нормы не лежит на линии трат — слева, справа или под чертой; всегда с подложкой
const hits = (c, t) => {
  const pts = c.line.split(' ').map((p) => p.split(',').map(Number));
  const x0 = t.anchor === 'end' ? t.x - 84 : t.x;
  const box = { x0, x1: x0 + 84, y0: t.y - 11, y1: t.y + 2 };
  for (let i = 1; i < pts.length; i += 1) {
    for (let k = 0; k <= 20; k += 1) {
      const x = pts[i - 1][0] + ((pts[i][0] - pts[i - 1][0]) * k) / 20;
      const y = pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * k) / 20;
      if (x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1) return true;
    }
  }
  return false;
};
test('M5: кривая пересекает черту нормы у левого края — подпись уходит вправо и не задевает линию', () => {
  const h = { days: 30, closed: true, norm: 212000, spent: 300000, forecast: null,
    curve: [[1, 5000], [2, 150000], [3, 215000], [4, 230000], [20, 260000], [30, 300000]] };
  const c = curve(h);
  assert.ok(c.normText, 'место подписи названо');
  assert.equal(hits(c, c.normText), false);
  assert.equal(c.normText.anchor, 'end');
});
test('M5: линия далеко от подписи — подпись у левого края, как была', () => {
  const t = curve(NOW).normText;
  assert.equal(t.anchor, 'start');
  assert.equal(t.x, BOX.left + 4);
});
