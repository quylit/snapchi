import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import {
  TRIAL_MAX_EXPENSES,
  generateLicenseKey,
  normalizeTag,
  verifyLicenseKey,
} from '../../src/core/license';
import { createMailocketCore } from '../../src/core/store';

const SAMPLE_IMG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/2wBDAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAB//2Q==';

describe('Mailocket Layer 1 — 16 Unit Test Suites & Fast-Check Fuzzing (V1.2)', () => {
  it('Bo 1: Parser tien thong minh tieng Viet & bien tu choi', () => {
    const core = createMailocketCore({ forceMemoryStorage: true });

    const validCases: Array<[string, number]> = [
      ['800k', 800_000],
      ['45.5k', 45_500],
      ['45,5k', 45_500],
      ['45k5', 45_500],
      ['1.2tr', 1_200_000],
      ['1,2tr', 1_200_000],
      ['1m2', 1_200_000],
      ['1tr2', 1_200_000],
      ['50000', 50_000],
      ['50.000 đ', 50_000],
    ];

    for (const [raw, expected] of validCases) {
      const res = core.parseAmountInput(raw);
      expect(res.ok, `Expected "${raw}" to be valid`).toBe(true);
      if (res.ok) {
        expect(res.amount).toBe(expected);
      }
    }

    const invalidCases = ['', '   ', '0', '-50k', 'abc', '100000000000', 'NaN'];
    for (const raw of invalidCases) {
      const res = core.parseAmountInput(raw);
      expect(res.ok, `Expected "${raw}" to be rejected`).toBe(false);
    }
  });

  it('Bo 2: Dinh dang hien thi tien VND (compact & full)', () => {
    const core = createMailocketCore({ forceMemoryStorage: true });

    expect(core.formatCompactVnd(800_000)).toBe('800k');
    expect(core.formatCompactVnd(45_500)).toBe('45,5k');
    expect(core.formatCompactVnd(1_200_000)).toBe('1,2tr');
    expect(core.formatCompactVnd(0)).toBe('0đ');

    expect(core.formatFullVnd(800_000)).toBe('800.000 đ');
    expect(core.formatFullVnd(45_500)).toBe('45.500 đ');
    expect(core.formatFullVnd(1_200_000)).toBe('1.200.000 đ');
  });

  it('Bo 3: Cong don Ngay / Tuan (Thu 2 - Chu nhat) / Thang & stepSimulation(86400)', async () => {
    const wedToday = new Date(2026, 11, 9, 10, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: wedToday, forceMemoryStorage: true });
    await core.init();

    const friLastWeek = new Date(2026, 11, 4, 12, 0, 0).getTime();
    const sunLastWeekEnd = new Date(2026, 11, 6, 23, 59, 0).getTime();
    const monThisWeekStart = new Date(2026, 11, 7, 0, 1, 0).getTime();

    await core.addExpense({
      amount: 100_000,
      compactAmountLabel: core.formatCompactVnd(100_000),
      note: 'Thu 6 tuan truoc',
      category: 'FOOD',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
      createdAt: friLastWeek,
    });
    await core.addExpense({
      amount: 200_000,
      compactAmountLabel: core.formatCompactVnd(200_000),
      note: 'Chu nhat 23:59',
      category: 'SHOPPING',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
      createdAt: sunLastWeekEnd,
    });
    await core.addExpense({
      amount: 300_000,
      compactAmountLabel: core.formatCompactVnd(300_000),
      note: 'Thu Hai 00:01',
      category: 'TRANSPORT',
      captionPosition: 'BOTTOM',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
      createdAt: monThisWeekStart,
    });
    await core.addExpense({
      amount: 400_000,
      compactAmountLabel: core.formatCompactVnd(400_000),
      note: 'Hom nay 10:00',
      category: 'BUBBLE_TEA',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
      createdAt: wedToday,
    });

    const snapBefore = core.getSnapshot();
    expect(snapBefore.summary.totals.day).toBe(400_000);
    expect(snapBefore.summary.totals.week).toBe(700_000);
    expect(snapBefore.summary.totals.month).toBe(1_000_000);

    core.stepSimulation(86_400);
    const snapAfter = core.getSnapshot();
    expect(snapAfter.summary.totals.day).toBe(0);
    expect(snapAfter.summary.totals.week).toBe(700_000);
    expect(snapAfter.summary.totals.month).toBe(1_000_000);
  });

  it('Bo 4: Nguong canh bao Han muc thang (UNSET / OK / WARN_80 / OVER_100 & ACK)', async () => {
    const now = new Date(2026, 11, 10, 9, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: now, forceMemoryStorage: true });
    await core.init();

    expect(core.getSnapshot().summary.budgetStatus).toBe('UNSET');

    await core.setMonthlyBudget(5_000_000);
    await core.addExpense({
      amount: 3_999_000,
      compactAmountLabel: core.formatCompactVnd(3_999_000),
      note: 'Chi duoi 80%',
      category: 'SHOPPING',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
    });
    const okSnap = core.getSnapshot();
    expect(okSnap.summary.budgetStatus).toBe('OK');
    expect(okSnap.summary.budgetStatus === 'OVER_100' && !okSnap.budgetAlarmAcknowledged).toBe(false);

    await core.addExpense({
      amount: 1_000,
      compactAmountLabel: core.formatCompactVnd(1_000),
      note: 'Cham moc 80%',
      category: 'OTHER',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
    });
    expect(core.getSnapshot().summary.budgetStatus).toBe('WARN_80');

    await core.addExpense({
      amount: 1_000_000,
      compactAmountLabel: core.formatCompactVnd(1_000_000),
      note: 'Cham 100%',
      category: 'FOOD',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
    });
    expect(core.getSnapshot().summary.budgetStatus).toBe('OVER_100');

    await core.addExpense({
      amount: 200_000,
      compactAmountLabel: core.formatCompactVnd(200_000),
      note: 'Vuot 104%',
      category: 'FOOD',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
    });
    const overSnap = core.getSnapshot();
    expect(overSnap.summary.budgetStatus).toBe('OVER_100');
    expect(overSnap.budgetAlarmAcknowledged).toBe(false);

    core.acknowledgeBudgetAlarm();
    expect(core.getSnapshot().budgetAlarmAcknowledged).toBe(true);
  });

  it('Bo 5: Khong gioi han 3 anh/ngay (12 khoan cung ngay) & Sua/Xoa nhat quan', async () => {
    const now = new Date(2026, 11, 12, 8, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: now, forceMemoryStorage: true });
    await core.init();

    const createdIds: string[] = [];
    let expectedTotal = 0;
    for (let i = 1; i <= 12; i++) {
      const amt = i === 3 ? 100_000 : i * 10_000;
      expectedTotal += amt;
      const item = await core.addExpense({
        amount: amt,
        compactAmountLabel: core.formatCompactVnd(amt),
        note: `Khoan thu ${i}`,
        category: 'FOOD',
        captionPosition: 'CENTER',
        imageDataUrl: SAMPLE_IMG,
        bakedImageDataUrl: SAMPLE_IMG,
        createdAt: now + i * 1000,
      });
      createdIds.push(item.id);
    }

    expect(core.getSnapshot().expenses.length).toBe(12);
    expect(core.getSnapshot().summary.totals.day).toBe(expectedTotal);

    await core.updateExpense(createdIds[2]!, {
      amount: 250_000,
      compactAmountLabel: core.formatCompactVnd(250_000),
      note: 'Khoan thu 3 da sua',
      category: 'SHOPPING',
      captionPosition: 'BOTTOM',
      bakedImageDataUrl: SAMPLE_IMG,
    });
    expectedTotal = expectedTotal - 100_000 + 250_000;
    expect(core.getSnapshot().summary.totals.day).toBe(expectedTotal);

    await core.deleteExpense(createdIds[4]!);
    expectedTotal -= 50_000;
    expect(core.getSnapshot().expenses.length).toBe(11);
    expect(core.getSnapshot().summary.totals.day).toBe(expectedTotal);
  });

  it('Bo 6: Sao luu & Khoi phuc .json (zod + MERGE/REPLACE + khong lo geminiApiKey)', async () => {
    const now = new Date(2026, 11, 15, 10, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: now, forceMemoryStorage: true });
    await core.init();
    await core.setGeminiApiKey('AIzaSySecretKeyDoNotExport123');

    const e1 = await core.addExpense({
      amount: 120_000,
      compactAmountLabel: core.formatCompactVnd(120_000),
      note: 'An trua',
      category: 'FOOD',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
    });

    const exportedRaw = core.exportBackupJson();
    expect(exportedRaw).not.toContain('AIzaSySecretKeyDoNotExport123');
    expect(exportedRaw).not.toContain('geminiApiKey');
    const parsedBackup = JSON.parse(exportedRaw);
    expect(parsedBackup.schemaVersion).toBe(1);

    const mergePayload = JSON.stringify({
      ...parsedBackup,
      expenses: [
        ...parsedBackup.expenses,
        {
          ...parsedBackup.expenses[0],
          id: 'new_unique_expense_2',
          amount: 80_000,
          compactAmountLabel: '80k',
          note: 'Ca phe chieu',
        },
      ],
    });

    const mergeRes = await core.importBackupJson(mergePayload, 'MERGE');
    expect(mergeRes.importedCount).toBe(1);
    expect(mergeRes.totalCount).toBe(2);
    expect(core.getSnapshot().expenses.length).toBe(2);
    expect(core.getSnapshot().summary.totals.day).toBe(200_000);

    const replacePayload = JSON.stringify({
      ...parsedBackup,
      expenses: [
        {
          ...parsedBackup.expenses[0],
          id: 'replaced_only_1',
          amount: 350_000,
          compactAmountLabel: '350k',
          note: 'Chi duy nhat khoan nay',
        },
      ],
    });
    const replaceRes = await core.importBackupJson(replacePayload, 'REPLACE');
    expect(replaceRes.importedCount).toBe(1);
    expect(replaceRes.totalCount).toBe(1);
    expect(core.getSnapshot().expenses.length).toBe(1);
    expect(core.getSnapshot().expenses[0]?.id).toBe('replaced_only_1');
    expect(e1.id).toBeTruthy();

    const invalidPayloads = [
      '{not valid json',
      JSON.stringify({ schemaVersion: 99, expenses: [] }),
      JSON.stringify({
        schemaVersion: 1,
        expenses: [{ id: 'bad', amount: -5000, note: 'Am tien' }],
      }),
    ];
    for (const bad of invalidPayloads) {
      const badRes = await core.importBackupJson(bad, 'REPLACE');
      expect(badRes.importedCount).toBe(0);
      expect(core.getSnapshot().expenses.length).toBe(1);
      expect(core.getSnapshot().expenses[0]?.id).toBe('replaced_only_1');
    }
  });

  it('Bo 7: Doc hoa don OCR & Fallback < 1.5s', async () => {
    const core = createMailocketCore({ forceMemoryStorage: true });
    await core.init();

    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ amount: 125_000, note: 'Cà phê muối', category: 'BUBBLE_TEA' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const okRes = await core.scanReceipt(SAMPLE_IMG, {
        ocrEndpoint: 'http://127.0.0.1:8101/ocr',
        timeoutMs: 1200,
      });
      expect(okRes.ok).toBe(true);
      if (okRes.ok) {
        expect(okRes.data.amount).toBe(125_000);
        expect(okRes.data.note).toBe('Cà phê muối');
        expect(okRes.data.category).toBe('BUBBLE_TEA');
      }

      globalThis.fetch = vi.fn().mockResolvedValueOnce(new Response('Internal Error', { status: 500 }));
      const err500 = await core.scanReceipt(SAMPLE_IMG, {
        ocrEndpoint: 'http://127.0.0.1:8101/ocr',
        timeoutMs: 1200,
      });
      expect(err500.ok).toBe(false);
      if (!err500.ok) {
        expect(err500.status).toBe('FALLBACK_MANUAL');
      }

      globalThis.fetch = vi.fn().mockImplementationOnce(
        (_url, init?: RequestInit) =>
          new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
              resolve(new Response(JSON.stringify({ amount: 50_000, note: 'Slow', category: 'FOOD' })));
            }, 2500);
            init?.signal?.addEventListener('abort', () => {
              clearTimeout(timer);
              reject(new DOMException('Aborted', 'AbortError'));
            });
          })
      );
      const t0 = performance.now();
      const slowRes = await core.scanReceipt(SAMPLE_IMG, {
        ocrEndpoint: 'http://127.0.0.1:8101/ocr',
        timeoutMs: 1200,
      });
      const elapsed = performance.now() - t0;
      expect(slowRes.ok).toBe(false);
      if (!slowRes.ok) {
        expect(slowRes.status).toBe('FALLBACK_MANUAL');
      }
      expect(elapsed).toBeLessThan(1500);

      globalThis.fetch = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'));
      const netErr = await core.scanReceipt(SAMPLE_IMG, {
        ocrEndpoint: 'http://127.0.0.1:8101/ocr',
        timeoutMs: 1200,
      });
      expect(netErr.ok).toBe(false);
      if (!netErr.ok) {
        expect(netErr.status).toBe('FALLBACK_MANUAL');
      }
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('Bo 8: Property-Based Fuzzing (fast-check, numRuns: 500)', async () => {
    const core = createMailocketCore({ forceMemoryStorage: true });
    await core.init();

    fc.assert(
      fc.property(fc.integer({ min: 1_000, max: 500_000_000 }), (n) => {
        const full = core.formatFullVnd(n);
        const parsedFull = core.parseAmountInput(full);
        expect(parsedFull.ok).toBe(true);
        if (parsedFull.ok) {
          expect(parsedFull.amount).toBe(n);
        }
        const compact = core.formatCompactVnd(n);
        const parsedCompact = core.parseAmountInput(compact);
        expect(parsedCompact.ok).toBe(true);
        if (parsedCompact.ok) {
          expect(Number.isFinite(parsedCompact.amount)).toBe(true);
        }
      }),
      { numRuns: 500 }
    );

    const edgeStrings = ['', '   ', '🎀💖🌸', '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', 'Đ'.repeat(2000)];
    for (const s of edgeStrings) {
      expect(typeof core.parseAmountInput(s).ok).toBe('boolean');
      await core.setMotto(s);
      await core.addSmallWin(s);
      expect((await core.importBackupJson(s, 'MERGE')).importedCount).toBe(0);
    }

    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 2000 }), async (s) => {
        const parsed = core.parseAmountInput(s);
        expect(typeof parsed.ok).toBe('boolean');
        await core.setMotto(s);
        await core.addSmallWin(s);
        await core.addCategory(s, 'STAR');
        const imp = await core.importBackupJson(s, 'MERGE');
        expect(typeof imp.importedCount).toBe('number');
      }),
      { numRuns: 500 }
    );

    const categories = ['FOOD', 'SHOPPING', 'TRANSPORT', 'BUBBLE_TEA', 'OTHER'] as const;
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            amount: fc.integer({ min: 1_000, max: 5_000_000 }),
            catIdx: fc.integer({ min: 0, max: 4 }),
          }),
          { minLength: 0, maxLength: 15 }
        ),
        async (rows) => {
          const baseTime = new Date(2026, 11, 15, 12, 0, 0).getTime();
          const c = createMailocketCore({ initialSimTime: baseTime, forceMemoryStorage: true });
          await c.init();
          for (const row of rows) {
            await c.addExpense({
              amount: row.amount,
              compactAmountLabel: c.formatCompactVnd(row.amount),
              note: 'Fuzz',
              category: categories[row.catIdx]!,
              captionPosition: 'CENTER',
              imageDataUrl: SAMPLE_IMG,
              bakedImageDataUrl: SAMPLE_IMG,
            });
          }
          const snap = c.getSnapshot();
          const sumBreakdown = snap.summary.breakdown.reduce((acc, b) => acc + b.amount, 0);
          expect(sumBreakdown).toBe(snap.summary.totals.month);
        }
      ),
      { numRuns: 500 }
    );

    // Seeded anti-hardcode invariant #1: random cycleStartDay (1..28) & cross-month timestamps
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 28 }),
        fc.array(
          fc.record({
            dayOffset: fc.integer({ min: -25, max: 25 }),
            amount: fc.integer({ min: 2_000, max: 1_500_000 }),
          }),
          { minLength: 1, maxLength: 12 }
        ),
        async (cycleDay, items) => {
          const anchor = new Date(2026, 11, 14, 12, 0, 0).getTime();
          const c = createMailocketCore({ initialSimTime: anchor, forceMemoryStorage: true });
          await c.init();
          await c.setCycleStartDay(cycleDay);
          for (const it of items) {
            await c.addExpense({
              amount: it.amount,
              compactAmountLabel: c.formatCompactVnd(it.amount),
              note: 'Seeded cycle fuzz',
              category: 'FOOD',
              captionPosition: 'CENTER',
              imageDataUrl: SAMPLE_IMG,
              bakedImageDataUrl: SAMPLE_IMG,
              createdAt: anchor + it.dayOffset * 86_400_000,
            });
          }
          const snap = c.getSnapshot();
          const breakdownSum = snap.summary.breakdown.reduce((acc, b) => acc + b.amount, 0);
          const calendarSum = snap.summary.heartCalendarDays.reduce((acc, d) => acc + d.totalAmount, 0);
          expect(breakdownSum).toBe(snap.summary.totals.month);
          expect(calendarSum).toBe(snap.summary.totals.month);
        }
      ),
      { seed: 20261202, numRuns: 120 }
    );

    // Seeded anti-hardcode invariant #2: dynamic category add & delete never loses total VND
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: 5_000, max: 900_000 }), { minLength: 2, maxLength: 10 }),
        async (amounts) => {
          const anchor = new Date(2026, 11, 18, 9, 0, 0).getTime();
          const c = createMailocketCore({ initialSimTime: anchor, forceMemoryStorage: true });
          await c.init();
          const added = await c.addCategory('Nhóm Fuzz Tạm', 'GIFT');
          expect(added.ok).toBe(true);
          const customId = added.ok ? added.category.id : 'OTHER';
          let expectedSum = 0;
          for (let i = 0; i < amounts.length; i++) {
            const amt = amounts[i]!;
            expectedSum += amt;
            await c.addExpense({
              amount: amt,
              compactAmountLabel: c.formatCompactVnd(amt),
              note: `Fuzz ${i}`,
              category: i % 2 === 0 ? customId : 'SHOPPING',
              captionPosition: 'CENTER',
              imageDataUrl: SAMPLE_IMG,
              bakedImageDataUrl: SAMPLE_IMG,
            });
          }
          const del = await c.deleteCategory(customId);
          expect(del.ok).toBe(true);
          const snap = c.getSnapshot();
          expect(snap.expenses.length).toBe(amounts.length);
          expect(snap.summary.totals.month).toBe(expectedSum);
          expect(snap.summary.breakdown.reduce((acc, b) => acc + b.amount, 0)).toBe(expectedSum);
        }
      ),
      { seed: 20261203, numRuns: 120 }
    );
  });

  it('Bo 9: Lich Trai Tim (HeartDayCell), Tuan 1..4, getExpensesForDate & MonthlyHabitStats', async () => {
    const nov10 = new Date(2026, 10, 10, 12, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: nov10, forceMemoryStorage: true });
    await core.init();
    await core.setMonthlyBudget(3_000_000);

    const dayAmounts: Array<[number, number]> = [
      [1, 80_000],
      [2, 90_000],
      [3, 150_000],
      [5, 60_000],
      [6, 70_000],
      [7, 50_000],
    ];
    for (const [day, amount] of dayAmounts) {
      await core.addExpense({
        amount,
        compactAmountLabel: core.formatCompactVnd(amount),
        note: `Ngay ${day}`,
        category: 'FOOD',
        captionPosition: 'CENTER',
        imageDataUrl: SAMPLE_IMG,
        bakedImageDataUrl: SAMPLE_IMG,
        createdAt: new Date(2026, 10, day, 10, 0, 0).getTime(),
      });
    }

    const snap = core.getSnapshot();
    const cells = snap.summary.heartCalendarDays;
    expect(cells.length).toBe(30);

    expect(cells[0]?.status).toBe('WITHIN_BUDGET');
    expect(cells[0]?.heartLit).toBe(true);
    expect(cells[1]?.status).toBe('WITHIN_BUDGET');
    expect(cells[1]?.heartLit).toBe(true);
    expect(cells[2]?.status).toBe('OVER_DAILY');
    expect(cells[2]?.heartLit).toBe(false);
    expect(cells[3]?.status).toBe('EMPTY');
    expect(cells[3]?.heartLit).toBe(false);
    expect(cells[4]?.status).toBe('WITHIN_BUDGET');
    expect(cells[4]?.heartLit).toBe(true);
    expect(cells[5]?.heartLit).toBe(true);
    expect(cells[6]?.heartLit).toBe(true);

    expect(snap.summary.habitStats.recordedDaysCount).toBe(6);
    expect(snap.summary.habitStats.withinBudgetDaysCount).toBe(5);
    expect(snap.summary.habitStats.longestKeepWalletStreak).toBe(3);
    expect(typeof snap.summary.habitStats.currentKeepWalletStreak).toBe('number');

    expect(snap.summary.viewedWeek.days.length).toBe(7);
    expect(snap.summary.viewedWeek.keepWalletDaysCount).toBe(0);

    const day3Items = core.getExpensesForDate('2026-11-03');
    expect(day3Items.length).toBe(1);
    expect(day3Items[0]?.amount).toBe(150_000);

    await core.setMonthlyBudget(0);
    const snapUnset = core.getSnapshot();
    expect(snapUnset.summary.heartCalendarDays[0]?.status).toBe('RECORDED');
    expect(snapUnset.summary.heartCalendarDays[0]?.heartLit).toBe(true);
    expect(snapUnset.summary.heartCalendarDays[2]?.status).toBe('RECORDED');
    expect(snapUnset.summary.heartCalendarDays[2]?.heartLit).toBe(true);
  });

  it('Bo 10: Cau nhan dong luc (mottoVi), SmallWinItem & Tuong thich nguoc Sao luu JSON', async () => {
    const now = new Date(2026, 11, 20, 10, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: now, forceMemoryStorage: true });
    await core.init();

    await core.setMotto('   ');
    expect(core.getSnapshot().settings.mottoVi).toBe('Giữ ví xinh, sống nhẹ nhàng 🎀');

    const longMotto = 'A'.repeat(120);
    await core.setMotto(longMotto);
    expect(core.getSnapshot().settings.mottoVi.length).toBe(80);

    await core.addExpense({
      amount: 55_000,
      compactAmountLabel: core.formatCompactVnd(55_000),
      note: 'Pho bo',
      category: 'FOOD',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
    });

    const win = await core.addSmallWin('Nhịn được ly trà sữa');
    expect(win.id).toBeTruthy();
    expect(core.getSnapshot().summary.todaySmallWins.some((w) => w.text === 'Nhịn được ly trà sữa')).toBe(true);

    const backupV11 = core.exportBackupJson();
    const parsedV11 = JSON.parse(backupV11);
    expect(Array.isArray(parsedV11.smallWins)).toBe(true);
    expect(parsedV11.smallWins.length).toBe(1);
    expect(parsedV11.settings.mottoVi).toBe('A'.repeat(80));

    await core.deleteSmallWin(win.id);
    expect(core.getSnapshot().summary.todaySmallWins.length).toBe(0);
    expect(core.getSnapshot().summary.totals.day).toBe(55_000);

    const {
      smallWins: _omittedWins,
      settings: { mottoVi: _omittedMotto, ...legacySettings },
      ...legacyRoot
    } = parsedV11 as {
      smallWins?: unknown;
      settings: Record<string, unknown>;
      [key: string]: unknown;
    };
    const legacyBackup = JSON.stringify({
      ...legacyRoot,
      settings: { ...legacySettings, theme: 'PASTEL_PINK' },
    });
    const legacyRes = await core.importBackupJson(legacyBackup, 'REPLACE');
    expect(legacyRes.importedCount).toBe(1);
    expect(core.getSnapshot().settings.theme).toBe('PASTEL_PINK');
    expect(core.getSnapshot().settings.mottoVi).toBe('Giữ ví xinh, sống nhẹ nhàng 🎀');
  });

  it('Bo 11: Lich Tuan & Ky chuan Thu thuc te T2 -> CN (CR-06)', async () => {
    const wedDec2 = new Date(2026, 11, 2, 10, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: wedDec2, forceMemoryStorage: true });
    await core.init();

    const snap = core.getSnapshot();
    const cells = snap.summary.heartCalendarDays;
    expect(cells[0]?.dateKey).toBe('2026-12-01');
    expect(cells[0]?.weekdayShortVi).toBe('T3');
    expect(cells[0]?.weekdayIndex).toBe(1);
    expect(snap.summary.leadingEmptyCells).toBe(1);

    expect(cells[1]?.dateKey).toBe('2026-12-02');
    expect(cells[1]?.isToday).toBe(true);
    expect(cells[1]?.weekdayShortVi).toBe('T4');

    const wk0 = snap.summary.viewedWeek;
    expect(wk0.days.length).toBe(7);
    expect(wk0.days[0]?.dateKey).toBe('2026-11-30');
    expect(wk0.days[6]?.dateKey).toBe('2026-12-06');
    expect(wk0.days.map((d) => d.weekdayShortVi)).toEqual(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
    expect(wk0.isCurrentWeek).toBe(true);

    core.shiftViewedWeek(-1);
    const wkPrev = core.getSnapshot().summary.viewedWeek;
    expect(wkPrev.days[0]?.dateKey).toBe('2026-11-23');
    expect(wkPrev.days[6]?.dateKey).toBe('2026-11-29');
    expect(wkPrev.isCurrentWeek).toBe(false);

    core.shiftViewedWeek(1);
    expect(core.getSnapshot().summary.viewedWeek.days[0]?.dateKey).toBe('2026-11-30');
    expect(core.getSnapshot().summary.viewedWeek.isCurrentWeek).toBe(true);

    core.shiftViewedWeek(-1);
    expect(core.getSnapshot().summary.viewedWeek.isCurrentWeek).toBe(false);
    core.resetViewedWeekToToday();
    expect(core.getSnapshot().summary.viewedWeek.days[0]?.dateKey).toBe('2026-11-30');
    expect(core.getSnapshot().summary.viewedWeek.isCurrentWeek).toBe(true);
  });

  it('Bo 12: Chu ky chi tieu tuy chinh 1..28 ngay & Vat qua thang/nam (CR-07)', async () => {
    const dec15 = new Date(2026, 11, 15, 10, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: dec15, forceMemoryStorage: true });
    await core.init();
    await core.setCycleStartDay(10);
    await core.setMonthlyBudget(1_000_000);

    await core.addExpense({
      amount: 200_000,
      compactAmountLabel: core.formatCompactVnd(200_000),
      note: 'Truoc ky 09/12',
      category: 'FOOD',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
      createdAt: new Date(2026, 11, 9, 12, 0, 0).getTime(),
    });
    await core.addExpense({
      amount: 300_000,
      compactAmountLabel: core.formatCompactVnd(300_000),
      note: 'Dau ky 10/12',
      category: 'FOOD',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
      createdAt: new Date(2026, 11, 10, 9, 0, 0).getTime(),
    });
    await core.addExpense({
      amount: 500_000,
      compactAmountLabel: core.formatCompactVnd(500_000),
      note: 'Sang nam moi 05/01/2027',
      category: 'SHOPPING',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
      createdAt: new Date(2027, 0, 5, 14, 0, 0).getTime(),
    });

    const snap = core.getSnapshot();
    expect(snap.viewedMonthKey).toBe('2026-12');
    expect(snap.summary.leadingEmptyCells).toBe(3);
    expect(snap.summary.heartCalendarDays.length).toBe(31);
    expect(snap.summary.heartCalendarDays[0]?.dateKey).toBe('2026-12-10');
    expect(snap.summary.heartCalendarDays[0]?.weekdayShortVi).toBe('T5');
    expect(snap.summary.heartCalendarDays[30]?.dateKey).toBe('2027-01-09');
    expect(snap.summary.heartCalendarDays[30]?.weekdayShortVi).toBe('T7');
    expect(snap.summary.totals.month).toBe(800_000);
    expect(snap.summary.byCategory.FOOD).toBe(300_000);
    expect(snap.summary.byCategory.SHOPPING).toBe(500_000);
    expect(snap.summary.breakdown.reduce((acc, b) => acc + b.amount, 0)).toBe(800_000);
    expect(snap.summary.budgetUsedRatio).toBeCloseTo(0.8, 5);
    expect(snap.summary.budgetStatus).toBe('WARN_80');

    // Khi simTime = 02/12 (< 10) voi cycleStartDay = 10 -> ky hien hanh la 2026-11 (10/11 -> 09/12)
    const dec02 = new Date(2026, 11, 2, 10, 0, 0).getTime();
    const coreEarly = createMailocketCore({ initialSimTime: dec02, forceMemoryStorage: true });
    await coreEarly.init();
    await coreEarly.setCycleStartDay(10);
    const snapEarly = coreEarly.getSnapshot();
    expect(snapEarly.viewedMonthKey).toBe('2026-11');
    expect(snapEarly.summary.heartCalendarDays[0]?.dateKey).toBe('2026-11-10');
    expect(snapEarly.summary.heartCalendarDays[snapEarly.summary.heartCalendarDays.length - 1]?.dateKey).toBe(
      '2026-12-09'
    );

    // Clamp bien [1..28]
    await coreEarly.setCycleStartDay(0);
    expect(coreEarly.getSnapshot().settings.cycleStartDay).toBe(1);
    await coreEarly.setCycleStartDay(31);
    expect(coreEarly.getSnapshot().settings.cycleStartDay).toBe(28);
  });

  it('Bo 13: Ngay den do 1 cham & Doi dau lich (●/★/✿/✦/🎀) (CR-08, CR-09)', async () => {
    const dec02 = new Date(2026, 11, 2, 10, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: dec02, forceMemoryStorage: true });
    await core.init();
    await core.setMonthlyBudget(3_100_000);

    await core.addExpense({
      amount: 80_000,
      compactAmountLabel: core.formatCompactVnd(80_000),
      note: 'An sang',
      category: 'FOOD',
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
      createdAt: dec02,
    });

    const beforeToggle = core.getSnapshot().summary.heartCalendarDays;
    expect(beforeToggle[0]?.status).toBe('EMPTY');
    expect(beforeToggle[0]?.markerSymbol).toBe('○');
    expect(beforeToggle[1]?.status).toBe('WITHIN_BUDGET');
    expect(beforeToggle[1]?.heartLit).toBe(true);
    expect(beforeToggle[1]?.markerSymbol).toBe('●');
    expect(beforeToggle[1]?.isRedDay).toBe(false);

    await core.toggleRedDay('2026-12-02');
    const afterOn = core.getSnapshot().summary.heartCalendarDays[1]!;
    expect(afterOn.isRedDay).toBe(true);
    expect(afterOn.status).toBe('WITHIN_BUDGET');
    expect(afterOn.heartLit).toBe(true);

    await core.toggleRedDay('2026-12-02');
    expect(core.getSnapshot().summary.heartCalendarDays[1]?.isRedDay).toBe(false);

    await core.toggleRedDay('2026-12-02');
    await core.toggleRedDay('2026-12-05');
    await core.setSpendingMarker('STAR');
    const starCells = core.getSnapshot().summary.heartCalendarDays;
    expect(starCells[1]?.markerSymbol).toBe('★');
    expect(starCells[0]?.markerSymbol).toBe('○');
    expect(core.getSpendingMarkerSymbol('BOW')).toBe('🎀');

    await core.setCycleStartDay(5);
    const exported = JSON.parse(core.exportBackupJson());
    expect(exported.settings.cycleStartDay).toBe(5);
    expect(exported.settings.spendingMarker).toBe('STAR');
    expect(exported.redDays).toEqual(expect.arrayContaining(['2026-12-02', '2026-12-05']));

    const mergeRes = await core.importBackupJson(
      JSON.stringify({
        ...exported,
        redDays: ['2026-12-05', '2026-12-08'],
      }),
      'MERGE'
    );
    expect(mergeRes.totalCount).toBe(1);
    expect(core.getSnapshot().redDays.sort()).toEqual(['2026-12-02', '2026-12-05', '2026-12-08']);
  });

  it('Bo 14: Quan ly nhom chi tieu dong toi da 12 nhom & An toan xoa nhom (CR-09, CR-10)', async () => {
    const now = new Date(2026, 11, 10, 10, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: now, forceMemoryStorage: true });
    await core.init();

    const addDoc = await core.addCategory('Mua tài liệu', 'BOOK');
    expect(addDoc.ok).toBe(true);
    const docId = addDoc.ok ? addDoc.category.id : '';
    expect(core.getCategoryIconSymbol(docId)).toBe('📚');
    expect(core.getCategoryDisplay(docId).icon).toBe('📚');
    expect(core.getCategories().length).toBe(6);
    expect(core.getSnapshot().summary.breakdown.some((b) => b.category === docId)).toBe(true);
    expect(core.getSnapshot().summary.byCategory[docId]).toBe(0);

    // Them tiep 6 nhom de cham tran 12 nhom
    for (let i = 7; i <= 12; i++) {
      const r = await core.addCategory(`Nhóm thêm ${i}`, 'COFFEE');
      expect(r.ok).toBe(true);
    }
    expect(core.getCategories().length).toBe(12);
    const over13 = await core.addCategory('Nhóm thứ 13', 'GIFT');
    expect(over13.ok).toBe(false);

    // Xoa bot 1 nhom phu de thu them rong / trung ten
    const tempCat = core.getCategories().find((c) => c.name === 'Nhóm thêm 12')!;
    await core.deleteCategory(tempCat.id);
    expect((await core.addCategory('   ', 'STAR')).ok).toBe(false);
    expect((await core.addCategory('  ăn uống ', 'STAR')).ok).toBe(false);

    const renRes = await core.renameCategory('FOOD', 'Ăn sáng');
    expect(renRes.ok).toBe(true);
    expect(core.getCategories().find((c) => c.id === 'FOOD')?.isCustomName).toBe(true);

    await core.setCategoryIcon('BUBBLE_TEA', 'FLOWER');
    expect(core.getCategoryDisplay('BUBBLE_TEA').icon).toBe('✿');

    // Tao khoan chi 150k thuoc 'Mua tai lieu' roi xoa nhom -> chuyen ve OTHER, 0 mat tien
    await core.addExpense({
      amount: 150_000,
      compactAmountLabel: core.formatCompactVnd(150_000),
      note: 'Sach chuyen nganh',
      category: docId,
      captionPosition: 'CENTER',
      imageDataUrl: SAMPLE_IMG,
      bakedImageDataUrl: SAMPLE_IMG,
    });
    const delDoc = await core.deleteCategory(docId);
    expect(delDoc.ok).toBe(true);
    expect(delDoc.reassignedCount).toBe(1);
    expect(core.getSnapshot().expenses[0]?.category).toBe('OTHER');
    expect(core.getSnapshot().summary.totals.month).toBe(150_000);

    const delOther = await core.deleteCategory('OTHER');
    expect(delOther).toEqual({ ok: false, reassignedCount: 0 });

    await core.resetCategoriesToDefault();
    expect(core.getCategories().length).toBe(5);

    // Tuong thich nguoc file JSON V1.0/V1.1 cu chi co categoryIcons, chua co categories & language
    const baseExport = JSON.parse(core.exportBackupJson());
    const { categories: _omitCats, language: _omitLang, ...oldSettings } = baseExport.settings;
    const { redDays: _omitRed, smallWins: _omitWins, ...oldRoot } = baseExport;
    const legacyV10 = JSON.stringify({
      ...oldRoot,
      settings: {
        ...oldSettings,
        categoryIcons: {
          FOOD: 'COFFEE',
          SHOPPING: 'SHOPPING_BAG',
          TRANSPORT: 'SCOOTER',
          BUBBLE_TEA: 'MILK_TEA',
          OTHER: 'STAR',
        },
      },
    });
    const impLegacy = await core.importBackupJson(legacyV10, 'REPLACE');
    expect(impLegacy.importedCount).toBe(1);
    expect(core.getSnapshot().settings.language).toBe('VI');
    expect(core.getCategoryDisplay('FOOD').iconId).toBe('COFFEE');
  });

  it('Bo 15: Chuyen doi ngon ngu VI <-> EN & Bao toan ten nhom tu dat (CR-11)', async () => {
    const wedDec2 = new Date(2026, 11, 2, 10, 0, 0).getTime();
    const core = createMailocketCore({ initialSimTime: wedDec2, forceMemoryStorage: true });
    await core.init();

    expect(core.getSnapshot().settings.language).toBe('VI');
    await core.setLanguage('EN');
    const enSnap1 = core.getSnapshot();
    expect(enSnap1.settings.language).toBe('EN');
    expect(enSnap1.summary.viewedWeek.days.map((d) => d.weekdayShortVi)).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
    expect(['FOOD', 'SHOPPING', 'TRANSPORT', 'BUBBLE_TEA', 'OTHER'].map((id) => core.getCategoryDisplay(id).label)).toEqual([
      'Food',
      'Shopping',
      'Transport',
      'Bubble Tea',
      'Other',
    ]);

    const customCat = await core.addCategory('Mỹ phẩm', 'COSMETIC');
    expect(customCat.ok).toBe(true);
    const customId = customCat.ok ? customCat.category.id : '';
    await core.renameCategory('FOOD', 'Ăn sáng');

    expect(core.getCategoryDisplay(customId).label).toBe('Mỹ phẩm');
    expect(core.getCategoryDisplay('FOOD').label).toBe('Ăn sáng');
    expect(core.getCategoryDisplay('SHOPPING').label).toBe('Shopping');

    await core.setLanguage('VI');
    expect(core.getCategoryDisplay(customId).label).toBe('Mỹ phẩm');
    expect(core.getCategoryDisplay('FOOD').label).toBe('Ăn sáng');
    expect(core.getCategoryDisplay('SHOPPING').label).toBe('Mua sắm');

    await core.setLanguage('EN');
    const exportedEn = core.exportBackupJson();
    expect(JSON.parse(exportedEn).settings.language).toBe('EN');

    await core.setLanguage('VI');
    await core.importBackupJson(exportedEn, 'REPLACE');
    expect(core.getSnapshot().settings.language).toBe('EN');

    const parsed = JSON.parse(exportedEn);
    parsed.settings.language = undefined;
    await core.importBackupJson(JSON.stringify(parsed), 'REPLACE');
    expect(core.getSnapshot().settings.language).toBe('VI');
  });

  it('Bo 16: Nhan o nhap tien bo chu vi du vd: 800k (CR-12)', () => {
    const core = createMailocketCore({ forceMemoryStorage: true });

    const phVi = core.getAmountPlaceholder('VI');
    const phEn = core.getAmountPlaceholder('EN');
    expect(phVi).toBe('Nhập số tiền');
    expect(phEn).toBe('Amount');
    expect(phVi.toLowerCase()).not.toContain('vd:');
    expect(phVi.toLowerCase()).not.toContain('800k');
    expect(phEn.toLowerCase()).not.toContain('vd:');
    expect(phEn.toLowerCase()).not.toContain('800k');

    const errEmpty = core.parseAmountInput('');
    expect(errEmpty.ok).toBe(false);
    if (!errEmpty.ok) {
      expect(errEmpty.error.toLowerCase()).not.toContain('vd:');
      expect(errEmpty.error.toLowerCase()).not.toContain('800k');
    }

    expect(core.parseAmountInput('800k')).toMatchObject({ ok: true, amount: 800_000 });
    expect(core.parseAmountInput('45.5k')).toMatchObject({ ok: true, amount: 45_500 });
    expect(core.parseAmountInput('1.2tr')).toMatchObject({ ok: true, amount: 1_200_000 });
    expect(core.parseAmountInput('50000')).toMatchObject({ ok: true, amount: 50_000 });
  });

  it('Bo 17: Ma mo khoa offline PA 3 cho iOS PWA (sinh ma, xac thuc & tu choi ma sai)', () => {
    expect(TRIAL_MAX_EXPENSES).toBe(5);
    expect(normalizeTag('1951')).toBe('1951');
    expect(normalizeTag('ab')).toBe('ABXX');

    const key1 = generateLicenseKey('1951');
    const key2 = generateLicenseKey('minh');
    const keyPhone = generateLicenseKey('0981 641 951');
    expect(key1).toMatch(/^SNAP-1951-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    expect(key2).toMatch(/^SNAP-MINH-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    expect(keyPhone).toMatch(/^SNAP-0981641951-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);

    expect(verifyLicenseKey(key1)).toEqual({ ok: true, normalized: key1, tag: '1951' });
    expect(verifyLicenseKey(keyPhone)).toEqual({ ok: true, normalized: keyPhone, tag: '0981641951' });
    expect(verifyLicenseKey(keyPhone.replace(/-/g, ''))).toEqual({
      ok: true,
      normalized: keyPhone,
      tag: '0981641951',
    });
    expect(verifyLicenseKey(`  ${key1.toLowerCase()}  `)).toEqual({
      ok: true,
      normalized: key1,
      tag: '1951',
    });
    expect(verifyLicenseKey(key1.replace(/-/g, ''))).toEqual({
      ok: true,
      normalized: key1,
      tag: '1951',
    });

    expect(verifyLicenseKey('SNAP-1951-0000')).toEqual({ ok: false });
    expect(verifyLicenseKey('INVALID-KEY')).toEqual({ ok: false });
    expect(verifyLicenseKey('')).toEqual({ ok: false });
  });
});
