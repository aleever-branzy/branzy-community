// Раскладка коллажа из нескольких картинок: сетка в 6 колонок, у каждой
// ячейки своя позиция и размах. Одинаковая логика есть в native-версии
// (native_app_branzy/features/chats/components/collageLayout.ts).

export function buildCollageLayout(count) {
  const cols = 6;
  if (count === 2) {
    return {
      cols, rows: 1, aspect: 1.6,
      cells: [
        { col: 0, row: 0, colSpan: 3, rowSpan: 1 },
        { col: 3, row: 0, colSpan: 3, rowSpan: 1 },
      ],
    };
  }
  if (count === 3) {
    return {
      cols, rows: 2, aspect: 1,
      cells: [
        { col: 0, row: 0, colSpan: 3, rowSpan: 2 },
        { col: 3, row: 0, colSpan: 3, rowSpan: 1 },
        { col: 3, row: 1, colSpan: 3, rowSpan: 1 },
      ],
    };
  }
  if (count === 4) {
    return {
      cols, rows: 2, aspect: 1,
      cells: [
        { col: 0, row: 0, colSpan: 3, rowSpan: 1 },
        { col: 3, row: 0, colSpan: 3, rowSpan: 1 },
        { col: 0, row: 1, colSpan: 3, rowSpan: 1 },
        { col: 3, row: 1, colSpan: 3, rowSpan: 1 },
      ],
    };
  }
  // 5+: ряды по три, неполный последний ряд растягивается на всю ширину.
  const rows = Math.ceil(count / 3);
  const cells = [];
  for (let row = 0; row < rows; row += 1) {
    const inRow = Math.min(3, count - row * 3);
    const span = cols / inRow;
    for (let i = 0; i < inRow; i += 1) {
      cells.push({ col: i * span, row, colSpan: span, rowSpan: 1 });
    }
  }
  return { cols, rows, aspect: 3 / rows, cells };
}
