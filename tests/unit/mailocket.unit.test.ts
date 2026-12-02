import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { createMailocketCore } from '../../src/core/store';

const SAMPLE_IMG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/2wBDAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAB//2Q==';

describe('Mailocket Layer 1 — 10 Unit Test Suites & Fast-Check Fuzzing', () => {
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

    expect(snap.summary.weeks[0]?.days.length).toBe(7);
    expect(snap.summary.weeks[0]?.heartDaysCount).toBe(5);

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
});
