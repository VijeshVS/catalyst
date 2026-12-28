import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';

import { fetchAuditLogs, getErrorMessage } from '../api';
import type { AuditLog } from '../api';
import { useProjectData } from '../workspace/useProject';

const PAGE_SIZE = 50;
const ACTIONS: Record<string, string> = {
  'flag.created': 'Flag created',
  'flag.updated': 'Flag updated',
  'flag.deleted': 'Flag deleted',
  'kill_switch.activated': 'Kill switch activated',
  'kill_switch.deactivated': 'Kill switch deactivated',
  'enable_all.activated': 'Enabled for everyone',
  'enable_all.deactivated': 'Enable-all disabled',
  'rollout.percentage_updated': 'Rollout changed',
  'rule.created': 'Rule created',
  'rule.updated': 'Rule updated',
  'rule.deleted': 'Rule deleted',
  'rule.reordered': 'Rules reordered',
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function summary(log: AuditLog): string {
  const before = record(log.before);
  const after = record(log.after);
  if (log.action === 'rollout.percentage_updated' &&
      typeof before.percentage === 'number' && typeof after.percentage === 'number') {
    return `${before.percentage}% → ${after.percentage}% rollout`;
  }
  if (log.action === 'flag.created' && typeof after.key === 'string') return `Created ${after.key}`;
  const changed = Object.keys(after).filter((key) =>
    JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  return changed.length ? `Changed ${changed.map((key) => key.replaceAll('_', ' ')).join(', ')}`
    : 'Configuration event recorded';
}

function timestamp(value: string): string {
  const date = new Date(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?$/.test(value) ? `${value}Z` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function AuditPage() {
  const { projectId } = useParams();
  const projectData = useProjectData();
  const [env, setEnv] = useState('');
  const [flag, setFlag] = useState('');
  const [action, setAction] = useState('');
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    generation.current += 1;
    setLoading(true);
    setLoadingMore(false);
    setLogs([]);
    setMore(false);
    setError(null);
    fetchAuditLogs(projectId, { flagOnly: true, env: env || undefined, flagId: flag || undefined, action: action || undefined, limit: PAGE_SIZE })
      .then((rows) => {
        if (!active) return;
        setLogs(rows);
        setMore(rows.length === PAGE_SIZE);
      })
      .catch((err: unknown) => { if (active) setError(getErrorMessage(err, 'Could not load change history')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId, env, flag, action, revision]);

  const loadMore = async () => {
    if (!projectId || loadingMore) return;
    const current = generation.current;
    setLoadingMore(true);
    setError(null);
    try {
      const rows = await fetchAuditLogs(projectId, { flagOnly: true, env: env || undefined, flagId: flag || undefined, action: action || undefined, limit: PAGE_SIZE, offset: logs.length });
      if (current !== generation.current) return;
      setLogs((previous) => [...previous, ...rows.filter((row) => !previous.some((item) => item.id === row.id))]);
      setMore(rows.length === PAGE_SIZE);
    } catch (err) {
      if (current === generation.current) setError(getErrorMessage(err, 'Could not load more changes'));
    } finally {
      if (current === generation.current) setLoadingMore(false);
    }
  };

  const flagNames = new Map(projectData.flags.map((item) => [item.id, item.key]));
  const actions = Object.keys(ACTIONS).sort();
  const visible = logs;

  return (
    <section className="audit-history" aria-labelledby="history-title">
      <div className="audit-heading">
        <div>
          <span className="eyebrow">Project activity</span>
          <h2 id="history-title">Change history</h2>
          <p>Review changes to flags, rollouts and targeting rules across environments.</p>
        </div>
        <button className="btn-gold-outline" type="button" onClick={() => setRevision((n) => n + 1)}>Refresh history</button>
      </div>
      <div className="audit-filters">
        <label>Environment
          <select value={env} onChange={(event) => setEnv(event.target.value)}>
            <option value="">All environments</option>
            {projectData.environments.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
          </select>
        </label>
        <label>Flag
          <select value={flag} onChange={(event) => setFlag(event.target.value)}>
            <option value="">All flags</option>
            {projectData.flags.map((item) => <option key={item.id} value={item.id}>{item.key}</option>)}
          </select>
        </label>
        <label>Change type
          <select value={action} onChange={(event) => setAction(event.target.value)}>
            <option value="">All changes</option>
            {actions.map((item) => <option key={item} value={item}>{ACTIONS[item] ?? item}</option>)}
          </select>
        </label>
      </div>
      <p className="audit-count">{visible.length} matching events loaded</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading && <p role="status">Loading change history…</p>}
      {!loading && !error && !visible.length && <p className="audit-empty">No matching flag changes.</p>}
      <ol className="audit-timeline">
        {visible.map((log) => (
          <li key={log.id} className="audit-event">
            <span className={`audit-dot ${log.action.includes('kill_switch.activated') ? 'danger' : ''}`} aria-hidden="true" />
            <div className="audit-event-card">
              <div className="audit-event-top">
                <strong>{ACTIONS[log.action] ?? log.action}</strong>
                {log.env && <span className="audit-env">{log.env}</span>}
                <time dateTime={log.created_at}>{timestamp(log.created_at)}</time>
              </div>
              <code>{flagNames.get(log.flag_id ?? '') ?? log.flag_id ?? 'Unknown flag'}</code>
              <p>{summary(log)}</p>
              <small>By {log.user_email || log.actor}</small>
              <details>
                <summary>View change details</summary>
                <div className="audit-diff">
                  <div><h3>Before</h3><pre>{JSON.stringify(log.before ?? null, null, 2)}</pre></div>
                  <div><h3>After</h3><pre>{JSON.stringify(log.after ?? null, null, 2)}</pre></div>
                </div>
              </details>
            </div>
          </li>
        ))}
      </ol>
      {more && <button type="button" className="btn-gold-outline audit-more" disabled={loadingMore} onClick={() => void loadMore()}>
        {loadingMore ? 'Loading…' : 'Load older changes'}
      </button>}
    </section>
  );
}
