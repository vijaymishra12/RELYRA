import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

async function request(token: string, path: string, body?: unknown) {
  const response = await fetch("/api/" + path, {
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok)
    throw Error(
      response.status === 409
        ? "Name already registered"
        : response.status === 403
          ? "Access denied"
          : "Request failed (" +
            response.status +
            "). Check the submitted values.",
    );
  return response;
}
function useData<T>(token: string, path: string, period = 0) {
  return useQuery<T>({
    queryKey: [path],
    queryFn: async () => (await request(token, path)).json(),
    enabled: !!path,
    refetchInterval: period || false,
    retry: false,
  });
}
type App = {
  name: string;
  environment: string;
  stable: string;
  candidate: string;
  approval: boolean;
};
type Risk = {
  score: number;
  band: string;
  blocked: boolean;
  reasons: string[];
};
export function Setup({
  token,
  app,
  select,
  profile,
  pick,
}: {
  token: string;
  app: string;
  select: (x: string) => void;
  profile: string;
  pick: (x: string) => void;
}) {
  const apps = useData<App[]>(token, "apps").data;
  const risk = useData<Risk>(
    token,
    "risk?app=" + encodeURIComponent(app),
    10000,
  ).data;
  return (
    <div>
      <p>
        All registrations use the shared local demo route. Only one rollout can
        run at a time.
      </p>
      <label>
        Application{" "}
        <select value={app} onChange={(e) => select(e.target.value)}>
          {apps?.map((a) => (
            <option key={a.name} value={a.name}>
              {a.name} · {a.environment} · {a.stable} → {a.candidate}
              {a.approval ? " · approval required" : ""}
            </option>
          ))}
        </select>
      </label>
      <label>
        {" "}
        Policy{" "}
        <select value={profile} onChange={(e) => pick(e.target.value)}>
          <option value="standard">Standard</option>
          <option value="cautious">
            Cautious · twice the samples and time, half the error limit
          </option>
        </select>
      </label>
      {risk && (
        <p>
          {risk.blocked ? "Blocked · " : ""}Risk index {risk.score}/100 ·{" "}
          {risk.band} · {risk.reasons.join(" · ")}
        </p>
      )}
    </div>
  );
}
type Release = {
  id: number;
  app: string;
  created: string;
  state: string;
  git: string;
  profile: string;
  actor: string;
  risk: number;
  evidence: string;
};
type Point = {
  at: string;
  weight: number;
  samples: number | null;
  errors: number;
  millis: number;
  baseline: number;
  decision: string;
  revision: number;
};
type Passport = {
  release: Release;
  timeline: Point[];
  events: { state: string; reason: string; created: string }[];
};
function PassportView({ token, id }: { token: string; id: number }) {
  const { data: d, error } = useData<Passport>(
    token,
    "passport?release=" + id,
    4000,
  );
  const [index, seek] = useState(-1),
    [threshold, set] = useState(5),
    [ms, limit] = useState(400),
    [failure, warn] = useState("");
  if (!d) return <p>{error?.message || "Loading evidence…"}</p>;
  const r = d.release,
    points = d.timeline,
    i = index < 0 ? points.length - 1 : index,
    point = points[i];
  async function download(ext: string) {
    try {
      const data = await (
        await request(token, "report." + ext + "?release=" + id)
      ).blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(data);
      link.download = "release-" + id + "." + ext;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    } catch (e) {
      warn(String(e));
    }
  }
  const observed =
    point?.samples && point.baseline != null
      ? (100 * point.samples) / (point.samples + point.baseline)
      : null;
  const worst = points
    .slice(0, i + 1)
    .find(
      (x) =>
        x.samples &&
        x.samples >= (r.profile === "cautious" ? 40 : 20) &&
        ((x.errors * 100) / x.samples > threshold || x.millis / x.samples > ms),
    );
  return (
    <>
      <h3>
        Release passport · #{id} / {r.app}
      </h3>
      <p>
        {r.actor} · {r.profile} · {r.git || "No commit supplied"} · Risk{" "}
        {r.risk}/100 · {r.evidence}
      </p>
      <button onClick={() => download("pdf")}>Download PDF</button>{" "}
      <button onClick={() => download("csv")}>Export CSV</button>
      {failure}
      {point && (
        <>
          <h2>Traffic replay</h2>
          <small>Observed candidate share by observation · 0–100%</small>
          <svg
            viewBox="0 0 800 120"
            role="img"
            aria-label="Observed candidate traffic share"
            style={{ width: "100%", background: "#252729", borderRadius: 8 }}
          >
            {points.map((x, j) =>
              x.samples != null &&
              x.baseline != null &&
              x.samples + x.baseline > 0 ? (
                <rect
                  key={j}
                  x={(800 * j) / points.length}
                  y={110 - (100 * x.samples) / (x.samples + x.baseline)}
                  height={(100 * x.samples) / (x.samples + x.baseline)}
                  width={800 / points.length}
                  fill={j === i ? "white" : "#c7f36b"}
                />
              ) : null,
            )}
          </svg>
          <label>
            Observation {i + 1} of {points.length}
            <input
              type="range"
              value={i}
              min={0}
              max={points.length - 1}
              onChange={(e) => seek(+e.target.value)}
            />
          </label>
          <button onClick={() => seek(-1)}>Latest observation</button>
          <p>
            {new Date(point.at).toLocaleString()} · {point.decision}
          </p>
          <p>
            Target {point.weight}% · Observed{" "}
            {observed == null ? "unavailable" : observed.toFixed(1) + "%"} ·{" "}
            {point.samples ?? "Unknown"} candidate requests ·{" "}
            {point.errors ?? "Unknown"} failures this stage
          </p>
          <h3>What if thresholds changed?</h3>
          <label>
            Maximum errors (%){" "}
            <input
              type="number"
              min={0}
              max={100}
              value={threshold}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
          <label>
            {" "}
            Mean latency (ms){" "}
            <input
              type="number"
              min={1}
              value={ms}
              onChange={(e) => limit(+e.target.value)}
            />
          </label>
          <p>
            {worst
              ? "First breach at revision " +
                worst.revision +
                " · " +
                new Date(worst.at).toLocaleString()
              : "No sampled threshold breach through this point."}{" "}
            Simulation uses 20 samples or 40 for cautious. Live routing is
            unchanged.
          </p>
        </>
      )}
      <h3>Decision and incident history</h3>
      {d.events.map((x, j) => (
        <p key={j}>
          <b>{x.state}</b> · {x.reason}
        </p>
      ))}
    </>
  );
}
export function Workspace({
  token,
  active,
  role,
}: {
  token: string;
  active: number;
  role: string;
}) {
  const tabs = [
    "History",
    "Resources",
    ...(["ADMIN", "DEVOPS"].includes(role) ? ["Audit"] : []),
    ...(["ADMIN", "DEVELOPER", "DEVOPS"].includes(role) ? ["Register"] : []),
    ...(role === "ADMIN" ? ["Accounts"] : []),
  ];
  const [tab, change] = useState("History"),
    [chosen, choose] = useState(0),
    [message, report] = useState("");
  const client = useQueryClient();
  const history = useData<Release[]>(
    token,
    tab === "History" ? "history" : "",
    5000,
  );
  const resources = useData<{
    heap: number;
    limit: number;
    cpu: number;
    database: boolean;
  }>(token, tab === "Resources" ? "resources" : "", 5000);
  const audit = useData<{ at: string; actor: string; action: string }[]>(
    token,
    tab === "Audit" ? "audit" : "",
    5000,
  );
  const v = resources.data;
  return (
    <section>
      <div className="row">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              change(t);
              report("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <hr style={{ margin: "24px 0", opacity: 0.18 }} />
      {tab === "History" &&
        (history.data?.length ? (
          <>
            <label>
              Release{" "}
              <select value={chosen} onChange={(e) => choose(+e.target.value)}>
                <option value={0}>Latest</option>
                {history.data.map((r) => (
                  <option key={r.id} value={r.id}>
                    #{r.id} · {r.app} · {r.state}
                  </option>
                ))}
              </select>
            </label>
            <br />
            <br />
            <PassportView
              key={chosen || active}
              id={chosen || history.data[0].id}
              token={token}
            />
          </>
        ) : (
          <p>
            {history.error?.message ||
              "Start a rollout to create a release passport."}
          </p>
        ))}
      {tab === "Resources" &&
        (v ? (
          <p>
            Controller CPU{" "}
            {v.cpu < 0 ? "unavailable" : (v.cpu * 100).toFixed(1) + "%"} · Heap{" "}
            {Math.round(v.heap / 1048576)} of {Math.round(v.limit / 1048576)}{" "}
            MiB · Database {v.database ? "connected" : "unavailable"}
          </p>
        ) : (
          resources.error?.message || "Checking…"
        ))}
      {tab === "Audit" &&
        (audit.data?.map((x, i) => (
          <p key={i}>
            {new Date(x.at).toLocaleString()} · {x.actor} · {x.action}
          </p>
        )) ||
          audit.error?.message ||
          "Loading…")}
      {["Register", "Accounts"].includes(tab) && (
        <form
          key={tab}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = Object.fromEntries(new FormData(form));
            const action =
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ||
              "apps";
            try {
              const res = await request(token, action, {
                ...data,
                approval: data.approval === "on",
              });
              if (action === "members") {
                report("Account saved");
                form.reset();
              } else {
                const risk: Risk = await res.json();
                report(
                  (action === "apps" ? "Registered. " : "") +
                    (risk.blocked ? "Blocked. " : "") +
                    risk.band +
                    " · " +
                    risk.reasons.join(" · "),
                );
                client.invalidateQueries({ queryKey: ["apps"] });
              }
            } catch (e) {
              report(String(e));
            }
          }}
        >
          {tab === "Register" ? (
            <>
              <h3>Register a demo release</h3>
              <p>
                Use version labels for the shared v1 and v2 targets. SQL review
                is static and best effort. No SQL is executed.
              </p>
              {["name", "stable", "candidate", "repository", "git"].map(
                (name, i) => (
                  <label key={name} style={{ display: "block", margin: 10 }}>
                    {name}{" "}
                    <input
                      name={name}
                      required={i < 3}
                      defaultValue={i === 1 ? "v1" : i === 2 ? "v2" : ""}
                    />
                  </label>
                ),
              )}
              <label>
                Environment{" "}
                <select name="environment">
                  <option>development</option>
                  <option>staging</option>
                  <option>production</option>
                </select>
              </label>
              <label>
                {" "}
                <input name="approval" type="checkbox" /> Require approval
              </label>
              <label>
                Migration SQL
                <textarea
                  name="migration"
                  maxLength={16000}
                  className="block border rounded w-full p-3 my-4"
                />
              </label>
              <button value="analyze">Analyze SQL</button>{" "}
              <button value="apps">Register application</button>
            </>
          ) : (
            <>
              <h3>Create or update account</h3>
              <label>
                Username{" "}
                <input
                  name="username"
                  required
                  pattern="[a-z][a-z0-9_]{2,30}"
                />
              </label>
              <label>
                Password{" "}
                <input
                  name="password"
                  type="password"
                  minLength={14}
                  required
                />
              </label>
              <label>
                Role{" "}
                <select name="role">
                  <option>OBSERVER</option>
                  <option>DEVELOPER</option>
                  <option>DEVOPS</option>
                </select>
              </label>
              <button value="members">Save account</button>
            </>
          )}
          <p role="status">{message}</p>
        </form>
      )}
    </section>
  );
}
