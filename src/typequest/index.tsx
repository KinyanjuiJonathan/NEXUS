import { useEffect, useState } from "react";
import { Keyboard as KeyboardIcon, Rocket, Sprout } from "lucide-react";
import "./typequest.css";
import { music } from "./audio/music";
import { sfx } from "./audio/sfx";
import { onLaunch, onWindowCommand, typequestReady } from "./bridge";
import { moodOf, Play } from "./modes/Play";
import { Break } from "./screens/Break";
import { Campaign } from "./screens/Campaign";
import { Home } from "./screens/Home";
import { Missions } from "./screens/Missions";
import { Modes } from "./screens/Modes";
import { Profile } from "./screens/Profile";
import { Results } from "./screens/Results";
import { Rewards } from "./screens/Rewards";
import { Settings } from "./screens/Settings";
import { Setup } from "./screens/Setup";
import { Stats } from "./screens/Stats";
import { game, useGame } from "./store";
import { Btn, Panel } from "./ui/kit";
import { closeWindow, Shell } from "./ui/Shell";

/**
 * NEXUS TypeQuest: the typing game that lives in its own window.
 *
 * This window never loads the rest of NEXUS. It talks to the same database
 * through its own few commands, and to the main window through three events
 * (see bridge.ts).
 */

let started = false;

// the browser preview and the automated play-throughs drive the game through this
if (import.meta.env.DEV) (window as unknown as { __tq?: typeof game }).__tq = game;

function Welcome() {
  const [name, setName] = useState("");
  const begin = (trial: boolean) => {
    const g = game();
    void g.mutate((s) => ({ ...s, profile: { ...s.profile, name: name.trim().slice(0, 24) || "Typist", onboarded: true } }));
    if (trial) g.play({ mode: "speed", seconds: 60, text: "words", punctuation: false, numbers: false, placement: true });
  };
  return (
    <div className="tq-overlay" style={{ position: "fixed" }}>
      <Panel className="w-[min(620px,94vw)] p-8 tq-rise" lit>
        <div className="flex items-center gap-3">
          <span className="h-12 w-12 rounded-2xl inline-flex items-center justify-center tq-float" style={{ color: "#04121a", background: "linear-gradient(135deg, var(--tq-a), var(--tq-b))" }}>
            <KeyboardIcon size={26} />
          </span>
          <div>
            <p className="tq-label">Welcome to</p>
            <h1 className="tq-display text-[28px] font-bold tq-grad leading-tight">NEXUS TypeQuest</h1>
          </div>
        </div>
        <p className="mt-4 text-[14.5px]" style={{ color: "var(--tq-ink2)" }}>
          A game that teaches your fingers where every key is, so your eyes can stay on the screen. Race, defend, explore and hack your way from the home row to real speed. Accuracy comes first here; the speed follows.
        </p>
        <label className="block mt-5">
          <span className="tq-label">What should we call you?</span>
          <input className="tq-input mt-1.5" value={name} maxLength={24} placeholder="Typist" autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && begin(true)} />
        </label>
        <div className="grid sm:grid-cols-2 gap-3 mt-6">
          <button type="button" className="tq-card p-4" onClick={() => begin(true)}>
            <Rocket size={20} style={{ color: "var(--tq-a)" }} />
            <p className="tq-display font-semibold mt-2">Take the one-minute trial</p>
            <p className="text-xs tq-dim mt-1">Type for a minute and the campaign opens at your level. You can still play every earlier world.</p>
          </button>
          <button type="button" className="tq-card p-4" style={{ ["--tone" as string]: "var(--tq-ok)" }} onClick={() => begin(false)}>
            <Sprout size={20} style={{ color: "var(--tq-ok)" }} />
            <p className="tq-display font-semibold mt-2">Start from the home row</p>
            <p className="text-xs tq-dim mt-1">New to touch typing, or want to unlearn looking down? Begin at world 1 and build it properly.</p>
          </button>
        </div>
        <p className="text-xs tq-dim mt-5">Everything stays on this PC, in the NEXUS database. The game only reads the keyboard while its own window is in front and a round is on screen.</p>
      </Panel>
    </div>
  );
}

function Screens() {
  const screen = useGame((s) => s.screen);
  switch (screen.name) {
    case "home":
      return <Home />;
    case "modes":
      return <Modes />;
    case "setup":
      return <Setup mode={screen.mode} />;
    case "campaign":
      return <Campaign world={screen.world} />;
    case "missions":
      return <Missions />;
    case "stats":
      return <Stats tab={screen.tab} sessionId={screen.sessionId} />;
    case "rewards":
      return <Rewards tab={screen.tab} />;
    case "profile":
      return <Profile />;
    case "settings":
      return <Settings />;
    case "break":
      return <Break kind={screen.kind} minutes={screen.minutes} />;
    case "play":
      return <Play />;
    case "results":
      return <Results />;
  }
}

export default function TypeQuestApp() {
  const ready = useGame((s) => s.ready);
  const error = useGame((s) => s.error);
  const settings = useGame((s) => s.state.settings);
  const onboarded = useGame((s) => s.state.profile.onboarded);
  const screen = useGame((s) => s.screen.name);
  const round = useGame((s) => s.round);

  useEffect(() => {
    if (started) return;
    started = true;
    document.title = "NEXUS TypeQuest";
    void (async () => {
      await game().init();
      // the window is shown once there is something to see
      const launch = await typequestReady();
      if (launch) game().launch(launch);
      void onLaunch((l) => game().launch(l));
      void onWindowCommand((command) => {
        if (command === "close") void closeWindow();
      });
    })();
  }, []);

  // sound follows the settings
  useEffect(() => {
    sfx.configure({ enabled: settings.sfxOn, volume: settings.sfx, keys: settings.keySound });
    music.configure({ enabled: settings.musicOn, volume: settings.music });
  }, [settings.sfxOn, settings.sfx, settings.keySound, settings.musicOn, settings.music]);

  // and the music follows what is on screen
  const roundKey = round?.key;
  useEffect(() => {
    if (!ready) return;
    music.play(screen === "play" && round ? moodOf(round.spec) : "menu");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, screen, roundKey]);

  if (error) {
    return (
      <Shell>
        <div className="h-full flex items-center justify-center p-8">
          <Panel className="p-6 max-w-md text-center">
            <h2 className="tq-display text-lg font-semibold">TypeQuest could not open its data</h2>
            <p className="text-sm mt-2" style={{ color: "var(--tq-bad)" }}>{error}</p>
            <p className="text-xs tq-dim mt-2">Nothing was changed. Close this window and open TypeQuest again from NEXUS.</p>
            <Btn className="mt-4" onClick={() => void closeWindow()}>Close</Btn>
          </Panel>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      {ready ? <Screens /> : <div className="h-full flex items-center justify-center tq-dim text-sm">Loading your progress…</div>}
      {ready && !onboarded && screen !== "play" && screen !== "results" && <Welcome />}
    </Shell>
  );
}
