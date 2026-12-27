import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import demoVideo from '../assets/catalyst-demo.mp4';

const FEATURES = [
  {
    icon: '✦',
    title: 'Feature Flags',
    description: 'Give every team a shared language for turning ideas on, safely and incrementally.',
  },
  {
    icon: '!',
    title: 'Emergency Kill Switch',
    description: 'Put a calm, immediate stop between a bad release and your users.',
  },
  {
    icon: '↗',
    title: 'Percentage Rollout',
    description: 'Ship to 1% or 100% with deterministic, sticky audience bucketing.',
  },
  {
    icon: '◈',
    title: 'SDK-Ready Bootstrap',
    description: 'One versioned snapshot powers fast, low-latency evaluation everywhere.',
  },
];

const PROBLEMS = [
  {
    title: 'Immediate user exposure',
    description:
      'A feature reaches 100% of users the moment the deployment finishes, so a single bug or unexpected behaviour lands with full blast radius.',
  },
  {
    title: 'Deployment-dependent rollbacks',
    description:
      'Disabling a faulty feature needs another code change, another build, another deploy — minutes or hours instead of one toggle.',
  },
  {
    title: 'No gradual rollout',
    description:
      'There is no 1% → 25% → 100% ramp, and no way to hand a feature to beta testers or one named account before everyone else.',
  },
  {
    title: 'No emergency kill switch',
    description:
      'On-call engineers cannot switch a problem feature off during a live incident without triggering another deployment.',
  },
];

const REQUIREMENTS = [
  ['01', 'Control exposure', 'Release to a small, stable audience and increase the percentage as confidence grows.'],
  ['02', 'Target the right users', 'Enable a feature for a beta group or customer segment using attribute rules.'],
  ['03', 'Stop a faulty feature', 'Give operators an emergency switch and a record of configuration changes.'],
];

const RESULTS = [
  ['0', 'additional deploys to change a rollout', 'Adjust the percentage or kill switch from the dashboard.'],
  ['0', 'Catalyst calls per local check', 'With background refresh, the SDK evaluates the loaded snapshot in memory.'],
  ['0–100%', 'rollout control', 'Increase exposure in stages while keeping the same user in the same bucket.'],
  ['3', 'standard environments', 'Each project starts with dev, staging, and prod, with separate flag states.'],
];

type FlowLine = { value: string; reason?: string };
type FlowExit = { label: string; tone: 'go' | 'stop'; lines: FlowLine[] };

const GATES: Array<{ question: string; note: string; exits: FlowExit[] }> = [
  {
    question: 'Is the kill switch engaged?',
    note: 'Checked before any rule or percentage.',
    exits: [
      { label: 'engaged', tone: 'stop', lines: [{ value: 'false', reason: 'KILL_SWITCH_ACTIVE' }] },
      { label: 'clear', tone: 'go', lines: [{ value: 'continue' }] },
    ],
  },
  {
    question: 'Is the flag enabled for all users?',
    note: 'The audience override beats every rule below it.',
    exits: [
      { label: 'yes', tone: 'stop', lines: [{ value: 'true', reason: 'ENABLE_ALL_USERS' }] },
      { label: 'no', tone: 'go', lines: [{ value: 'continue' }] },
    ],
  },
  {
    question: 'Do targeting rules admit the user?',
    note: 'The first matching rule wins. With no rules, continue to rollout.',
    exits: [
      { label: 'matched or no rules', tone: 'go', lines: [{ value: 'continue' }] },
      { label: 'rules, no match', tone: 'stop', lines: [{ value: 'false', reason: 'DEFAULT_VALUE' }] },
    ],
  },
  {
    question: 'Is the user inside the rollout bucket?',
    note: 'bucket = Murmur3(flag_key:user_id) % 100, sticky for that user.',
    exits: [
      {
        label: 'inside',
        tone: 'go',
        lines: [
          { value: 'rule value', reason: 'RULE_AND_ROLLOUT' },
          { value: 'true', reason: 'PERCENTAGE_ROLLOUT' },
        ],
      },
      {
        label: 'outside',
        tone: 'stop',
        lines: [
          { value: 'opposite', reason: 'RULE_OUTSIDE_ROLLOUT' },
          { value: 'false', reason: 'PERCENTAGE_OUTSIDE_ROLLOUT' },
        ],
      },
    ],
  },
];

const STEPS = [
  ['01', 'Create an organization', 'Give your team a home for every product surface.'],
  ['02', 'Create a project', 'Start with isolated dev, staging, and prod environments.'],
  ['03', 'Add feature flags', 'Shape a rollout with rules, a percentage, and a kill switch.'],
  ['04', 'Evaluate with confidence', 'Connect your app and ship only to the right audience.'],
];

export function LandingPage() {
  const demoDialog = useRef<HTMLDialogElement>(null);
  const [watchingDemo, setWatchingDemo] = useState(false);

  return (
    <div className="landing-page">
      <header className="landing-nav">
        <Link className="landing-brand" to="/">
          <span className="brand-logo">C</span>
          <span>
            <strong>Catalyst</strong>
            <small>Feature control plane</small>
          </span>
        </Link>
        <nav className="landing-nav-links" aria-label="Public navigation">
          <a href="#problem">Problem</a>
          <a href="#task">Task</a>
          <a href="#capabilities">Solution</a>
          <a href="#results">Results</a>
          <a href="#how-it-works">How it works</a>
          <Link className="btn-gold-outline" to="/login">Sign in</Link>
        </nav>
      </header>

      <main>
        <section className="landing-hero">
          <div className="hero-orbit orbit-one" aria-hidden="true" />
          <div className="hero-orbit orbit-two" aria-hidden="true" />
          <div className="hero-grid-mark" aria-hidden="true" />
          <div className="hero-copy">
            <span className="eyebrow hero-eyebrow">Feature release control</span>
            <h1>Ship features<br /><em>on your terms.</em></h1>
            <p>
              A new feature can reach every user the moment it ships. Catalyst lets teams start
              small, expand with confidence, and switch a faulty feature off without another deploy.
            </p>
            <div className="hero-actions">
              <Link className="btn-primary btn-large" to="/app">Get Started <span aria-hidden="true">→</span></Link>
              <button
                type="button"
                className="btn-gold-outline btn-large"
                aria-haspopup="dialog"
                onClick={() => {
                  demoDialog.current?.showModal();
                  setWatchingDemo(true);
                }}
              >
                <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
                  <path fill="currentColor" d="M3 2a1 1 0 0 1 1.5-.86l10 6a1 1 0 0 1 0 1.72l-10 6A1 1 0 0 1 3 14Z" />
                </svg>
                Watch demo
              </button>
              <a className="hero-docs-link" href="/docs">View Docs <span aria-hidden="true">→</span></a>
            </div>
            <dialog
              ref={demoDialog}
              className="demo-dialog"
              aria-labelledby="demo-title"
              onClose={() => setWatchingDemo(false)}
              onClick={(event) => {
                if (event.target === event.currentTarget) event.currentTarget.close();
              }}
            >
              <div className="demo-header">
                <h2 id="demo-title">Catalyst demo</h2>
                <span>40 sec</span>
                <button type="button" className="icon-button" aria-label="Close demo" onClick={() => demoDialog.current?.close()}>
                  ×
                </button>
              </div>
              {watchingDemo && (
                <video src={demoVideo} aria-label="Checkout rollout with Catalyst" controls autoPlay playsInline>
                  <a href={demoVideo}>Download the Catalyst demo</a>
                </video>
              )}
            </dialog>
            <div className="hero-proof">
              <span className="proof-line" />
              <span>Deploy once. Release in stages.</span>
            </div>
          </div>
          <div className="hero-console" aria-label="Catalyst rollout preview">
            <div className="console-glow" aria-hidden="true" />
            <div className="console-window">
              <div className="console-bar"><span /><span /><span /><small>checkout-service / prod</small></div>
              <div className="console-body">
                <div className="console-title-row"><span>Feature flags</span><span className="console-live"><i /> Live</span></div>
                <div className="console-flag-row console-flag-highlight">
                  <div><strong>new-checkout-v2</strong><small>Gradual rollout</small></div>
                  <div className="console-progress"><span style={{ width: '72%' }} /></div>
                  <b>72%</b>
                </div>
                <div className="console-flag-row">
                  <div><strong>instant-search</strong><small>Targeted beta</small></div>
                  <div className="console-status-pill">Active</div>
                  <b>100%</b>
                </div>
                <div className="console-flag-row console-flag-killed">
                  <div><strong>legacy-pricing</strong><small>Emergency switch</small></div>
                  <div className="console-status-pill killed">Killed</div>
                  <b>—</b>
                </div>
                <div className="console-footer"><span>ETag: W/&quot;a4f2:prod:18&quot;</span><span>synced just now</span></div>
              </div>
            </div>
            <div className="console-float-card float-safe"><span className="float-icon">✓</span><span><strong>Start at 0%</strong><small>New flags start with no rollout</small></span></div>
            <div className="console-float-card float-live"><span className="pulse-ring" /><span><strong>Local checks</strong><small>with background refresh</small></span></div>
          </div>
        </section>

        <section className="stack-strip" aria-label="Technology stack">
          <span>Built on a modern, observable stack</span>
          <div><b>FastAPI</b><i>·</i><b>PostgreSQL</b><i>·</i><b>Redis</b><i>·</i><b>React</b></div>
        </section>

        <section className="landing-section problem-section" id="problem">
          <div className="section-intro">
            <span className="eyebrow">01 · Situation</span>
            <h2>One deploy.<br /><em>Everyone affected.</em></h2>
            <p>
              When deployment also means release, a faulty feature can affect everyone at once.
              Teams need a way to limit exposure while they learn how the feature behaves.
            </p>
          </div>
          <div className="problem-grid">
            {PROBLEMS.map((problem, index) => (
              <article className="problem-card" key={problem.title}>
                <span className="problem-index" aria-hidden="true">0{index + 1}</span>
                <h3>{problem.title}</h3>
                <p>{problem.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section task-section" id="task">
          <div className="section-intro">
            <span className="eyebrow">02 · Task</span>
            <h2>Build a release control plane.</h2>
            <p>
              The goal was a platform that lets teams decide who sees a feature, increase exposure
              gradually, and stop it quickly when something goes wrong.
            </p>
          </div>
          <div className="task-grid">
            {REQUIREMENTS.map(([number, title, description]) => (
              <article className="task-card" key={title}>
                <span className="objective-number">{number}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section" id="capabilities">
          <div className="section-intro">
            <span className="eyebrow">03 · Action</span>
            <h2>I built Catalyst.<br /><em>Control at every step.</em></h2>
            <p>A dashboard, an API, and a Python SDK turn release decisions into configurable controls.</p>
          </div>
          <div className="feature-grid">
            {FEATURES.map((feature, index) => (
              <article className={`feature-card feature-card-${index + 1}`} key={feature.title}>
                <span className="feature-icon" aria-hidden="true">{feature.icon}</span>
                <span className="feature-index">0{index + 1}</span>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <span className="feature-arrow" aria-hidden="true">↗</span>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section" id="architecture">
          <div className="section-intro">
            <span className="eyebrow">Action · System design</span>
            <h2>Two planes.<br /><em>One source of truth.</em></h2>
            <p>
              The API manages configuration and serves versioned snapshots. With background refresh
              enabled, the SDK evaluates flags in application memory.
            </p>
          </div>
          <div className="architecture">
            <div className="arch-plane">
              <div className="arch-plane-head"><span>Data plane</span><small>inside your app</small></div>
              <div className="arch-stack">
                <div className="arch-node">
                  <strong>Application code</strong>
                  <small>is_enabled(flag_key, user_id, attributes)</small>
                </div>
                <span className="arch-arrow" aria-hidden="true">↓<em>is_enabled()</em></span>
                <div className="arch-node accent">
                  <strong>catalyst_sdk</strong>
                  <small>single-flight reads · failure backoff</small>
                </div>
                <span className="arch-arrow" aria-hidden="true">↓<em>holds</em></span>
                <div className="arch-node">
                  <strong>In-memory snapshot</strong>
                  <small>flags · rules · environment version</small>
                </div>
              </div>
            </div>
            <div className="arch-connector" aria-hidden="true">
              <small><b>GET /bootstrap</b>If-None-Match · single-flight</small>
              <span className="arch-wire arch-wire-request" />
              <small><b>200 snapshot</b>304 · nothing changed</small>
              <span className="arch-wire arch-wire-response" />
            </div>
            <div className="arch-plane">
              <div className="arch-plane-head"><span>Control plane</span><small>manages configuration</small></div>
              <div className="arch-stack">
                <div className="arch-node">
                  <strong>React 19 Dashboard</strong>
                  <small>org · project · environment</small>
                </div>
                <span className="arch-arrow" aria-hidden="true">↓<em>JWT</em></span>
                <div className="arch-node accent">
                  <strong>FastAPI API</strong>
                  <small>evaluate · bootstrap · audit</small>
                </div>
                <span className="arch-arrow" aria-hidden="true">↓<em>read / write</em></span>
                <div className="arch-node-row">
                  <div className="arch-node">
                    <strong>PostgreSQL 16</strong>
                    <small>flags · rules · state</small>
                  </div>
                  <div className="arch-node">
                    <strong>Redis 7</strong>
                    <small>snapshot cache</small>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <p className="architecture-caption">
            <span aria-hidden="true">✦</span>
            A configuration change bumps the environment version. The SDK picks up the new
            snapshot on its next refresh.
          </p>
        </section>

        <section className="landing-section evaluation-section" id="evaluation">
          <div className="section-intro compact">
            <span className="eyebrow">Action · Evaluation order</span>
            <h2>Four gates.<br /><em>One boolean.</em></h2>
            <p>
              Kill switch → enable to all → rules by priority → percentage rollout. Every branch is
              deterministic, and every branch names its reason.
            </p>
          </div>
          <div className="flow">
            <div className="flow-entry">
              <b>Entry</b>
              <code>is_enabled(flag_key, user_id, attributes)</code>
            </div>
            {GATES.map((gate, index) => (
              <div className="flow-gate" key={gate.question}>
                <span className="flow-step" aria-hidden="true">0{index + 1}</span>
                <div>
                  <h3 className="flow-question">{gate.question}</h3>
                  <small>{gate.note}</small>
                </div>
                <div className="flow-exits">
                  {gate.exits.map((exit) => (
                    <div className={`flow-exit flow-exit-${exit.tone}`} key={exit.label}>
                      <b>{exit.label}</b>
                      {exit.lines.map((line) => (
                        <span key={`${line.value}-${line.reason ?? 'next'}`}>
                          <strong>{line.value}</strong>
                          {line.reason ? <> · <code>{line.reason}</code></> : null}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div className="flow-foot">
              Every path returns a boolean and a reason code — the dashboard playground shows the
              same path for a real user.
            </div>
          </div>
        </section>

        <section className="landing-section results-section" id="results">
          <div className="section-intro">
            <span className="eyebrow">04 · Result</span>
            <h2>Smaller releases.<br /><em>More control.</em></h2>
            <p>
              Teams can release to a small group, expand in stages, and turn a feature off
              without rebuilding the application.
            </p>
          </div>
          <div className="result-grid">
            {RESULTS.map(([value, title, description]) => (
              <article className="result-card" key={title}>
                <strong className="result-value">{value}</strong>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section how-section" id="how-it-works">
          <div className="section-intro compact">
            <span className="eyebrow">From zero to safely live</span>
            <h2>Four steps.<br /><em>One source of truth.</em></h2>
          </div>
          <div className="steps-list">
            {STEPS.map(([number, title, description]) => (
              <div className="step-row" key={number}>
                <span className="step-number">{number}</span>
                <div><h3>{title}</h3><p>{description}</p></div>
                <span className="step-line" aria-hidden="true">→</span>
              </div>
            ))}
          </div>
        </section>

        <section className="landing-cta">
          <div className="cta-mark" aria-hidden="true">✦</div>
          <span className="eyebrow">Your next release is ready</span>
          <h2>Make the brave thing,<br /><em>available now.</em></h2>
          <Link className="btn-primary btn-large" to="/app">Enter the workspace <span aria-hidden="true">→</span></Link>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="footer-brand"><span className="brand-logo tiny">C</span><span><strong>Catalyst</strong><small>Ship with confidence.</small></span></div>
        <div className="footer-links"><a href="/docs">Documentation</a><Link to="/login">Sign in</Link><Link to="/register">Create account</Link></div>
        <small>© 2026 Catalyst. Built for thoughtful teams.</small>
      </footer>
    </div>
  );
}
