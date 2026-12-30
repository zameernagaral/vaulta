import {
  applyJarContribution,
  buildLiquidJarItem,
  clampCapsuleTilt,
  clampLiquidTilt,
  computeMeniscusGeometry,
  computeQuickTopUps,
  createStarterGoal,
  MAX_CAPSULE_TILT_DEG,
  MAX_LIQUID_TILT_DEG,
  normalizeJarTheme,
  summarizeLiquidJars,
} from '../src/services/liquidJars';
import { models } from '../src/services/model';
import { view } from '../src/services/summary';
import type { Cache } from '../src/services/cache';

describe('liquidJars service', () => {
  describe('clampLiquidTilt & clampCapsuleTilt', () => {
    it('suppresses tiny sensor jitter inside deadzone', () => {
      expect(clampLiquidTilt(0)).toBe(0);
      expect(clampLiquidTilt(0.03)).toBe(0);
      expect(clampLiquidTilt(-0.039)).toBe(0);
      expect(clampCapsuleTilt(0.02)).toBe(0);
    });

    it('clamps velocity to safe tilt bounds', () => {
      expect(clampLiquidTilt(0.5)).toBe(7);
      expect(clampLiquidTilt(5)).toBe(MAX_LIQUID_TILT_DEG);
      expect(clampLiquidTilt(-5)).toBe(-MAX_LIQUID_TILT_DEG);

      expect(clampCapsuleTilt(0.4)).toBe(2);
      expect(clampCapsuleTilt(4)).toBe(MAX_CAPSULE_TILT_DEG);
      expect(clampCapsuleTilt(-4)).toBe(-MAX_CAPSULE_TILT_DEG);
    });

    it('returns 0 for non-finite inputs', () => {
      expect(clampLiquidTilt(Number.NaN)).toBe(0);
      expect(clampLiquidTilt(Number.POSITIVE_INFINITY)).toBe(0);
      expect(clampCapsuleTilt(Number.NEGATIVE_INFINITY)).toBe(0);
    });
  });

  describe('computeMeniscusGeometry', () => {
    it('handles empty and full capsules cleanly', () => {
      const empty = computeMeniscusGeometry(0, 8, 60, 100);
      expect(empty.isEmpty).toBe(true);
      expect(empty.isCapped).toBe(false);
      expect(empty.fillY).toBe(100);

      const full = computeMeniscusGeometry(1.4, -10, 60, 100);
      expect(full.isEmpty).toBe(false);
      expect(full.isCapped).toBe(true);
      expect(full.fillY).toBe(0);
    });

    it('computes flat and tilted meniscus endpoints within bounds', () => {
      const flat = computeMeniscusGeometry(0.5, 0, 80, 120);
      expect(flat.fillY).toBe(60);
      expect(flat.leftY).toBe(60);
      expect(flat.rightY).toBe(60);

      const tiltedRight = computeMeniscusGeometry(0.5, 10, 80, 120);
      expect(tiltedRight.leftY).toBeLessThan(60);
      expect(tiltedRight.rightY).toBeGreaterThan(60);
      expect(tiltedRight.leftY + tiltedRight.rightY).toBeCloseTo(120, 5);

      const tiltedLeft = computeMeniscusGeometry(0.5, -10, 80, 120);
      expect(tiltedLeft.leftY).toBeGreaterThan(60);
      expect(tiltedLeft.rightY).toBeLessThan(60);
    });
  });

  describe('normalizeJarTheme', () => {
    it('keeps valid themes and defaults unknown or legacy metal to champagne', () => {
      expect(normalizeJarTheme('emerald')).toBe('emerald');
      expect(normalizeJarTheme('cobalt')).toBe('cobalt');
      expect(normalizeJarTheme('amber')).toBe('amber');
      expect(normalizeJarTheme('rose')).toBe('rose');
      expect(normalizeJarTheme('champagne')).toBe('champagne');
      expect(normalizeJarTheme('metal')).toBe('champagne');
      expect(normalizeJarTheme(null)).toBe('champagne');
      expect(normalizeJarTheme('unknown-hue')).toBe('champagne');
    });
  });

  describe('computeQuickTopUps', () => {
    it('returns sensible presets and a finishing option when near target', () => {
      expect(computeQuickTopUps(0)).toEqual([50_000, 100_000]);
      expect(computeQuickTopUps(30_000)).toEqual([30_000, 50_000]);
      expect(computeQuickTopUps(120_000)).toEqual([50_000, 100_000, 120_000]);
      expect(computeQuickTopUps(500_000)).toEqual([50_000, 100_000, 250_000]);
    });
  });

  describe('buildLiquidJarItem', () => {
    it('classifies empty, filling, almost, funded, and overfunded goals', () => {
      const empty = buildLiquidJarItem(
        'g1',
        {
          title: 'Emergency Fund',
          targetPaise: 100_000,
          savedPaise: 0,
          targetDate: null,
          color: 'emerald',
          icon: 'shield',
        },
        '2026-12-19',
      );
      expect(empty.status).toBe('empty');
      expect(empty.statusLabel).toBe('Ready to fill');
      expect(empty.fillRatio).toBe(0);
      expect(empty.remainingPaise).toBe(100_000);

      const filling = buildLiquidJarItem(
        'g2',
        {
          title: 'Gadget Fund',
          targetPaise: 100_000,
          savedPaise: 45_000,
          targetDate: '2026-12-29',
          color: 'metal',
          icon: 'devices',
        },
        '2026-12-19',
      );
      expect(filling.status).toBe('filling');
      expect(filling.percent).toBe(45);
      expect(filling.theme).toBe('champagne');
      expect(filling.daysRemaining).toBe(10);
      expect(filling.dailyPacePaise).toBe(5_500);

      const almost = buildLiquidJarItem(
        'g3',
        {
          title: 'Trip',
          targetPaise: 100_000,
          savedPaise: 85_000,
          targetDate: null,
          color: 'cobalt',
          icon: 'flight',
        },
        '2026-12-19',
      );
      expect(almost.status).toBe('almost');
      expect(almost.statusLabel).toBe('Almost there');

      const overfunded = buildLiquidJarItem(
        'g4',
        {
          title: 'Reserve',
          targetPaise: 100_000,
          savedPaise: 125_000,
          targetDate: null,
          color: 'amber',
          icon: 'savings',
        },
        '2026-12-19',
      );
      expect(overfunded.status).toBe('funded');
      expect(overfunded.fillRatio).toBe(1);
      expect(overfunded.percent).toBe(125);
      expect(overfunded.remainingPaise).toBe(0);
      expect(overfunded.overflowPaise).toBe(25_000);
    });
  });

  describe('summarizeLiquidJars', () => {
    it('handles empty list cleanly', () => {
      const summary = summarizeLiquidJars([], '2026-12-19');
      expect(summary).toEqual({
        jars: [],
        totalSavedPaise: 0,
        totalTargetPaise: 0,
        totalRemainingPaise: 0,
        overallFillRatio: 0,
        overallPercent: 0,
        fundedCount: 0,
        activeCount: 0,
        totalCount: 0,
      });
    });

    it('syncs savedPaise live from a linked bank account like Indian Bank EF', () => {
      const summary = summarizeLiquidJars(
        [
          {
            id: 'g_ib',
            data: {
              title: 'Indian Bank EF',
              targetPaise: 5_000_000,
              savedPaise: 100_000, // stale manual value should be overridden by account balance
              targetDate: null,
              color: 'emerald',
              icon: 'shield',
              linkedAccountId: 'acc_ib',
            },
          },
        ],
        '2026-12-19',
        [
          {
            id: 'acc_ib',
            data: {
              name: 'Indian Bank EF',
              type: 'emergency',
              openingBalance: 0,
              balance: 2_500_000,
              accentTheme: 'emerald-vault',
              sortOrder: 0,
              isArchived: false,
            },
          },
        ],
      );

      expect(summary.jars[0].savedPaise).toBe(2_500_000);
      expect(summary.jars[0].percent).toBe(50);
      expect(summary.jars[0].linkedAccountId).toBe('acc_ib');
      expect(summary.jars[0].linkedAccountName).toBe('Indian Bank EF');
      expect(summary.totalSavedPaise).toBe(2_500_000);
    });

    it('sorts active jars closest-to-funded first, followed by funded jars, and sums totals', () => {
      const summary = summarizeLiquidJars(
        [
          {
            id: 'g_done',
            data: {
              title: 'Bike',
              targetPaise: 100_000,
              savedPaise: 100_000,
              targetDate: null,
              color: 'rose',
              icon: 'savings',
            },
          },
          {
            id: 'g_low',
            data: {
              title: 'Emergency Fund',
              targetPaise: 500_000,
              savedPaise: 100_000,
              targetDate: null,
              color: 'emerald',
              icon: 'shield',
            },
          },
          {
            id: 'g_high',
            data: {
              title: 'Gadget Fund',
              targetPaise: 200_000,
              savedPaise: 160_000,
              targetDate: null,
              color: 'champagne',
              icon: 'devices',
            },
          },
        ],
        '2026-12-19',
      );

      expect(summary.jars.map((j) => j.id)).toEqual(['g_high', 'g_low', 'g_done']);
      expect(summary.totalSavedPaise).toBe(360_000);
      expect(summary.totalTargetPaise).toBe(800_000);
      expect(summary.totalRemainingPaise).toBe(440_000);
      expect(summary.overallFillRatio).toBeCloseTo(0.45, 5);
      expect(summary.overallPercent).toBe(45);
      expect(summary.fundedCount).toBe(1);
      expect(summary.activeCount).toBe(2);
      expect(summary.totalCount).toBe(3);
    });
  });

  describe('applyJarContribution & createStarterGoal', () => {
    it('adds positive integer paise and rejects invalid amounts', () => {
      const starter = createStarterGoal('emergency');
      expect(() => models.goals.parse(starter)).not.toThrow();
      expect(starter.title).toBe('Emergency Fund');
      expect(starter.color).toBe('emerald');

      const gadget = createStarterGoal('gadget');
      expect(() => models.goals.parse(gadget)).not.toThrow();
      expect(gadget.title).toBe('Gadget Fund');

      const updated = applyJarContribution(starter, 50_000);
      expect(updated.savedPaise).toBe(50_000);

      expect(() => applyJarContribution(starter, 0)).toThrow();
      expect(() => applyJarContribution(starter, -100)).toThrow();
      expect(() => applyJarContribution(starter, 12.5)).toThrow();
    });
  });

  describe('summary integration', () => {
    it('exposes liquidJars inside view(cache)', () => {
      const rows = [
        {
          id: 'g1',
          data: createStarterGoal('gadget'),
        },
      ];
      const fakeCache = {
        uid: 'u1',
        period: '2026-12',
        ready: true,
        list: (kind: string) => (kind === 'goals' ? rows : []),
      } as unknown as Cache;

      const s = view(fakeCache);
      expect(s.liquidJars.totalCount).toBe(1);
      expect(s.liquidJars.jars[0].title).toBe('Gadget Fund');
    });
  });
});
