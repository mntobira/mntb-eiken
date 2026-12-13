import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { ALPHA_CINEMATIC_CLIPS, FULLFRAME_CINEMATIC_MOVIES } from '../src/components/AlphaCinematicClip';
import { TITLE_SCREEN_BGM_SRC, TITLE_SCREEN_BGM_SUBTLE_GAIN, TITLE_OP_BGM_GAIN } from '../src/components/TitleBgmControl';

const probe = (file: string) => {
  try {
    return JSON.parse(
      execFileSync(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', file],
        { encoding: 'utf8' },
      ),
    );
  } catch {
    return null;
  }
};

describe('2026-11-15 モンスト風OPムービー（②横/③縦）＋ ①高精度切り抜きとびら君 ＋ ④ガチャ演出＆タイトルBGM', () => {
  it('①透過WebM・iOS用SBS MP4・ポスター・終了プレートと②③④フル画角ムービーがすべて1MB未満かつ音声トラック無し', () => {
    for (const [name, clip] of Object.entries(ALPHA_CINEMATIC_CLIPS)) {
      for (const rel of [clip.webm, clip.sbsMp4, clip.poster, clip.endPlate]) {
        const file = resolve('public', '.' + rel);
        expect(existsSync(file), `${name}: ${rel}`).toBe(true);
        expect(statSync(file).size, `${name} size: ${rel}`).toBeLessThan(1_000_000);
      }
      const webmInfo = probe(resolve('public', '.' + clip.webm));
      if (webmInfo) {
        expect(webmInfo.streams.some((s: { codec_type: string }) => s.codec_type === 'audio'), `${name} webm muted`).toBe(false);
      }
      const sbsInfo = probe(resolve('public', '.' + clip.sbsMp4));
      if (sbsInfo) {
        expect(sbsInfo.streams.some((s: { codec_type: string }) => s.codec_type === 'audio'), `${name} sbs muted`).toBe(false);
        const v = sbsInfo.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
        expect([v.width, v.height], `${name} sbs stacked dimensions`).toEqual([clip.width, clip.height * 2]);
      }
    }

    for (const [name, movie] of Object.entries(FULLFRAME_CINEMATIC_MOVIES)) {
      for (const rel of [movie.mp4, movie.poster]) {
        const file = resolve('public', '.' + rel);
        expect(existsSync(file), `${name}: ${rel}`).toBe(true);
        expect(statSync(file).size, `${name} size: ${rel}`).toBeLessThan(1_000_000);
      }
      const mp4Info = probe(resolve('public', '.' + movie.mp4));
      if (mp4Info) {
        expect(mp4Info.streams.some((s: { codec_type: string }) => s.codec_type === 'audio'), `${name} mp4 muted`).toBe(false);
        const v = mp4Info.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
        expect([v.width, v.height], `${name} mp4 dimensions`).toEqual([movie.width, movie.height]);
      }
    }
  });

  it('タイトル専用素材は対戦と分離され、動画と待機モーションの両方で同じ着地フレームを使う', () => {
    const launch = readFileSync('src/components/LaunchScreen.tsx', 'utf8');
    const css = readFileSync('src/components/launch-screen.css', 'utf8');
    for (const filename of ['title_tobira.webm', 'title_tobira-sbs.mp4', 'title_tobira-poster.webp', 'title_tobira-landed.webp', 'title_tobira-blink.webp']) {
      expect(launch).toContain(`/cinematics/${filename}`);
      const file = resolve('public/cinematics', filename);
      expect(statSync(file).size).toBeLessThan(1_000_000);
      if (filename.endsWith('.webp')) continue;
      const info = probe(file);
      if (!info) continue;
      expect(info.streams.map((s: { codec_type: string }) => s.codec_type)).toEqual(['video']);
      expect([info.streams[0].width, info.streams[0].height]).toEqual([420, filename.endsWith('.mp4') ? 1472 : 736]);
      expect(Number(info.format.duration)).toBeCloseTo(124 / 24, 2);
    }
    // 2026-12-09: 動画が終わっても写真（静止画）へ差し替えず、最後のコマをそのまま見せ続ける。
    // 静止画プレートは「動画が再生されなかった端末（動きを減らす設定など）」だけの代役。
    const clipSrc = readFileSync('src/components/AlphaCinematicClip.tsx', 'utf8');
    expect(launch).toContain('keepLastFrame');
    expect(launch).not.toMatch(/\n\s+hold\n/);
    expect(launch).toContain('clipPlayed === false');
    expect(clipSrc).toContain('held && !keepLastFrame');
    expect(css).not.toMatch(/is-held :is\(\.alpha-cinematic-video, \.alpha-cinematic-canvas\) \{ visibility: hidden/);
  });

  it('タイトル画面がエンブレム自動遷移・OP・タイトル演出を備え、OP開始時の音の重なりを抑える', () => {
    const launch = readFileSync('src/components/LaunchScreen.tsx', 'utf8');
    expect(launch).toContain('(orientation: landscape) and (min-width: 768px)');
    expect(launch).toContain('FULLFRAME_CINEMATIC_MOVIES.titleOpLandscape');
    expect(launch).toContain('FULLFRAME_CINEMATIC_MOVIES.titleOpPortrait');
    expect(launch).toContain('ALPHA_CINEMATIC_CLIPS.battleCountdown');
    expect(launch).toContain('data-launch-op');
    expect(launch).toContain('タップしてスキップ');
    expect(launch).toContain('TitleBgmMuteButton');
    expect(launch).not.toContain('skipEmblem');
    expect(launch).not.toContain('role="button" tabIndex={0}');
    expect(launch).toContain("c.name === 'title_bloom' || c.name === 'title_swell'");
    for (const ext of ['webm', 'webp', 'png'] as const) {
      const f = resolve(`public/tobira-motion/walk.${ext}`);
      expect(existsSync(f), `walk.${ext}`).toBe(true);
      if (ext !== 'png') expect(statSync(f).size, `walk.${ext}`).toBeLessThan(1_000_000);
    }
    // ループ属性を持たず1回完結再生し、0.00s同期再生を行うことを保証
    expect(launch).not.toMatch(/<audio[^>]*\bloop\b/);
    expect(launch).toContain('startBgmFromBeginning');
    expect(launch).toContain('onEnded={markTitleBgmEnded}');

    const bgmControl = readFileSync('src/components/TitleBgmControl.tsx', 'utf8');
    expect(bgmControl).toContain('audio.loop = false');
    expect(bgmControl).toContain('endedOnceRef');
    expect(bgmControl).toContain('audio.currentTime = 0');
    // 一度鳴り始めたら巻き戻さない（OPをスキップしてタイトルへ移っても、BGMは途切れず・最初から鳴り直さない）
    expect(bgmControl).toMatch(/if \(startedFromZeroRef\.current\) \{[\s\S]*?return 'started';/);
    expect(bgmControl).not.toContain('audio.currentTime > 0.08');
    expect(bgmControl).toContain('if (opening) fadeOpeningIn(audio, vol)');
    expect(bgmControl).toContain('const duration = 180');

    const bgmFile = resolve('public', '.' + TITLE_SCREEN_BGM_SRC);
    expect(existsSync(bgmFile)).toBe(true);
    expect(statSync(bgmFile).size).toBeLessThan(500_000);
    const bgmInfo = probe(bgmFile);
    if (bgmInfo?.format?.duration) {
      const dur = Number(bgmInfo.format.duration);
      expect(dur).toBeGreaterThanOrEqual(14.5);
      expect(dur).toBeLessThanOrEqual(15.5);
    }
    expect(TITLE_SCREEN_BGM_SUBTLE_GAIN).toBeGreaterThan(0.1);
    expect(TITLE_SCREEN_BGM_SUBTLE_GAIN).toBeLessThanOrEqual(0.5);
    expect(TITLE_OP_BGM_GAIN / TITLE_SCREEN_BGM_SUBTLE_GAIN).toBeGreaterThan(2);
    expect(TITLE_OP_BGM_GAIN).toBeLessThanOrEqual(1);
    expect(launch).not.toContain('1級は準備中');
  });

  it('ホームを含む状態遷移では誕生を巻き戻さず、起動時と通常の再生ゲートを維持する', () => {
    const hook = readFileSync('src/hooks/useTitleBgmController.tsx', 'utf8');
    const app = readFileSync('src/App.tsx', 'utf8');
    expect(app).toContain('/tanjou.mp3');
    expect(hook).not.toContain('previousAppStateRef');
    expect(hook).not.toMatch(/audio\.currentTime\s*=\s*0/);
    expect(hook).toContain('const shouldPlay = hasEntered && !deferPlayback && isBgmEnabled');
    expect(hook).toContain('hasInteracted && !BGM_SILENT_STATES.includes(appState)');
    expect(hook).toContain('resetBgmFade();');
    expect(hook).toContain('setIsBgmFadedOut(false)');
  });

  it('タイトル背景は扉くんの登場動画完了を待たず、リスニングと同じく先に表示する', () => {
    const launch = readFileSync('src/components/LaunchScreen.tsx', 'utf8');
    const css = readFileSync('src/components/launch-screen.css', 'utf8');
    expect(launch).toContain('{!videoStays && !useCinematicIdle && (');
    expect(launch).not.toContain('phase !== \'intro\'');
    expect(css).toContain('.launch-stage[data-phase=intro] .launch-arrival { opacity: 0; }');
    expect(css).not.toContain('.launch-stage[data-phase=intro] .launch-scene { opacity: 0; }');
  });

  it('タイトルのロゴ・コピー・チップ・操作を下から順番に出さず、一緒に表示する', () => {
    const css = readFileSync('src/components/launch-screen.css', 'utf8');
    expect(css).not.toContain('launch-rise');
    expect(css).not.toContain('launch-marker');
    expect(css).not.toContain('.launch-chips li:nth-child(1) { animation-delay:');
    expect(css).not.toContain('.launch-actions { animation:');
    expect(css).toContain('.launch-screen { animation: launch-title-in .8s ease both; }');
  });

  it('対戦カウントダウン（3・2・1・START!）とガチャ確定演出（GachaReveal / RewardVideo）に統合されている', () => {
    const countdown = readFileSync('src/battle/ui/BattleLiveParts.tsx', 'utf8');
    expect(countdown).toContain('ALPHA_CINEMATIC_CLIPS.battleCountdown');
    expect(countdown).toContain("label === 'START!'");

    const gachaReveal = readFileSync('src/components/GachaReveal.tsx', 'utf8');
    expect(gachaReveal).toContain('FULLFRAME_CINEMATIC_MOVIES.gachaDuoIntro');
    expect(gachaReveal).toContain('GACHA_REVEAL_CLIPS[rarity]');

    const rewardVideo = readFileSync('src/components/RewardVideo.tsx', 'utf8');
    expect(rewardVideo).toContain('FULLFRAME_CINEMATIC_MOVIES.gachaDuoIntro');
  });
});
