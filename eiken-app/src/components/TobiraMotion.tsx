import { useEffect, useRef, useState, type ReactNode } from 'react';
import { safeGetItem, safeLocalStorage } from '../utils/safeLocalStorage';
import './tobira-motion.css';

/**
 * とびら君の「背景なし」モーション（2026-10-23）
 * ------------------------------------------------------------------
 * 生成AIで作った緑背景の動画を scripts/tobira-motion/import.sh で透過にし、
 * public/tobira-motion/<名前>.webm（Chrome・Android）／.webp（Safari・iOS）／.png（1コマ目）に置く。
 *
 * ★まだ動画ファイルが無いうちは何も変わらない★
 *   TOBIRA_MOTIONS の ready が false のあいだは children（今までの静止画）をそのまま出す。
 *   動画を取り込んだら ready を true にする（tests/tobiraMotion.test.ts がファイルの有無・大きさを確かめる）。
 *
 * 再生の決まり（CinematicClip と同じ考え方）
 *   ・動きを減らす設定・データセーバー・低スペック（html[data-perf=lite]）では再生しない＝静止画のまま
 *   ・1回だけ再生して静止画に戻る（loop の指定があるものだけくり返す）
 *   ・読み込めない／再生できないときは黙って静止画に戻る（画面は止めない）
 *   ・音は入れない
 */
export type TobiraMotionName = 'walk' | 'greet' | 'cheer' | 'encourage' | 'wakeup' | 'think';

export interface TobiraMotionDef {
  /** 長さ（ミリ秒）。WebP（Safari）はこの時間で静止画に戻す */
  ms: number;
  /** 取り込み済みか（public/tobira-motion に3ファイルある） */
  ready: boolean;
  /** くり返すか（考え中など、待っている間だけ動かすもの） */
  loop?: boolean;
  /** 何の動きか（台帳 docs/TOBIRA_MOTION.md と同じ文） */
  note: string;
}

export const TOBIRA_MOTIONS: Record<TobiraMotionName, TobiraMotionDef> = {
  walk: { ms: 1833, ready: true, loop: true, note: 'ホーム：ステージの上で元気に足踏み・おさんぽ（くり返し）' },
  greet: { ms: 3000, ready: false, note: 'ホーム：その日はじめて開いたとき、手をふってあいさつ' },
  wakeup: { ms: 3500, ready: false, note: 'ホーム：3日以上あいて開いたとき、目をこすって起きて手をふる' },
  cheer: { ms: 2500, ready: false, note: 'ミッション達成・単語/英文の高得点：ジャンプしてバンザイ' },
  encourage: { ms: 3000, ready: false, note: '対戦の負け・惜敗：少ししょんぼり→深呼吸→ガッツポーズでうなずく' },
  think: { ms: 2400, ready: false, loop: true, note: '待ち時間（対戦相手さがし）：あごに手を当てて考える（くり返し）' },
};

/** その日まだ再生していなければ true を返し、再生済みとして記録する（ホームのあいさつを1日1回にする） */
export function claimDailyMotion(key: string, today = new Date().toISOString().slice(0, 10)): boolean {
  const k = `tobira_motion_day_${key}`;
  if (safeGetItem(k) === today) return false;
  try { safeLocalStorage()?.setItem(k, today); } catch { return false; }
  return true;
}

export const motionSrc = (name: TobiraMotionName, ext: 'webm' | 'webp' | 'png') => `/tobira-motion/${name}.${ext}`;

/** 透過 WebM を正しく出せない環境（Safari / iOS の WebView）か */
function prefersWebp(): boolean {
  if (typeof navigator === 'undefined') return true;
  const apple = /Apple/.test(navigator.vendor || '') || /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (apple) return true;
  try { return !document.createElement('video').canPlayType('video/webm; codecs="vp9"'); } catch { return true; }
}

/** いま動かしてよいか（動きを減らす・データセーバー・低スペック・裏に回っている は不可） */
export function motionAllowed(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return false;
  if (document.documentElement.dataset.perf === 'lite') return false;
  return !document.hidden;
}

/**
 * ホームを開く前に、歩く動画とふだんの静止画を読み込んでおく（2026-12-09）。
 * 端末のキャッシュに入るので、ホームを開いたときの動画の読み込みが一瞬で終わる。
 * 動かしてはいけない設定（動きを減らす・データセーバー・低スペック）のときは何もしない。
 */
export function warmHomeMascot(): void {
  if (typeof window === 'undefined' || !motionAllowed()) return;
  const img = new Image();
  img.decoding = 'async';
  img.src = '/mascots/basic.webp';
  const motion = new Image();
  motion.src = motionSrc('walk', 'png');
  if (prefersWebp()) {
    const w = new Image();
    w.decoding = 'async';
    w.src = motionSrc('walk', 'webp');
  } else {
    // preload=auto の video を1つ作って読ませるだけ（画面には出さない）
    try {
      const v = document.createElement('video');
      v.muted = true; v.preload = 'auto'; v.playsInline = true;
      v.src = motionSrc('walk', 'webm');
      v.load();
    } catch { /* 先読みできなくても動く */ }
  }
}

export function TobiraMotion({ name, play = true, children, className = '', label, onDone, overlay }: {
  name: TobiraMotionName;
  /** false なら再生しない（条件を満たしたときだけ true にする） */
  play?: boolean;
  /** 動画がないとき・終わったあとに出す静止画（今までのとびら君） */
  children: ReactNode;
  className?: string;
  label?: string;
  onDone?: () => void;
  /**
   * 動画（または WebP）が再生されているあいだだけ、同じ箱の上に重ねて描くもの（ホームのきせかえなど）。
   * clock() は「いまの再生位置 0〜1（1周のうちどこか）」を返す。動画の動きに合わせてアクセサリを動かすのに使う。
   * 静止画に戻ったときは出ない（静止画用のものは children に入れる）。
   */
  overlay?: (clock: () => number) => ReactNode;
}) {
  const def = TOBIRA_MOTIONS[name];
  const videoRef = useRef<HTMLVideoElement>(null);
  const startRef = useRef(0);
  const clock = useRef(() => {
    const v = videoRef.current;
    if (v && v.duration > 0) return v.currentTime / v.duration;
    // WebP（Safari）は再生位置が取れないので、読み込み完了からの経過時間で1周の長さを割る
    return startRef.current ? ((performance.now() - startRef.current) % def.ms) / def.ms : 0;
  }).current;
  // wanted: 動かしてよい状況か／ready: 動画の最初のコマが届いて、差し替えても空白にならないか
  const [wanted, setWanted] = useState(false);
  const [ready, setReady] = useState(false);
  const active = wanted && ready;
  const setActive = (v: boolean) => { setWanted(v); if (!v) setReady(false); };
  const [webp] = useState(prefersWebp);
  const doneRef = useRef(onDone); doneRef.current = onDone;

  useEffect(() => {
    if (!def.ready || !play || !motionAllowed()) {
      setActive(false);
      return;
    }
    setWanted(true);
    const stop = () => { setActive(false); doneRef.current?.(); };
    const onVisibility = () => {
      if (document.hidden) {
        if (def.loop) setActive(false);
        else stop();
      } else if (def.loop && motionAllowed()) {
        setWanted(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [def.ready, def.ms, def.loop, play]);

  const finish = () => { setActive(false); doneRef.current?.(); };
  // 安全装置：動画が出てから長さ＋1秒で必ず静止画に戻す（くり返しのものは止めない）。WebP は終わりのイベントが無いので長さで止める
  useEffect(() => {
    if (!active || def.loop) return;
    const t = setTimeout(() => { setActive(false); doneRef.current?.(); }, webp ? def.ms : def.ms + 1000);
    return () => clearTimeout(t);
  }, [active, webp, def.ms, def.loop]);
  // 読み込めないまま長く待つときは諦めて静止画のまま（動画の箱は外す）
  useEffect(() => {
    if (!wanted || ready) return;
    const t = setTimeout(() => setWanted(false), 15000);
    return () => clearTimeout(t);
  }, [wanted, ready]);

  if (!wanted) return <>{children}</>;
  // 動画は最初から（見えない状態で）読み込み始め、最初のコマが届いたら静止画と入れ替える。
  // 以前は「静止画を外して空の動画の箱を出す」だったので、読み込み中にとびら君が一瞬消えていた。
  const markReady = () => { startRef.current = performance.now(); setReady(true); };
  return (
    <>
      {!ready && children}
      <span className={`tobira-motion ${ready ? '' : 'is-loading'} ${className}`} data-tobira-motion={ready ? name : undefined}
        role={ready && label ? 'img' : undefined} aria-label={ready ? label : undefined} aria-hidden={ready && label ? undefined : true}>
        {webp
          ? <img src={motionSrc(name, 'webp')} alt="" draggable={false} decoding="async"
              onLoad={e => { const im = e.currentTarget; (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(markReady); }}
              onError={() => setWanted(false)} />
          : <video ref={videoRef} src={motionSrc(name, 'webm')} poster={motionSrc(name, 'png')} autoPlay muted playsInline loop={def.loop} preload="auto"
              disablePictureInPicture onLoadedData={markReady} onEnded={finish} onError={() => setWanted(false)} />}
        {ready && overlay?.(clock)}
      </span>
    </>
  );
}
