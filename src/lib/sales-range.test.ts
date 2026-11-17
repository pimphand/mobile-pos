/// <reference types="jest" />

import { salesDateRange } from './sales-range';

test('hari ini memakai awal dan akhir hari lokal', () => {
  const now = new Date(2026, 10, 15, 10, 30, 0);
  const range = salesDateRange('today', now);
  const start = new Date(range.start_date!);
  const end = new Date(range.end_date!);

  expect(start.getFullYear()).toBe(2026);
  expect(start.getMonth()).toBe(10);
  expect(start.getDate()).toBe(15);
  expect(start.getHours()).toBe(0);
  expect(start.getMinutes()).toBe(0);

  expect(end.getFullYear()).toBe(2026);
  expect(end.getMonth()).toBe(10);
  expect(end.getDate()).toBe(15);
  expect(end.getHours()).toBe(23);
  expect(end.getMinutes()).toBe(59);
  expect(end.getSeconds()).toBe(59);
  expect(end.getMilliseconds()).toBe(999);
});

test('tujuh hari mencakup hari ini dan enam hari sebelumnya', () => {
  const range = salesDateRange('week', new Date(2026, 10, 15, 10, 30, 0));
  const start = new Date(range.start_date!);
  const end = new Date(range.end_date!);

  expect(start.getDate()).toBe(9);
  expect(start.getHours()).toBe(0);
  expect(end.getDate()).toBe(15);
  expect(end.getHours()).toBe(23);
});

test('semua rentang tidak mengirim batas tanggal', () => {
  expect(salesDateRange('all')).toEqual({});
});
