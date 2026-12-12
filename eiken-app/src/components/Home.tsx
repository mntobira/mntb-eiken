import './home-legibility.css';
import './home-pillars.css';
import './my-tobira-tag.css';
import './home-companion.css';
import { SugorokuTodayHomework } from '../sugoroku/homework/SugorokuTodayHomework';
import '../sugoroku/homework/homework.css';
import { CompanionArt } from '../battle/ui/CompanionArt';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ChevronRight, Edit3, ShieldCheck, Repeat2, Bell, Volume2, VolumeX, Swords, Target, Zap, BookHeart, School } from 'lucide-react';
import { createPortal } from 'react-dom';
const PhilosophyPage = React.lazy(() => import('./PhilosophyPage').then(m => ({ default: m.PhilosophyPage })));
import { auth } from '../firebase';
import { useGrowthProgress } from '../hooks/useGrowthProgress';
import { emptyProgress, equippedCompanion, equippedPoseSrc, equippedFrameColor, equippedFramePattern, equippedStage, levelOf } from '../battle/core/growth';
import '../styles/home-stage.css';
import { TobiraAccessories, WalkAccessories } from '../battle/ui/TobiraAccessories';
import type { GrowthPage } from './GrowthHub';
const GrowthHomeStrip = React.lazy(() => import('../battle/ui/GrowthHomeStrip').then(m => ({ default: m.GrowthHomeStrip })));
/*
 * 教科IDの型だけは data/allChapters.ts が唯一の定義。
 *
 * ★必ず `import type` と書くこと（`import { type SubjectKey }` にしないこと）★
 * 後者の書き方だと、型しか使っていなくてもモジュールの解決自体は行われ、
 * バンドラは data/allChapters.ts →（6教科ぶんの教科データ）を
 * 起動時の読み込みに含めてしまう。
 * 実測でも `import { type ... }` のままだと src/data 51 ファイル
 * （約 2.66MB）が読み込まれ、索引にした効果が消えていた。
 * `import type` にすると文ごと消えるので、教科データは読み込まれない。
 */
import type { SubjectKey } from '../data/allChapters';
/*
 * ★ホームは教科データ本体を読まない（軽い索引だけを読む）★
 *
 * ■ 以前の作り
 *   ここで getChaptersOfSubject / SUBJECTS を呼んで章オブジェクトを
 *   そのまま受け取っていた。章オブジェクトには問題文・選択肢・解説が
 *   全部ぶら下がっているため、依存を辿ると起動時に
 *     src/data から 50 ファイル / 2,637,176 バイト
 *   が読み込まれていた。問題を1問足すたびにこの数字が増える。
 *
 * ■ ところがホームは問題文を1文字も表示していない
 *   出しているのは「問 12 / 174 問」という数字と、
 *   「次の章：○○ から始めよう」という章名だけ。
 *   つまり必要なのは ★章ID・章名・その章の問数★ の3つだけである。
 *
 * ■ そこで軽い索引に切り替えた
 *   data/chapterIndex.generated.ts は上の3つだけを持つ自動生成ファイルで、
 *   全6教科・162章ぶんで 24,972 バイト（約 1/106）。
 *   中身は章の数ぶんしか無いので、問題を何問足しても大きさは変わらない。
 *   索引が本体とズレていないことは tests/chapterIndex.test.ts が
 *   1件ずつ突き合わせて検査している（再生成を忘れたら落ちる）。
 *
 * ■ 画面の見た目は変えていない
 *   索引のフィールド名（id / title / abstractTitle）は
 *   章オブジェクトのものと同じにしてあるので、描画のコードは元のまま。
 *   数え方も data/problemCount.ts と同一（索引生成時に同じ式で数え、
 *   一致をテストで検査している）。
 *
 * ■ 教科データ本体が必要な処理は1つだけ残っている
 *   旧データからの引き継ぎ（backfillLegacyProgress）は問の実体が
 *   必要なので索引では代われない。ただしこれは1人につき生涯1回だけの
 *   処理なので、下の useEffect で「まだ引き継いでいない人にだけ」
 *   その場で読み込む形にした（動的 import）。
 */
import {
  SUBJECT_INDEX,
  getChapterIndexOfSubject,
} from '../data/chapterIndex.generated';
// 公開/非公開の判断は src/config/features.ts が唯一の出どころ
import { isSubjectEnabled } from '../config/features';
import { SakuraPetals } from './SakuraPetals';
import { getDueCount } from '../utils/reviewList';
import { TobiraBuddy } from './TobiraBuddy';
import { SpinMascot } from './SpinMascot';
import './home-mascot-idle.css';
import { streakDoors } from '../data/tobiraMood';
import { CountUp } from './ui/CountUp';
// 本番までの残り日数（日付だけ英検の日程。UIはリスニング版と同一）
import {
  getDaysUntilExam,
  getDaysUntilSecondExam,
  EXAM_DATE_LABEL,
  SECOND_EXAM_DATE_LABEL,
} from '../utils/examCountdown';
import { FeedbackButton } from './FeedbackButton';
import { FeedbackReplyInbox } from './FeedbackReplyInbox';
import { GoogleLinkBanner } from './GoogleLinkBanner';
import {
  isLegacyProgressBackfilled,
  countSolvedProblemsIn,
} from '../utils/progress';
// ユーザーごとの localStorage キー名は utils/userStorageKeys.ts が唯一の定義
import { profileKey, streakKey, lastActiveKey, completedKey } from '../utils/userStorageKeys';
import { loadSchoolBrand } from '../utils/classroom';
import { UpdateNoticeModal } from './UpdateNoticeModal';
import { unreadNoticeCount, refreshRemoteNotices } from '../utils/updateNotices';
import { readJsonArray, requireLocalStorage, setItemOrThrow } from '../utils/safeLocalStorage';
import { KineticText } from '../motion';
import { TobiraMotion, TOBIRA_MOTIONS, claimDailyMotion } from './TobiraMotion';

interface HomeProps {
  onStart: () => void;
  /** ホームの「演習する」→ 科目選択（演習する）画面 */
  onPractice?: () => void;
  onGrowth?: (page: GrowthPage) => void;
  onPickSubject?: (subject: string) => void;
  onStudyMode?: (mode: 'practice' | 'learning' | 'mini_test') => void;
  onIntro: () => void;
  onNoteList: () => void;
  onLeaderboard?: () => void;
  /** 対戦モードを開く。FEATURES.battle が false のときは渡されない */
  onBattle?: () => void;
  onReviewList?: () => void;
  /** 科目選択（タイトル）画面へ戻る */
  onChangeSubject?: () => void;
  /** 英文法・英単語を固めるページを開く（無ければ onChangeSubject＝科目選択へ） */
  onFoundation?: () => void;
  /** 現在選択中の科目名（表示用） */
  subjectLabel?: string;
  /** 現在選択中の科目。省略時は英語リスニング（SUBJECTS の先頭）。 */
  subject?: SubjectKey;
  isGuest: boolean;
  /*
    ===== BGM の ON/OFF をヘッダーから切り替えられるようにする =====

    ■ なぜ設定画面だけでは足りないのか
      音は「いま鳴っている」ときに止めたいものなので、
        ナビ → 設定 → スクロール → トグル
      という4手を踏ませるのは実質「止められない」に等しい。
      鳴っていることに気づいた画面で1タップで止められる必要がある。

    ■ なぜ「省略可」なのか
      Home は他の場所（テスト・プレビュー）からも描画される。
      必須にすると呼び出し側すべてに手を入れることになり、
      今回の指摘とは無関係な変更が広がる。
      渡されなければボタンを出さない（＝従来どおりの見た目）。
  */
  isBgmEnabled?: boolean;
  /** フェードで音が消えた状態。ラベルを「もう一度鳴らす」に変えるため。 */
  isBgmFadedOut?: boolean;
  onToggleBgm?: (enabled: boolean) => void;
  /**
   * 「今日の宿題」カードの「今すぐ解く」。
   * 塾クラスに参加している生徒にだけ、ホーム最上部のカードが出る。
   * 渡されなければカード自体を出さない（＝一般ユーザーのホームは一切変わらない）。
   */
  onStartHomeworkChapter?: (chapterId: string) => void;
  /** ホームから1タップで「設定 ＞ クラス（宿題・先生とチャット・参加コード入力・管理クラス）」を開く */
  onOpenClass?: () => void;
  /** 先生・生徒チャットの未読件数（バッジ表示用） */
  unreadClassChatCount?: number;
}

export function Home({ onPractice, onPickSubject, onStudyMode, onGrowth, onStart, onIntro, onNoteList, onLeaderboard, onBattle, onChangeSubject, onFoundation, subjectLabel = '英語リスニング', subject = 'english_listening', isGuest, isBgmEnabled, isBgmFadedOut, onToggleBgm, onStartHomeworkChapter, onOpenClass, unreadClassChatCount = 0 }: HomeProps) {
  const { progress: savedGrowth, uid: growthUid } = useGrowthProgress();
  // 保存破損・アカウント切替中でも住人は表示する。表示用の初期値は保存しない。
  const fallbackGrowth = useMemo(() => emptyProgress(growthUid), [growthUid]);
  const growth = savedGrowth ?? fallbackGrowth;
  const reviewDueCount = useMemo(() => {
    const uid = auth.currentUser?.uid || (isGuest ? 'guest' : null);
    return getDueCount(uid);
  }, [isGuest]);
  const [profile, setProfile] = useState<{ name?: string } | null>(null);

  /**
   * ホワイトレーベル：クラスに参加している生徒には学校名を掲げる。
   *
   * localStorage から同期的に読むのは、起動直後に一瞬だけ
   * 既定ブランドが見えてから学校名に差し替わるチラつきを避けるため。
   * 未参加の生徒（大半）には何も出ない。
   */
  const schoolBrand = useMemo(() => loadSchoolBrand(), []);

  // ===== お知らせ（更新履歴）=====
  // 未読件数は localStorage を見るだけなので同期的に初期化できる。
  // モーダルを閉じたときに 0 件へ更新してバッジを消す。
  const [showPhilosophy, setShowPhilosophy] = useState(false);
  const [showNotices, setShowNotices] = useState(false);
  const progressDialog = useRef<HTMLDialogElement>(null);
  // ★とびら君が吹き出しに隠れない（2026-10-11）★ 吹き出しの高さを測り、とびら君はその下から立たせる。
  //   広告が入って舞台が低くなった端末（Android 360×740 など）で、顔が吹き出しの裏に入っていた。
  const stageRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const stage = stageRef.current; if (!stage || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const say = stage.querySelector<HTMLElement>('.game-stage-say');
      const top = say ? say.offsetTop + say.offsetHeight : 0;
      stage.style.setProperty('--say-bottom', `${Math.round(top)}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    const say = stage.querySelector('.game-stage-say'); if (say) ro.observe(say);
    return () => ro.disconnect();
  });
  const [unreadCount, setUnreadCount] = useState(() => unreadNoticeCount());
  // 運営のお知らせ（Firestore）が届いたら未読数を更新する（取れなければ同梱分のまま）。
  useEffect(() => { let alive = true; void refreshRemoteNotices().then(() => { if (alive) setUnreadCount(unreadNoticeCount()); }); return () => { alive = false; }; }, []);

  // Real stats state
  const [streak, setStreak] = useState(0);
  /** とびら君の気分用：前回からの日数（はじめては -1） */
  const [daysAway, setDaysAway] = useState(0);
  // ★とびら君のあいさつ動画（1日1回）★ 3日以上あいたら「起きて手をふる」、それ以外は「手をふる」
  const [greetPlay] = useState(() => claimDailyMotion('home'));
  const [dailyDone, setDailyDone] = useState(false);
  const [completedIds, setCompletedIds] = useState<string[]>([]);

  // ===== 学習進捗（問ベース） =====
  // 分母：全章の「問」数（miniTest ＋ practiceProblems）。
  //   以前は miniTest の「小問」数だけを分母にしていたため、
  //   演習（practiceProblems＝問の大多数）が丸ごと抜け落ちていた。
  // 分子：1点でも獲得した問の数（utils/progress の台帳を参照）。
  // 科目に応じて集計対象の章を切り替える。
  // 未知の科目IDが来た場合は先頭の教科（英語リスニング）の章が返る。
  //
  // 中身は軽い索引（章ID・章名・問数のみ）。教科データ本体は読まない。
  const allChaptersList = useMemo(() => getChapterIndexOfSubject(subject), [subject]);
  const totalQuestions = useMemo(
    () => allChaptersList.reduce((sum, c) => sum + c.problemCount, 0),
    [allChaptersList],
  );
  const [solvedQuestions, setSolvedQuestions] = useState(0);

  // ===== 科目ごとの進捗（「何問中何問」を教科別に見せる） =====
  // 従来は選択中の科目の1本だけを表示していたため、
  // 他の科目の進み具合を見るには科目を切り替える必要があった。
  // ここで全科目分をまとめて作り、カード内に並べて出す。
  // 並ぶ順・表示名・対象の章は索引がそのまま決める（並び順は data/allChapters.ts の
  // SUBJECTS と同一で、一致は tests/chapterIndex.test.ts が検査している）。
  // 教科を追加したときにここへ書き足す必要は無い。
  // ★ここは「4箇所」のうちの4番目（一覧・検索結果）★
  // 非公開の科目は進捗一覧にも出さない。
  // 出してしまうと「数学 0/48問」のように見えて、
  // タップできないのに存在だけ知られる＝一番中途半端な状態になる。
  // 判断は src/config/features.ts の1か所だけを見る。
  const subjectProgressDefs = useMemo(
    () =>
      SUBJECT_INDEX.filter((s) => isSubjectEnabled(s.id)).map((s) => ({
        id: s.id,
        label: s.label,
        chapters: s.chapters,
      })),
    [],
  );
  /** 科目ID → { solved, total } */
  const [subjectProgress, setSubjectProgress] = useState<
    Record<string, { solved: number; total: number }>
  >({});

  useEffect(() => {
    const fetchProfileAndStats = async () => {
      try {
        const uid = auth.currentUser ? auth.currentUser.uid : 'guest';

        // Load Profile Name/Details
        const ls = requireLocalStorage();
        const localProfile = ls.getItem(profileKey(uid));
        if (localProfile) {
          setProfile(JSON.parse(localProfile));
        } else {
          setProfile({ name: auth.currentUser ? (auth.currentUser.displayName || 'ユーザー') : 'ゲスト' });
        }

        // Calculate streak
        const lastActive = ls.getItem(lastActiveKey(uid));
        const storedStreak = parseInt(ls.getItem(streakKey(uid)) || '0', 10);

        const today = new Date().toDateString();
        setDaysAway(lastActive ? Math.max(0, Math.round((new Date(today).getTime() - new Date(lastActive).getTime()) / 86_400_000)) : -1);
        if (lastActive === today) {
          setStreak(storedStreak);
        } else {
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          if (lastActive === yesterday.toDateString()) {
            const newStreak = storedStreak + 1;
            setStreak(newStreak);
            setItemOrThrow(streakKey(uid), newStreak.toString());
            setItemOrThrow(lastActiveKey(uid), today);
          } else {
            setStreak(1);
            setItemOrThrow(streakKey(uid), '1');
            setItemOrThrow(lastActiveKey(uid), today);
          }
        }

        /*
         * 解いた問数をカウント（1点でも取れた問＝進捗）。
         * 初回だけ旧データ（quiz_run_* / quiz_answers_* / completed_*）から引き継ぐ。
         *
         * ■ ここだけは教科データ本体が必要
         *   引き継ぎは「小問IDから、それが属する問IDを引く」処理なので、
         *   問の実体（subQuestions）が要る。軽い索引では代われない。
         *
         * ■ ただし1人につき生涯1回しか走らない
         *   済んだかどうかは localStorage のフラグで覚えている。
         *   以前は毎回この関数を呼んでいたため、2回目以降の起動では
         *   「読み込んだ教科データ 約2.6MB を、何もせず捨てる」
         *   ということが毎回起きていた。
         *
         *   そこで先にフラグだけを見て、
         *     ・まだの人   → その場で教科データを読み込んで引き継ぐ（従来と同じ）
         *     ・済んだ人   → 何も読み込まない
         *   と分けた。大多数の起動は後者になる。
         *
         * ■ 順番は変えていない（ここが大事）
         *   引き継ぎは「進捗を数える前」に終わっている必要がある。
         *   先に数えてしまうと、引き継ぎ直後の1回だけ古い数字が出て、
         *   あとから増えるという不自然な見え方になる。
         *   そのため await して、引き継ぎが終わってから数える。
         *   （待つのは「まだの人」の初回だけ。済んだ人は待たない）
         *
         * ■ 渡す章は従来と同一
         *   以前も選択中の教科の章だけを渡していた（全教科ではない）。
         *   getChaptersOfSubject(subject) はまさにそれと同じものを返す。
         */
        if (!isLegacyProgressBackfilled(uid)) {
          try {
            const [{ getChaptersOfSubject }, { backfillLegacyProgress }] = await Promise.all([
              import('../data/allChapters'),
              import('../utils/progress'),
            ]);
            backfillLegacyProgress(uid, getChaptersOfSubject(subject));
          } catch {
            /* 引き継ぎに失敗しても現在の進捗表示は続行する */
          }
        }
        // 選択中の科目の進捗。
        // countSolvedProblems は全科目の合計を返すため、そのまま使うと
        // 「化学基礎 174問中 180問」のように分母を超えることがあった。
        // 対象の章に限って数える countSolvedProblemsIn を使う。
        const currentChapterIds = allChaptersList.map((c) => c.id);
        setSolvedQuestions(
          Math.min(countSolvedProblemsIn(uid, currentChapterIds), totalQuestions),
        );

        // 科目ごとの進捗（教科別に「何問中何問」を並べて出すため）
        const perSubject: Record<string, { solved: number; total: number }> = {};
        subjectProgressDefs.forEach((def) => {
          // 索引が持っている問数を足すだけ（数え方は data/problemCount.ts と同一。
          // 一致は tests/chapterIndex.test.ts が検査している）。
          const total = def.chapters.reduce((sum, c) => sum + c.problemCount, 0);
          const solved = Math.min(
            countSolvedProblemsIn(uid, def.chapters.map((c) => c.id)),
            total,
          );
          perSubject[def.id] = { solved, total };
        });
        setSubjectProgress(perSubject);

        // completed chapters（次の章を求めるために継続利用）
        const completed = readJsonArray<string>(completedKey(uid));
        setCompletedIds(completed);

      } catch (error) {
        console.error("プロフィール・統計情報取得エラー:", error);
      }
    };

    fetchProfileAndStats();
    // subject を足したのは、引き継ぎに渡す章を subject から引き直すようにしたため。
    // allChaptersList は subject から作られているので、実際に再実行される回数は従来と同じ。
  }, [isGuest, subject, allChaptersList, totalQuestions, subjectProgressDefs]);

  const todayStr = new Date().toLocaleDateString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
  const todayFormatted = todayStr.replace(/\//g, '.');

  // 「次の章」を算出（学習進捗カードの状況別コピー用）
  // 問をすべて解き終えた章は飛ばし、まだ残っている最初の章を提示する。
  // （completed_ は「ミニテストを通した」履歴でしかなく、
  //   演習の進捗を反映しないため、台帳側の章ごと件数を併せて見る）

  // 「次のマイルストーン」を算出（連続学習カード用）

  const greetingName = profile?.name || 'ゲスト';

  // リスニング版と同じく、残り日数はマウント時に一度だけ計算する
  const daysUntilExam = useMemo(() => getDaysUntilExam(), []);
  const daysUntilSecond = useMemo(() => getDaysUntilSecondExam(), []);

  const progressPercent = totalQuestions > 0 ? Math.round(solvedQuestions / totalQuestions * 100) : 0;
  const bgmPlaying = !!isBgmEnabled && !isBgmFadedOut;
  const bgmLabel = !isBgmEnabled ? 'BGMを鳴らす' : isBgmFadedOut ? 'BGMをもう一度鳴らす' : 'BGMを止める';

  return (
    <div className="home-lobby home-v2 arena-home game-home h-full min-h-0 relative">
      <div className="home-lobby-lines" aria-hidden="true" />
      {/* 背景に季節のものを降らせる（D9 2026-10-30：春＝桜・夏＝若葉・秋＝紅葉・冬＝雪。最背面・pointer-events なし） */}
      <SakuraPetals count={14} className="home-sakura" />
      <div className="game-home-viewport">
        <header className="game-home-header">
          <div><h1><img className="game-home-logo" src="/brand/manatobi-logo.webp" width={1008} height={321} alt="マナトビ" /></h1><p title={`${greetingName}さんのホーム`}><KineticText text={`${greetingName}さんのホーム`} delay={350} step={30} /></p></div>
          {/* カウントダウンはリスニング版と同一のUI（2枠・CountUp）。日付と見出しだけ英検の日程。 */}
          <dl className="game-home-countdown" aria-label="英検2026年度第3回・本会場一次試験と二次試験A日程までの日数" data-home-countdown>
            <div title={`英検 一次試験 ${EXAM_DATE_LABEL}`}><dt>英検一次</dt><dd><b><CountUp value={daysUntilExam} fromZero duration={1100} delay={300} /></b>日</dd></div>
            <div title={`英検 二次試験 ${SECOND_EXAM_DATE_LABEL}`}><dt>英検二次A</dt><dd><b><CountUp value={daysUntilSecond} fromZero duration={1100} delay={420} /></b>日</dd></div>
          </dl>
          <div className="game-home-tools">
            <button type="button" onClick={() => onToggleBgm?.(!isBgmEnabled || !!isBgmFadedOut)} aria-label={bgmLabel}>{bgmPlaying ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
            <button type="button" onClick={() => setShowNotices(true)} aria-label="お知らせを開く"><Bell size={19} />{unreadCount > 0 && <i />}</button>
          </div>
        </header>
        {/* 塾の「今日の宿題」— ホーム最上部に固定。塾クラス未参加なら自分で何も描かない */}
        {onStartHomeworkChapter && <SugorokuTodayHomework onStartChapter={onStartHomeworkChapter} />}
        {onGrowth && <React.Suspense fallback={<div className="game-hud-placeholder">成長記録を読み込んでいます…</div>}>
          <GrowthHomeStrip expanded homeLayout onProfile={() => onGrowth('outfit')} onShop={() => onGrowth('gacha-shop')} onGacha={() => onGrowth('gacha')}
            onBadges={() => onGrowth('badges')} onMissions={() => onGrowth('missions')} onWallet={() => onGrowth('overview')} />
        </React.Suspense>}
        {/* D7（2026-10-30）ホームの背景はガチャで当てて、きせかえで選べる（何もつけなければいつもの宇宙） */}
        <section className="game-mascot-stage" aria-label="とびら君のホームステージ" ref={stageRef} data-stage={(growth && equippedStage(growth)) || 'cosmos'}>
          <div className="game-stage-backdrop" aria-hidden="true"><i /><i /><i /></div>
          {/* ★とびら君は「住人」（2026-10-01）★ 状態（はじめて・久しぶり・復習待ち・連続）で言うことが変わる。しっぽ付きの吹き出し */}
          <TobiraBuddy className="game-stage-say" figure={false} bubble="top" input={{ screen: 'home', streak, dueCount: reviewDueCount, solved: solvedQuestions, daysAway: Math.max(0, daysAway), firstVisit: (daysAway < 0 || (streak <= 1 && solvedQuestions === 0 && !completedIds.length)) && growth.loginDays <= 1 && growth.matches === 0 && growth.studySolved === 0 && growth.rushPlays === 0, isGuest, loginDays: growth.loginDays, seed: new Date().getDate() }} />
            <div className="game-stage-floor" aria-hidden="true"><div className="game-equipped-ring" data-frame-pattern={growth ? equippedFramePattern(growth) : 'plain'} style={{borderColor: growth ? equippedFrameColor(growth) : undefined}} /><Swords /></div>
          {/* ★2026-10-01 D：とびら君をドラッグで回せる（モンスト風）★ ちょんと押すと今までどおり着せ替え */}
          {growth && (() => {
            const poseSrc = equippedPoseSrc(growth);
            const dailyName = daysAway >= 3 ? 'wakeup' : 'greet';
            const playDaily = greetPlay && !dailyDone && TOBIRA_MOTIONS[dailyName].ready;
            const playWalk = poseSrc === '/mascots/basic.webp' || poseSrc === '/mascots/walking.webp';
            return <div className="game-mascot-button" data-home-mascot>
              <SpinMascot
                className="home-mascot-wrap"
                label="とびら君（左右にドラッグで回す・押すと着せ替え）"
                onTap={onGrowth ? () => onGrowth('outfit') : undefined}
                backChildren={<><img className="home-mascot-art" src={poseSrc} alt="" draggable={false} /><TobiraAccessories progress={growth} /></>}
              >
                {/* 動画は静止画と人物の大きさ・位置が違い、歩くたびに頭も動く。静止画用のアクセサリを重ねると
                    メガネや帽子が動画の顔からはみ出すので、動画が出ている間は動画に合わせて動くアクセサリ
                    （WalkAccessories）を動画の上に、静止画に戻ったときだけ従来のアクセサリを静止画の上に重ねる */}
                <TobiraMotion
                  name={playDaily ? dailyName : 'walk'}
                  play={playDaily || playWalk}
                  onDone={playDaily ? () => setDailyDone(true) : undefined}
                  overlay={playDaily ? () => <TobiraAccessories progress={growth} /> : (clock) => <WalkAccessories progress={growth} clock={clock} />}
                >
                  <img className="home-mascot-art" src={poseSrc} alt="あなたのとびら君" draggable={false} loading="eager" decoding="sync" onError={event => {
                    const image = event.currentTarget;
                    if (image.getAttribute('src') !== '/mascots/basic.webp') image.src = '/mascots/basic.webp';
                  }} />
                  <TobiraAccessories progress={growth} />
                </TobiraMotion>
              </SpinMascot>
              {/* 「マイとびら」の札（2026-10-20）：名前とレベルを別の色にし、レベルは金のメダル風に */}
              <span className="my-tobira-tag"><i className="my-tobira-name">マイとびら</i><b className="my-tobira-lv">Lv.{levelOf(growth.xp).level}</b></span>
            </div>;
          })()}
          {/* お供（2026-11-03）：とびら君のとなりに、きせかえで選んだお供が並ぶ。押すときせかえへ */}
          {growth && equippedCompanion(growth) && <button type="button" className="home-companion" data-home-companion aria-label="お供（押すと着せ替え）" onClick={onGrowth ? () => onGrowth('outfit') : undefined}>
            <CompanionArt value={equippedCompanion(growth)} size={88} className="home-companion-art" />
          </button>}
        </section>
        {/* ★ホームの3本柱（2026-10-01）★
            演習する（ひとりで学ぶ）／対戦する（ひとりで・みんなで）を同じ大きさで左右に、
            その下に復習（苦手をなくす）を横長で。★2026-10-28：「記録」はマイページ › 記録 だけに置く（ここは解きなおす場所）★科目の帯は「演習する」の中（科目選択）へ移した。 */}
        <section className={`game-action-deck home-pillars ${!onBattle ? 'without-battle' : ''}`} aria-label="学習の入口" data-home-arena={onBattle ? '' : undefined}>
          <button type="button" className="home-pillar home-pillar-solo game-solo" data-home-practice onClick={onPractice ?? (() => (onStudyMode ? onStudyMode('practice') : onStart()))}>
            <span className="home-pillar-icon" aria-hidden="true"><Edit3 /></span><strong>演習する</strong><small>ひとりで学ぶ</small>
          </button>
          {onBattle && <button type="button" onClick={onBattle} className="home-pillar home-pillar-battle home-battle-button" aria-label="対戦する（ひとりで・みんなで）" data-home-battle>
            <span className="home-pillar-icon" aria-hidden="true"><Swords /></span><strong>対戦する</strong><small>ひとりで・みんなで</small>
          </button>}
        </section>
        <section className="home-review-rush" aria-label="復習と短時間チャレンジ">
        <button type="button" className="home-review-wide game-review" aria-label={`復習（苦手をなくす）${reviewDueCount > 0 ? `・今日の復習 ${reviewDueCount}問` : ''}`} onClick={onNoteList} data-home-review>
          <span className="home-pillar-icon" aria-hidden="true"><Repeat2 /></span>
          <span className="home-review-text"><strong>復習</strong><small>苦手をなくす</small></span>
          {reviewDueCount > 0 ? <b>今日 {reviewDueCount}問</b> : <ChevronRight aria-hidden="true" />}
        </button>
          {onGrowth && <button type="button" className="home-rush-card" onClick={() => onGrowth('rush')} aria-label="マナラッシュ（60秒チャレンジ）を開く" data-home-rush><Zap size={20} /><span><strong>マナラッシュ</strong><small>60秒チャレンジ</small></span></button>}
        </section>
        <div className={`game-home-utility arena-home-bottom ${onOpenClass ? 'has-four' : 'has-three'}`}>
          <button type="button" aria-label="アプリ紹介を開く" onClick={onIntro}><ShieldCheck size={17} />使い方</button>
          {onGrowth && <button type="button" onClick={() => onGrowth('missions')}><Target size={17} />ミッション</button>}
          {onOpenClass && (
            <button
              type="button"
              onClick={onOpenClass}
              aria-label={unreadClassChatCount > 0 ? `クラスを開く（未読チャット${unreadClassChatCount}件）` : 'クラス（宿題・先生とチャット・参加コード）を開く'}
              data-open-class
              style={{ position: 'relative', background: 'linear-gradient(135deg, #f2faf8, #eef5fc)', borderColor: '#bfe0d8', color: '#1f5e56', fontWeight: 800 }}
            >
              <School size={17} />
              クラス
              {unreadClassChatCount > 0 && (
                <span style={{ position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, padding: '0 5px', borderRadius: 999, background: '#06C755', color: '#fff', fontSize: 10, fontWeight: 900, lineHeight: '18px', textAlign: 'center' }}>
                  {unreadClassChatCount}
                </span>
              )}
            </button>
          )}
          {/* ★開発者の想い「学びの扉」をホームからも（2026-10-05 ご要望「もう少し見やすいところに」）★ タイトル画面だけだと一度しか目に入らない */}
          <button type="button" className="home-philosophy-entry" onClick={() => setShowPhilosophy(true)} aria-label="学びの扉（開発者の想い）を読む" data-open-philosophy><BookHeart size={17} />学びの扉</button>
        </div>
        <section className="desktop-study-summary" aria-label="今日の学習状況">
          <p>STUDY DESK</p><h2><KineticText text="今日の積み重ね" delay={200} /></h2>
          <div><span>連続学習<strong><CountUp value={streak} fromZero duration={900} delay={400} /><small>日</small></strong></span><span>復習待ち<strong><CountUp value={reviewDueCount} fromZero duration={900} delay={500} /><small>問</small></strong></span></div>
          {/* ★連続日数は炎ではなく「開いた扉」で★ 1日＝扉1枚。7枚より先は数字で */}
          <p className="study-doors" aria-label={`連続学習 ${streak}日`}>{Array.from({ length: 7 }, (_, i) => <i key={i} data-open={i < streakDoors(streak).doors || undefined} />)}{streakDoors(streak).extra > 0 && <b>+{streakDoors(streak).extra}</b>}</p>
          <label>{subjectLabel}の進捗 <b><CountUp value={solvedQuestions} fromZero duration={1000} delay={450} /> / {totalQuestions} 問</b></label>
          <div className="mt-progress" role="progressbar" aria-label={`${subjectLabel}の学習進捗`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}><i style={{ width: `${progressPercent}%` }} /></div>
          {/* ゼロには次の一手を */}
          {reviewDueCount === 0 && <p className="study-next">{solvedQuestions === 0 ? '最初の1問で、扉がひとつ開くよ' : '復習はゼロ。新しい問に進もう'}</p>}
        </section>
      </div>
      <dialog ref={progressDialog} className="game-details-dialog" aria-labelledby="home-progress-title">
        <header><h2 id="home-progress-title">学習状況・その他</h2><button type="button" onClick={() => progressDialog.current?.close()} autoFocus>閉じる</button></header>
        <div className="game-details-body arena-home-more"><p>連続学習 {streak}日 ／ {todayFormatted}</p><p>{EXAM_DATE_LABEL}まで {daysUntilExam}日</p>{schoolBrand && <p>{schoolBrand.schoolName}</p>}
          <div className="game-study-progress"><span>{subjectLabel} {solvedQuestions}/{totalQuestions}問</span><div role="progressbar" aria-label="学習進捗" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}><i style={{ width: `${progressPercent}%` }} /></div></div>
          <details className="home-all-progress"><summary>級別の進捗を見る</summary>{subjectProgressDefs.map(def => <p key={def.id}>{def.label} {subjectProgress[def.id]?.solved ?? 0}/{subjectProgress[def.id]?.total ?? 0}問</p>)}</details>
          <FeedbackButton screen="title" variant="text" label="ご意見・ご要望" /><FeedbackReplyInbox />
          {isGuest && !auth.currentUser && <GoogleLinkBanner variant="inline" dismissible />}
        </div>
      </dialog>
      {showPhilosophy && createPortal(<React.Suspense fallback={null}><PhilosophyPage onBack={() => setShowPhilosophy(false)} backLabel="ホームへ" /></React.Suspense>, document.body)}
      {showNotices && <UpdateNoticeModal onClose={() => { setShowNotices(false); setUnreadCount(unreadNoticeCount()); }} />}
    </div>
  );
}
