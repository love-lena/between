"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { GroupComparison, rememberedProfile, type RoomReference } from "./GroupComparison";

type Question = {
  id: string;
  number: string;
  title: string;
  prompt: string;
  left: string;
  center: string;
  right: string;
  shortLeft: string;
  shortRight: string;
  leftEmoji: string;
  rightEmoji: string;
};

const QUESTIONS: Question[] = [
  {
    id: "gender-identity",
    number: "01",
    title: "Gender identity",
    prompt: "Which description is closest to the current experience of gender?",
    left: "Masculine-aligned",
    center: "Neither / mixed",
    right: "Feminine-aligned",
    shortLeft: "Masculine",
    shortRight: "Feminine",
    leftEmoji: "👨",
    rightEmoji: "👩",
  },
  {
    id: "gender-expression",
    number: "02",
    title: "Gender expression",
    prompt: "How does gender most often show up in presentation or style?",
    left: "Masculine",
    center: "Neutral / mixed",
    right: "Feminine",
    shortLeft: "Masculine",
    shortRight: "Feminine",
    leftEmoji: "👨",
    rightEmoji: "👩",
  },
  {
    id: "sexual-orientation",
    number: "03",
    title: "Sexual orientation",
    prompt: "When sexual attraction is present, where does it tend to point?",
    left: "Toward men",
    center: "No single-gender pull",
    right: "Toward women",
    shortLeft: "Men",
    shortRight: "Women",
    leftEmoji: "👨",
    rightEmoji: "👩",
  },
  {
    id: "sexual-drive",
    number: "04",
    title: "Sexual drive",
    prompt: "How often or strongly does sexual desire tend to appear?",
    left: "Little or none",
    center: "Variable",
    right: "Frequent / strong",
    shortLeft: "Low",
    shortRight: "High",
    leftEmoji: "💤",
    rightEmoji: "🔥",
  },
  {
    id: "romantic-desire",
    number: "05",
    title: "Romantic desire",
    prompt: "How often or strongly does romantic desire tend to appear?",
    left: "Little or none",
    center: "Variable",
    right: "Frequent / strong",
    shortLeft: "Low",
    shortRight: "High",
    leftEmoji: "🤍",
    rightEmoji: "❤️",
  },
  {
    id: "relationship-attitude",
    number: "06",
    title: "Relationship attitude",
    prompt: "Which relationship structure feels most natural or appealing?",
    left: "Exclusive / monogamous",
    center: "Depends on context",
    right: "Open / polyamorous",
    shortLeft: "Exclusive",
    shortRight: "Open",
    leftEmoji: "1️⃣",
    rightEmoji: "♾️",
  },
  {
    id: "sexual-exploration",
    number: "07",
    title: "Sexual exploration",
    prompt: "Where does sexual taste tend to fall?",
    left: "Vanilla / familiar",
    center: "A mix of both",
    right: "Kinky / exploratory",
    shortLeft: "Vanilla / familiar",
    shortRight: "Kinky / exploratory",
    leftEmoji: "🏠",
    rightEmoji: "😈",
  },
];

const PROFILE_STORAGE_KEY = "between-profile-v1";
const QUESTION_LABELS = QUESTIONS.map((question) => question.title);
const QUESTION_AXES = QUESTIONS.map((question) => ({ left: question.shortLeft, right: question.shortRight }));

const VALUE_STRENGTHS = [
  "Strongly",
  "Mostly",
  "Slightly",
  "Neutral",
  "Slightly",
  "Mostly",
  "Strongly",
];

function choiceLabel(question: Question, index: number) {
  if (index === 3) return question.center;
  return `${VALUE_STRENGTHS[index]} ${index < 3 ? question.left : question.right}`;
}

function makeShareText(answers: Record<string, number>, shareLink: string) {
  const rows = QUESTIONS.map((question) => {
    const value = answers[question.id] ?? 4;
    const position = Math.round(((value - 1) / 6) * 4);
    const marker = Array.from({ length: 5 }, (_, index) => index === position ? "◆" : "◇").join("");
    return `${question.leftEmoji}  ${marker}  ${question.rightEmoji}  ${question.title}`;
  });

  return [
    ...(shareLink ? [`Join my Between group: ${shareLink}`, ""] : []),
    "BETWEEN · PROFILE",
    ...rows,
  ].join("\n");
}

function subscribeToLocation(callback: () => void) {
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener("popstate", callback);
  };
}

function locationSnapshot() {
  return `${window.location.origin}${window.location.pathname}\n${window.location.hash}`;
}

export default function Home() {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [view, setView] = useState<"quiz" | "results">("quiz");
  const [restored, setRestored] = useState(false);
  const [copied, setCopied] = useState(false);
  const [groupShareLink, setGroupShareLink] = useState("");
  const [inspectedProfile, setInspectedProfile] = useState<{ nickname: string; values: number[] } | null>(null);
  const [shareBaseUrl, hash] = useSyncExternalStore(subscribeToLocation, locationSnapshot, () => "\n").split("\n", 2);
  const sharedRoom = useMemo<RoomReference | null>(() => {
    const roomMatch = hash.match(/^#group=([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})$/);
    return roomMatch ? { roomId: roomMatch[1], key: roomMatch[2] } : null;
  }, [hash]);
  const invalidRoomLink = hash.startsWith("#group=") && !sharedRoom;
  const answeredCount = Object.keys(answers).length;
  const complete = answeredCount === QUESTIONS.length;
  const shareText = makeShareText(answers, groupShareLink);
  const displayedValues = inspectedProfile?.values ?? QUESTIONS.map((question) => answers[question.id]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const stored = sessionStorage.getItem(PROFILE_STORAGE_KEY);
      if (stored) {
        try {
          const parsed = JSON.parse(stored) as { answers?: Record<string, number>; view?: string };
          const nextAnswers: Record<string, number> = {};
          for (const question of QUESTIONS) {
            const value = parsed.answers?.[question.id];
            if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 7) {
              nextAnswers[question.id] = value;
            }
          }
          setAnswers(nextAnswers);
          if (parsed.view === "results" && Object.keys(nextAnswers).length === QUESTIONS.length) setView("results");
        } catch {
          sessionStorage.removeItem(PROFILE_STORAGE_KEY);
        }
      }
      setRestored(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (restored) sessionStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ answers, view }));
  }, [answers, restored, view]);

  useEffect(() => {
    if (!sharedRoom) return;
    let active = true;
    void rememberedProfile(sharedRoom).then((profile) => {
      if (!active || !profile) return;
      setAnswers(Object.fromEntries(QUESTIONS.map((question, index) => [question.id, profile.values[index]])));
      setView("results");
    }).catch(() => undefined);
    return () => { active = false; };
  }, [sharedRoom]);

  const updateGroupShareLink = useCallback((link: string) => {
    setGroupShareLink(link);
    setCopied(false);
  }, []);

  const updateAnswer = (id: string, value: number) => {
    setAnswers((current) => ({ ...current, [id]: value }));
    setCopied(false);
  };

  const copyResults = async () => {
    await navigator.clipboard.writeText(shareText);
    setCopied(true);
  };

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Between, home">
          <span className="brand-mark" aria-hidden="true">B</span>
          <span>BETWEEN</span>
        </a>
        <div className="header-meta">
          <span>{view === "quiz" ? "7 dimensions" : "Profile"}</span>
          <span className="hairline" aria-hidden="true" />
          <span>No account</span>
        </div>
      </header>

      {view === "quiz" ? (
        <>
          <section className="intro" id="top">
            <h1>Gender, attraction & relationships</h1>
            <div className="intro-copy">
              <p>
                Choose the position closest to current experience. Seven clear options preserve
                nuance without pretending to measure an exact point.
              </p>
              <p className="quiet">
                Identity, attraction, desire, and behavior can differ. Each dimension stands on its own.
              </p>
            </div>
            {sharedRoom ? (
              <p className="shared-profile-note"><strong>Friend group ready.</strong> Answer the seven dimensions to join the graph.</p>
            ) : invalidRoomLink ? (
              <p className="shared-profile-note invalid-link-note"><strong>This group link is incomplete or invalid.</strong> Ask for a fresh link, or continue to make a new profile.</p>
            ) : null}
          </section>

          <form
            className="quiz"
            onSubmit={(event) => {
              event.preventDefault();
              if (complete) setView("results");
            }}
          >
            {QUESTIONS.map((question) => {
              const selected = answers[question.id];
              return (
                <fieldset className={`question ${selected ? "answered" : ""}`} key={question.id}>
                  <legend>
                    <span className="question-number">{question.number}</span>
                    <span>
                      <span className="question-title">{question.title}</span>
                      <span className="question-prompt">{question.prompt}</span>
                    </span>
                  </legend>
                  <div className="scale-wrap">
                    <div className="scale-labels" aria-hidden="true">
                      <span>{question.left}</span>
                      <span>{question.center}</span>
                      <span>{question.right}</span>
                    </div>
                    <div className="scale" role="radiogroup" aria-label={`${question.left} to ${question.right}`}>
                      {VALUE_STRENGTHS.map((_, index) => {
                        const value = index + 1;
                        return (
                          <label className="choice" key={value}>
                            <input
                              type="radio"
                              name={question.id}
                              value={value}
                              checked={selected === value}
                              onChange={() => updateAnswer(question.id, value)}
                              aria-label={choiceLabel(question, index)}
                            />
                            <span aria-hidden="true">{value}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="mobile-anchors" aria-hidden="true">
                      <span>{question.left}</span>
                      <span>{question.center}</span>
                      <span>{question.right}</span>
                    </div>
                  </div>
                </fieldset>
              );
            })}

            <div className="submit-row">
              <div>
                <p className="progress-label">{answeredCount} of {QUESTIONS.length} answered</p>
                <div className="progress-track" aria-hidden="true">
                  <span style={{ width: `${(answeredCount / QUESTIONS.length) * 100}%` }} />
                </div>
              </div>
              <button className="primary" type="submit" disabled={!complete}>
                View profile <span aria-hidden="true">→</span>
              </button>
            </div>
          </form>
        </>
      ) : (
        <section className="results" id="top">
          <div className="results-heading">
            <h1>Gender & sexuality profile</h1>
            <p>{inspectedProfile ? `Viewing ${inspectedProfile.nickname}. Tap their bird again to return to yours.` : "Each marker reflects a current self-description. No position is a diagnosis, score, or ideal."}</p>
          </div>

          <div className="profile-card" role="region" aria-label="Spectrum result profile">
            {QUESTIONS.map((question, index) => {
              const value = displayedValues[index];
              return (
                <div className="profile-row" key={question.id}>
                  <div className="profile-label"><span>{question.shortLeft}</span><span>{question.shortRight}</span></div>
                  <div className="profile-line">
                    <span className="line-center" aria-hidden="true" />
                    <span className="profile-dot" style={{ left: `${((value - 1) / 6) * 100}%` }}>
                      <span className="sr-only">{choiceLabel(question, value - 1)}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="result-actions">
            <button className="text-button" type="button" onClick={() => { setInspectedProfile(null); setView("quiz"); }}>← Revise answers</button>
            <p>Group profiles are encrypted before saving.</p>
          </div>

          <GroupComparison
            labels={QUESTION_LABELS}
            axes={QUESTION_AXES}
            values={QUESTIONS.map((question) => answers[question.id])}
            initialRoom={sharedRoom}
            baseUrl={shareBaseUrl}
            onShareLink={updateGroupShareLink}
            onInspectProfile={(profile) => setInspectedProfile(profile ? { nickname: profile.nickname, values: profile.values } : null)}
          />

          <div className="share-section">
            <div className="share-copy">
              <h2>Copy & share</h2>
              <p>{groupShareLink ? "The group link stays at the top; emoji anchors keep the summary readable anywhere." : "Copy this profile as-is, or start a friend group above to add a private link."}</p>
              <button className="primary copy-button" type="button" onClick={copyResults}>
                {copied ? "Copied" : "Copy results"} <span aria-hidden="true">{copied ? "✓" : "⧉"}</span>
              </button>
              <span className="copy-status" role="status" aria-live="polite">{copied ? "Ready to paste." : ""}</span>
            </div>
            <div className="preview-wrap">
              <div className="preview-bar"><span>LIVE COPY PREVIEW</span><span>PLAIN TEXT</span></div>
              <textarea id="share-preview" readOnly value={shareText} aria-label="Copy results preview" />
            </div>
          </div>
        </section>
      )}

      <footer>
        <span>BETWEEN / Gender & sexuality</span>
        <span>Self-description without diagnosis.</span>
      </footer>
    </main>
  );
}
