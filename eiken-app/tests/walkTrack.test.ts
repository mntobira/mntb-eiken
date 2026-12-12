import { describe, expect, it } from 'vitest';
import { WALK_ANCHOR, WALK_TRACK, WALK_VIDEO_SIZE, walkMatrixAt } from '../src/battle/core/walkTrack';

/** 歩行動画にきせかえを重ねる追従データ（src/battle/core/walkTrack.ts）の取り決め */
describe('歩行動画のきせかえ追従データ', () => {
  it('動画と同じ 44 コマ・1コマ目は無変換', () => {
    expect(WALK_TRACK).toHaveLength(44);
    expect(WALK_TRACK[0]).toEqual([1, 0, 0, 1, 0, 0]);
  });
  it('頭の動きは数十px以内・拡大縮小も数%以内（測り間違いで暴れない）', () => {
    for (const [a, b, c, d, e, f] of WALK_TRACK) {
      expect(Math.abs(e)).toBeLessThan(60);
      expect(Math.abs(f)).toBeLessThan(60);
      expect(a).toBeGreaterThan(0.9); expect(a).toBeLessThan(1.1);
      expect(d).toBeGreaterThan(0.9); expect(d).toBeLessThan(1.1);
      expect(Math.abs(b)).toBeLessThan(0.2); expect(Math.abs(c)).toBeLessThan(0.2);
    }
  });
  it('取り付け位置は動画の枠（480×480）の中', () => {
    for (const k of ['hat', 'eyes'] as const) {
      expect(WALK_ANCHOR[k].x).toBeGreaterThan(0); expect(WALK_ANCHOR[k].x).toBeLessThan(WALK_VIDEO_SIZE);
      expect(WALK_ANCHOR[k].y).toBeGreaterThan(0); expect(WALK_ANCHOR[k].y).toBeLessThan(WALK_VIDEO_SIZE);
    }
    expect(WALK_ANCHOR.eyes.y).toBeGreaterThan(WALK_ANCHOR.hat.y);
  });
  it('再生位置 0 と 1 は同じ（くり返しの継ぎ目でとばない）・途中は前後のコマの間', () => {
    expect(walkMatrixAt(0)).toBe(walkMatrixAt(1));
    expect(walkMatrixAt(-0.25)).toBe(walkMatrixAt(0.75));
    const mid = walkMatrixAt(10.5 / 44).match(/-?\d+(\.\d+)?/g)!.map(Number);
    const lo = WALK_TRACK[10], hi = WALK_TRACK[11];
    for (const k of [4, 5]) expect(mid[k]).toBeCloseTo((lo[k] + hi[k]) / 2, 1);
  });
});
