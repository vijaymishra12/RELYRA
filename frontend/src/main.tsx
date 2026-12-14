import { Workspace, Setup } from "./Workspace";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  ArrowUpRight,
  Layers,
  Activity,
  Moon,
  FlaskConical,
  Waypoints,
} from "lucide-react";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "./style.css";

type Entry = {
  id: number;
  at: string;
  state: string;
  reason: string;
  route: { revision: number; weight: number; fault: string };
};
type Data = {
  release: number;
  mode: string;
  events: Entry[];
  message: string;
  samples: null | { count: number; errors: number; millis: number };
  policy: {
    minimum: number;
    maxMillis: number;
    maxError: number;
    seconds: number;
  };
};
const client = new QueryClient();
function App() {
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("Home"),
    [dark, theme] = useState(false),
    [token, login] = useState(""),
    [problem, warn] = useState("");
  return (
    <div className={dark ? "night" : ""}>
      <header>
        <nav>
          <button className="brand" onClick={() => setMode("Home")}>
            <Layers />
            RELYRA
          </button>
          {["Sandbox", "Local Live"].map((x) => (
            <button
              key={x}
              aria-pressed={x === mode}
              onClick={() => setMode(x)}
            >
              {x}
            </button>
          ))}
          <button aria-label="Toggle theme" onClick={() => theme(!dark)}>
            <Moon size={18} />
          </button>
        </nav>
      </header>
      <main>
        {mode === "Home" ? (
          <article>
            <small>RELEASE RELIABILITY PLATFORM</small>
            <h1>
              Deploy smarter.
              <br />
              Release safer.
            </h1>
            <p>
              Move traffic from v1 to v2 in measured steps. Watch candidate
              errors and latency decide when to advance or roll back.
            </p>
            <button className="primary" onClick={() => setMode("Local Live")}>
              Open console <ArrowUpRight />
            </button>{" "}
            <button onClick={() => setMode("Sandbox")}>Try sandbox</button>
            <section className="steps">
              {[10, 50, 100].map((w) => (
                <div key={w}>
                  <small>CANARY / {w}%</small>
                  <Bar w={w} />
                </div>
              ))}
            </section>
          </article>
        ) : mode === "Sandbox" ? (
          <Sandbox />
        ) : token ? (
          <Console
            token={token}
            logout={() => {
              client.clear();
              login("");
            }}
          />
        ) : (
          <form
            key={String(signup)}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              const form = new FormData(e.currentTarget);
              warn("");
              try {
                if (signup) {
                  const created = await fetch("/api/signup", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      name: form.get("name"),
                      email: form.get("username"),
                      password: form.get("key"),
                    }),
                  });
                  if (!created.ok)
                    throw Error(
                      created.status === 409
                        ? "Email already registered. Sign in instead."
                        : created.status === 429
                          ? "Too many attempts. Wait a minute."
                          : "Check your name, email and password.",
                    );
                  setSignup(false);
                }
                const response = await fetch("/api/login", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    username: form.get("username"),
                    password: form.get("key"),
                  }),
                });
                if (!response.ok)
                  throw Error(
                    response.status === 429
                      ? "Too many attempts. Wait a minute."
                      : "Check your username and password.",
                  );
                login((await response.json()).token);
              } catch (ex) {
                warn(String(ex));
              } finally {
                setBusy(false);
              }
            }}
          >
            <small>RELYRA / LIVE</small>
            <h2>{signup ? "Create your account" : "Sign in to RELYRA"}</h2>
            <p>
              {signup
                ? "New accounts can view releases and reports. Use at least 14 characters and up to 72 bytes for your password."
                : "Use your email or assigned username. Sessions last 15 minutes."}
            </p>
            {problem && <p role="alert">{problem}</p>}
            <div className="grid gap-4 max-w-md">
              {signup && (
                <label>
                  Full name
                  <input
                    className="block w-full"
                    name="name"
                    autoComplete="name"
                    maxLength={80}
                    required
                  />
                </label>
              )}
              <label>
                {signup ? "Email" : "Email or username"}{" "}
                <input
                  className="block w-full"
                  type={signup ? "email" : "text"}
                  name="username"
                  autoComplete="username"
                  maxLength={254}
                  required
                />
              </label>{" "}
              <label>
                Password{" "}
                <input
                  className="block w-full"
                  name="key"
                  type="password"
                  minLength={signup ? 14 : undefined}
                  autoComplete={signup ? "new-password" : "current-password"}
                  required
                />
              </label>{" "}
              <button disabled={busy} className="primary">
                {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
              </button>
              <button
                disabled={busy}
                type="button"
                onClick={() => {
                  warn("");
                  setSignup(!signup);
                }}
              >
                {signup
                  ? "Already registered? Sign in"
                  : "Create a free account"}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
function Bar({ w }: { w: number }) {
  return (
    <div className="bar">
      <div style={{ width: w + "%" }} />
    </div>
  );
}
function Sandbox() {
  const [errors, set] = useState(0),
    [ms, delay] = useState(120),
    [count, sample] = useState(50);
  const result =
    count < 20
      ? "Hold · fewer than 20 samples"
      : errors > 5
        ? "Rollback · errors above 5%"
        : ms > 400
          ? "Rollback · latency above 400 ms"
          : "Eligible to advance after observation";
  return (
    <section>
      <small>SIMULATION ONLY</small>
      <h2>Policy sandbox</h2>
      <p>Explore a sample policy. These inputs never change live traffic.</p>
      {(
        [
          ["Requests", count, sample, 100],
          ["Error %", errors, set, 100],
          ["Mean latency (ms)", ms, delay, 1000],
        ] as const
      ).map(([name, value, change, max]) => (
        <label key={name}>
          {name} · {value}
          <input
            type="range"
            min="0"
            max={max}
            value={value}
            onChange={(e) => change(+e.target.value)}
          />
        </label>
      ))}
      <h3 aria-live="polite">{result}</h3>
    </section>
  );
}
function Console({ token, logout }: { token: string; logout: () => void }) {
  const [app, select] = useState("Orders"),
    [profile, pick] = useState("standard");
  const role = JSON.parse(
    atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
  ).scope;
  const manage = ["ADMIN", "DEVOPS"].includes(role);
  const [fault, choose] = useState("off"),
    [error, report] = useState(""),
    [busy, setBusy] = useState(false);
  async function api(path: string, method = "GET") {
    const r = await fetch("/api/" + path, {
      method,
      headers: { Authorization: "Bearer " + token },
    });
    if (!r.ok)
      throw Error(
        r.status === 401
          ? "Session expired. Disconnect and sign in again."
          : r.status === 409
            ? "State changed. Refresh and retry."
            : "Check gateway, demo services and Prometheus (" + r.status + ")",
      );
    return r.json();
  }
  const {
    data: d,
    error: err,
    refetch,
  } = useQuery<Data>({
    queryKey: ["status"],
    queryFn: () => api("status"),
    refetchInterval: 2000,
    retry: false,
  });
  useEffect(() => {
    const abort = new AbortController();
    async function stream() {
      while (!abort.signal.aborted) {
        try {
          const response = await fetch("/api/events", {
            headers: { Authorization: "Bearer " + token },
            signal: abort.signal,
          });
          if (!response.ok || !response.body) return;
          const reader = response.body
            .pipeThrough(new TextDecoderStream())
            .getReader();
          let pending = "",
            last = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            pending += value;
            const chunks = pending.split("\n\n");
            pending = chunks.pop() || "";
            for (const chunk of chunks) {
              const id = chunk.match(/^id:\s*(\d+)/m)?.[1];
              if (id && last !== id) {
                last = id;
                void refetch();
              }
            }
          }
        } catch {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    }
    void stream();
    return () => abort.abort();
  }, [token, refetch]);
  async function act(action: string) {
    setBusy(true);
    report("");
    try {
      await api(
        action +
          "?id=" +
          d!.events[0].id +
          "&fault=" +
          fault +
          "&app=" +
          encodeURIComponent(app) +
          "&profile=" +
          profile,
        "POST",
      );
      await refetch();
    } catch (e) {
      report(String(e));
    } finally {
      setBusy(false);
    }
  }
  if (!d || err)
    return (
      <section>
        {err?.message || "Connecting…"}{" "}
        <button onClick={logout}>Disconnect</button>
      </section>
    );
  const [e] = d.events,
    r = e.route,
    s = d.samples,
    p = d.policy;
  return (
    <>
      <div className="row">
        <small>
          {d.mode.toUpperCase()} / {role}
        </small>
        <button onClick={logout}>Disconnect</button>
      </div>
      <div className="row">
        <h2>Release console</h2>
        <strong>{e.state.replace("_", " ")}</strong>
      </div>
      <section>
        <div className="row">
          <h3>
            <Waypoints />{" "}
            {["APPLYING", "RESTORING"].includes(e.state)
              ? "Requested"
              : "Traffic"}{" "}
            split
          </h3>
          <small>REV {r.revision}</small>
        </div>
        <Bar w={r.weight} />
        <div className="row">
          <b>Stable v1 · {100 - r.weight}%</b>
          <b>Candidate v2 · {r.weight}%</b>
        </div>
        <p aria-live="polite">{d.message}</p>
        <div className="steps">
          {[
            ["Samples", s?.count ?? "—"],
            [
              "Error rate",
              s?.count ? ((100 * s.errors) / s.count).toFixed(1) + "%" : "—",
            ],
            [
              "Mean latency",
              s?.count ? Math.round(s.millis / s.count) + " ms" : "—",
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <h2>{v}</h2>
            </div>
          ))}
        </div>
        <small>
          Gate · {p.minimum} requests minimum · ≤ {p.maxError * 100}% errors · ≤{" "}
          {p.maxMillis} ms · {p.seconds}s observation
        </small>
      </section>
      {manage && (
        <section>
          <h3>
            <FlaskConical /> Failure laboratory
          </h3>
          {!r.weight && <Setup {...{ token, app, select, profile, pick }} />}
          {!r.weight && ["READY", "ROLLED_BACK"].includes(e.state) ? (
            <>
              <label>
                Candidate behavior{" "}
                <select
                  value={fault}
                  onChange={(ev) => choose(ev.target.value)}
                >
                  <option value="off">Healthy</option>
                  <option value="error">HTTP 503</option>
                  <option value="slow">900 ms delay</option>
                </select>
              </label>{" "}
              <button
                disabled={busy}
                className="primary"
                onClick={() => act("start")}
              >
                Start at 10%
              </button>
            </>
          ) : (
            <>
              {e.state === "AWAITING_APPROVAL" && (
                <button disabled={busy} onClick={() => act("approve")}>
                  Approve 100%
                </button>
              )}
              <span>Fault · {r.fault} </span>
              {["WATCHING", "PAUSED"].includes(e.state) && (
                <button
                  disabled={busy}
                  onClick={() => act(e.state === "PAUSED" ? "resume" : "pause")}
                >
                  {e.state === "PAUSED" ? "Resume" : "Pause"}
                </button>
              )}{" "}
              {r.weight > 0 && (
                <button disabled={busy} onClick={() => act("rollback")}>
                  Restore v1
                </button>
              )}
            </>
          )}
          <p>
            Live requests require traffic. Run{" "}
            <code>node scripts/load.mjs</code> in the project directory.
          </p>
          {error && <div role="alert">{error}</div>}
        </section>
      )}
      <Workspace token={token} active={d.release} role={role} />
      <section>
        <h3>
          <Activity /> Decision journal
        </h3>
        {d.events.map((x) => (
          <div className="entry" key={x.id}>
            <small>{new Date(x.at).toLocaleString()}</small>
            <b>{x.state}</b>
            <span>{x.reason}</span>
          </div>
        ))}
      </section>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <App />
  </QueryClientProvider>,
);
