import { describe, expect, it } from 'vitest';
import {
  CombatTimeScale,
  type CombatTimeScaleSnapshot,
} from '../src/game/combat/CombatTimeScale.ts';

describe('PHASE CF-01B-1A: 独立 CombatTimeScale 表现时间通道核心测试', () => {
  describe('A. 正常时间', () => {
    it('1-2. 初始 scale 为 1、visualElapsedSec 为 0、isActive 为 false', () => {
      const ts = new CombatTimeScale();
      const snap = ts.getSnapshot();
      expect(snap.scale).toBe(1);
      expect(snap.visualElapsedSec).toBe(0);
      expect(snap.isActive).toBe(false);
      expect(snap.remainingSec).toBe(0);
      expect(snap.realDt).toBe(0);
      expect(snap.visualDt).toBe(0);
    });

    it('3-4. 正常 update 时 visualDt === realDt，多次 update 后 visualElapsedSec 精确累计', () => {
      const ts = new CombatTimeScale();
      const steps = [0.016, 0.016, 0.02, 0.008];
      let expected = 0;

      for (const dt of steps) {
        const snap = ts.update(dt);
        expected += dt;
        expect(snap.realDt).toBeCloseTo(dt, 10);
        expect(snap.visualDt).toBeCloseTo(dt, 10);
        expect(snap.scale).toBe(1);
        expect(snap.isActive).toBe(false);
        expect(snap.visualElapsedSec).toBeCloseTo(expected, 10);
      }
    });
  });

  describe('B. 顿帧基础', () => {
    it('5-8. 合法请求生效、visualDt 按 scale 缩放、visualElapsedSec 仅累计 visualDt、到期后恢复', () => {
      const ts = new CombatTimeScale({
        maxDurationSec: 0.095,
        minScale: 0.05,
        maxScale: 1.0,
        recoveryBlendSec: 0,
        retriggerCooldownSec: 0.14,
      });

      const accepted = ts.requestStop({ durationSec: 0.05, scale: 0.2, priority: 1 });
      expect(accepted).toBe(true);

      const s1 = ts.update(0.02);
      expect(s1.isActive).toBe(true);
      expect(s1.scale).toBeCloseTo(0.2, 10);
      expect(s1.realDt).toBeCloseTo(0.02, 10);
      expect(s1.visualDt).toBeCloseTo(0.004, 10);
      expect(s1.visualElapsedSec).toBeCloseTo(0.004, 10);
      expect(s1.remainingSec).toBeCloseTo(0.03, 10);

      const s2 = ts.update(0.02);
      expect(s2.isActive).toBe(true);
      expect(s2.scale).toBeCloseTo(0.2, 10);
      expect(s2.visualDt).toBeCloseTo(0.004, 10);
      expect(s2.visualElapsedSec).toBeCloseTo(0.008, 10);
      expect(s2.remainingSec).toBeCloseTo(0.01, 10);

      // 超出剩余 0.01s 后应立即恢复正常
      const s3 = ts.update(0.02);
      expect(s3.isActive).toBe(false);
      expect(s3.scale).toBe(1);
      expect(s3.remainingSec).toBe(0);
      expect(s3.visualDt).toBeCloseTo(0.02, 10);
      expect(s3.visualElapsedSec).toBeCloseTo(0.028, 10);
    });

    it('9-10. 有限正 scale 被严格钳制在 [minScale, 1.0]，不会出现死帧 0 或 >1 加速', () => {
      const ts = new CombatTimeScale({
        minScale: 0.08,
        maxScale: 1.0,
        recoveryBlendSec: 0,
        retriggerCooldownSec: 0,
      });

      expect(ts.requestStop({ durationSec: 0.04, scale: 0.01, priority: 1 })).toBe(true);
      const low = ts.update(0.01);
      expect(low.scale).toBeCloseTo(0.08, 10);
      expect(low.visualDt).toBeCloseTo(0.0008, 10);

      ts.reset();
      expect(ts.requestStop({ durationSec: 0.04, scale: 2.5, priority: 1 })).toBe(true);
      const high = ts.update(0.01);
      expect(high.scale).toBe(1);
      expect(high.visualDt).toBeCloseTo(0.01, 10);
    });
  });

  describe('C. 优先级与防无限叠加', () => {
    it('11-12. 高优先级可以替换低优先级，低优先级不能覆盖高优先级', () => {
      const ts = new CombatTimeScale({
        maxDurationSec: 0.095,
        recoveryBlendSec: 0,
        retriggerCooldownSec: 0.14,
      });

      expect(ts.requestStop({ durationSec: 0.05, scale: 0.4, priority: 2 })).toBe(true);
      expect(ts.requestStop({ durationSec: 0.06, scale: 0.1, priority: 1 })).toBe(false);
      const beforePreempt = ts.update(0.01);
      expect(beforePreempt.scale).toBeCloseTo(0.4, 10);

      // 高优先级抢占生效，替换为新的 scale 与持续时间
      expect(ts.requestStop({ durationSec: 0.05, scale: 0.1, priority: 5 })).toBe(true);
      const afterPreempt = ts.update(0.01);
      expect(afterPreempt.scale).toBeCloseTo(0.1, 10);
      expect(afterPreempt.remainingSec).toBeCloseTo(0.04, 10);

      // 低优先级仍被拒绝
      expect(ts.requestStop({ durationSec: 0.09, scale: 0.05, priority: 3 })).toBe(false);
      expect(ts.getSnapshot().scale).toBeCloseTo(0.1, 10);
    });

    it('13-14. 同优先级重复请求被拒，不同优先级抢占也不会将持续时间累加超过 maxDurationSec', () => {
      const ts = new CombatTimeScale({
        maxDurationSec: 0.08,
        recoveryBlendSec: 0,
        retriggerCooldownSec: 0.14,
      });

      expect(ts.requestStop({ durationSec: 0.07, scale: 0.2, priority: 2 })).toBe(true);
      expect(ts.requestStop({ durationSec: 0.07, scale: 0.1, priority: 2 })).toBe(false);
      expect(ts.getSnapshot().remainingSec).toBeCloseTo(0.07, 10);

      // 连续更高优先级替换，仍严格封顶 maxDurationSec = 0.08（非 0.07 + 0.08）
      expect(ts.requestStop({ durationSec: 0.5, scale: 0.15, priority: 3 })).toBe(true);
      expect(ts.getSnapshot().remainingSec).toBeCloseTo(0.08, 10);
      expect(ts.requestStop({ durationSec: 0.5, scale: 0.08, priority: 4 })).toBe(true);
      expect(ts.getSnapshot().remainingSec).toBeCloseTo(0.08, 10);
    });
  });

  describe('D. 基于真实时间的重触发节流', () => {
    it('15-17. 节流严格按 realDt 推进，即使顿帧期间 visualDt 极小也能按时结束，边界准确', () => {
      const ts = new CombatTimeScale({
        maxDurationSec: 0.095,
        minScale: 0.05,
        recoveryBlendSec: 0,
        retriggerCooldownSec: 0.12,
      });

      expect(ts.requestStop({ durationSec: 0.06, scale: 0.05, priority: 1 })).toBe(true);

      // 顿帧期间按真实时间推进 0.059s（视觉时间仅累计 0.059 * 0.05 = 0.00295s）
      const mid1 = ts.update(0.03);
      expect(mid1.isActive).toBe(true);
      const mid2 = ts.update(0.029);
      expect(mid2.isActive).toBe(true);
      expect(mid2.visualElapsedSec).toBeCloseTo(0.00295, 10);

      // 再推进 0.001s（总 realDt = 0.06s）：顿帧已结束，但节流剩余 0.06s
      const afterStop = ts.update(0.001);
      expect(afterStop.isActive).toBe(false);
      expect(afterStop.visualElapsedSec).toBeCloseTo(0.00395, 10);
      expect(ts.requestStop({ durationSec: 0.05, scale: 0.2, priority: 1 })).toBe(false);

      // 再过 0.059s（总 realDt = 0.119s < 0.12s）：仍在节流内，必须拒绝
      ts.update(0.059);
      expect(ts.requestStop({ durationSec: 0.05, scale: 0.2, priority: 1 })).toBe(false);

      // 再过 0.002s（总 realDt = 0.121s >= 0.12s）：节流结束，必须接受
      ts.update(0.002);
      expect(ts.requestStop({ durationSec: 0.05, scale: 0.2, priority: 1 })).toBe(true);
    });

    it('18. reset() 立即清除节流冷却状态', () => {
      const ts = new CombatTimeScale({
        maxDurationSec: 0.095,
        recoveryBlendSec: 0,
        retriggerCooldownSec: 0.5,
      });

      expect(ts.requestStop({ durationSec: 0.05, scale: 0.1, priority: 1 })).toBe(true);
      ts.update(0.06);
      expect(ts.requestStop({ durationSec: 0.05, scale: 0.1, priority: 1 })).toBe(false);

      ts.reset();
      expect(ts.requestStop({ durationSec: 0.05, scale: 0.1, priority: 1 })).toBe(true);
    });
  });

  describe('E. 恢复机制', () => {
    it('19-22. 恢复期间 scale 单调升至 1.0、visualDt 同步恢复、无负数且不超 1.0，总时长不超过 maxDurationSec', () => {
      const ts = new CombatTimeScale({
        maxDurationSec: 0.06,
        minScale: 0.05,
        maxScale: 1.0,
        recoveryBlendSec: 0.03,
        retriggerCooldownSec: 0.14,
      });

      expect(ts.requestStop({ durationSec: 0.06, scale: 0.1, priority: 1 })).toBe(true);
      let prevScale = 0.1;
      const trace: CombatTimeScaleSnapshot[] = [];

      for (let i = 0; i < 8; i += 1) {
        const s = ts.update(0.01);
        expect(s.scale).toBeGreaterThanOrEqual(prevScale - 1e-10);
        expect(s.scale).toBeGreaterThanOrEqual(0.05);
        expect(s.scale).toBeLessThanOrEqual(1.0);
        expect(s.visualDt).toBeGreaterThanOrEqual(0);
        expect(s.remainingSec).toBeGreaterThanOrEqual(0);
        prevScale = s.scale;
        trace.push({ ...s });
      }

      // 前 3 帧（剩余 0.05, 0.04, 0.03）保持 0.1 顿帧
      expect(trace[0].scale).toBeCloseTo(0.1, 10);
      expect(trace[2].scale).toBeCloseTo(0.1, 10);
      // 第 4、5 帧（剩余 0.02, 0.01）处于平滑恢复段，scale 严格递增且 < 1
      expect(trace[3].scale).toBeGreaterThan(0.1);
      expect(trace[3].scale).toBeLessThan(1.0);
      expect(trace[4].scale).toBeGreaterThan(trace[3].scale);
      expect(trace[4].scale).toBeLessThan(1.0);
      expect(trace[4].visualDt).toBeCloseTo(0.01 * trace[4].scale, 10);
      // 第 6 帧（总真实时间 0.06s）精确结束，无额外叠加 recoveryBlendSec
      expect(trace[5].isActive).toBe(false);
      expect(trace[5].scale).toBe(1);
      expect(trace[5].visualDt).toBeCloseTo(0.01, 10);
    });
  });

  describe('F. 输入安全与边界条件', () => {
    it('23-27. NaN / Infinity / 负数 / 0 不污染状态，极大 realDt 内部安全封顶且保留合法输入记录', () => {
      const ts = new CombatTimeScale({
        maxDurationSec: 0.095,
        recoveryBlendSec: 0,
        retriggerCooldownSec: 0.14,
      });

      ts.update(0.02);
      const baseElapsed = ts.getSnapshot().visualElapsedSec;
      expect(baseElapsed).toBeCloseTo(0.02, 10);

      for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0.5, 0]) {
        const s = ts.update(bad);
        expect(s.realDt).toBe(0);
        expect(s.visualDt).toBe(0);
        expect(s.visualElapsedSec).toBeCloseTo(baseElapsed, 10);
        expect(Number.isFinite(s.scale)).toBe(true);
      }

      // 极大 realDt：snapshot.realDt 保留调用方合法值 5.0，但内部 visualDt 安全封顶至 0.1
      const spike = ts.update(5.0);
      expect(spike.realDt).toBe(5.0);
      expect(spike.visualDt).toBeCloseTo(0.1, 10);
      expect(spike.visualElapsedSec).toBeCloseTo(baseElapsed + 0.1, 10);
    });

    it('28-30. 非法 durationSec / scale / priority 均被明确拒绝且不改变内部状态', () => {
      const ts = new CombatTimeScale();

      const invalidRequests = [
        { durationSec: 0, scale: 0.2, priority: 1 },
        { durationSec: -0.05, scale: 0.2, priority: 1 },
        { durationSec: Number.NaN, scale: 0.2, priority: 1 },
        { durationSec: Number.POSITIVE_INFINITY, scale: 0.2, priority: 1 },
        { durationSec: 0.05, scale: 0, priority: 1 },
        { durationSec: 0.05, scale: -0.2, priority: 1 },
        { durationSec: 0.05, scale: Number.NaN, priority: 1 },
        { durationSec: 0.05, scale: Number.POSITIVE_INFINITY, priority: 1 },
        { durationSec: 0.05, scale: 0.2, priority: -1 },
        { durationSec: 0.05, scale: 0.2, priority: Number.NaN },
        { durationSec: 0.05, scale: 0.2, priority: Number.POSITIVE_INFINITY },
      ];

      for (const req of invalidRequests) {
        expect(ts.requestStop(req)).toBe(false);
        expect(ts.getSnapshot().isActive).toBe(false);
        expect(ts.getSnapshot().scale).toBe(1);
      }
    });
  });

  describe('G. 生命周期与状态隔离', () => {
    it('31-33. reset() 清空全部状态，连续多次调用安全，重置后首次 update 正常', () => {
      const ts = new CombatTimeScale({
        maxDurationSec: 0.095,
        recoveryBlendSec: 0.025,
        retriggerCooldownSec: 0.2,
      });

      expect(ts.requestStop({ durationSec: 0.08, scale: 0.1, priority: 5 })).toBe(true);
      ts.update(0.02);
      expect(ts.getSnapshot().isActive).toBe(true);
      expect(ts.getSnapshot().visualElapsedSec).toBeGreaterThan(0);

      ts.reset();
      ts.reset();

      const afterReset = ts.getSnapshot();
      expect(afterReset.scale).toBe(1);
      expect(afterReset.isActive).toBe(false);
      expect(afterReset.remainingSec).toBe(0);
      expect(afterReset.visualElapsedSec).toBe(0);

      const firstUpdate = ts.update(0.016);
      expect(firstUpdate.visualDt).toBeCloseTo(0.016, 10);
      expect(firstUpdate.visualElapsedSec).toBeCloseTo(0.016, 10);
      expect(firstUpdate.scale).toBe(1);
    });

    it('34. 外部强行修改 getSnapshot() 或 update() 返回值不能污染内部状态', () => {
      const ts = new CombatTimeScale();
      ts.update(0.016);

      const snap = ts.getSnapshot() as {
        scale: number;
        isActive: boolean;
        visualElapsedSec: number;
        remainingSec: number;
      };
      snap.scale = 0.01;
      snap.isActive = true;
      snap.visualElapsedSec = 999;
      snap.remainingSec = 10;

      const fresh = ts.getSnapshot();
      expect(fresh.scale).toBe(1);
      expect(fresh.isActive).toBe(false);
      expect(fresh.visualElapsedSec).toBeCloseTo(0.016, 10);
      expect(fresh.remainingSec).toBe(0);

      const uSnap = ts.update(0.016) as { scale: number; visualElapsedSec: number };
      uSnap.scale = 0.02;
      uSnap.visualElapsedSec = -50;

      const afterMutate = ts.getSnapshot();
      expect(afterMutate.scale).toBe(1);
      expect(afterMutate.visualElapsedSec).toBeCloseTo(0.032, 10);
    });

    it('35. 连续高频顿帧请求绝不会导致无限冻结，视觉时间始终保持推进', () => {
      const ts = new CombatTimeScale({
        maxDurationSec: 0.095,
        minScale: 0.05,
        recoveryBlendSec: 0.025,
        retriggerCooldownSec: 0.14,
      });

      let acceptedCount = 0;
      let totalReal = 0;
      let activeFrames = 0;

      // 连续 1.0 秒内每 16ms 发起一次合法顿帧请求
      for (let i = 0; i < 62; i += 1) {
        if (ts.requestStop({ durationSec: 0.095, scale: 0.1, priority: 1 })) {
          acceptedCount += 1;
        }
        const s = ts.update(0.016);
        totalReal += 0.016;
        if (s.isActive) activeFrames += 1;
      }

      // 受 0.14s 节流保护，1.0s 内最多接受约 7-8 次，且非激活帧明显多于持续冻结
      expect(acceptedCount).toBeLessThanOrEqual(8);
      expect(acceptedCount).toBeGreaterThanOrEqual(6);
      expect(activeFrames).toBeLessThan(40);
      expect(ts.getSnapshot().visualElapsedSec).toBeGreaterThan(totalReal * 0.45);
      expect(ts.getSnapshot().visualElapsedSec).toBeLessThan(totalReal);
    });
  });
});
