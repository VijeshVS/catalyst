import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchAuditLogs } from '../api';
import { AuditPage } from '../pages/AuditPage';

vi.mock('../api', () => ({
  fetchAuditLogs: vi.fn(),
  getErrorMessage: () => 'Could not load change history',
}));
vi.mock('../workspace/useProject', () => ({
  useProjectData: () => ({
    flags: [{ id: 'f1', key: 'checkout' }],
    environments: [{ id: 'e1', name: 'dev' }],
  }),
}));

const event = {
  id: 'a1', flag_id: 'f1', env: 'dev', actor: 'owner@example.com',
  action: 'rollout.percentage_updated', created_at: '2026-01-01T12:00:00Z',
  before: { percentage: 25 }, after: { percentage: 50 },
};

function renderPage() {
  return render(<MemoryRouter initialEntries={['/projects/p1/audit']}>
    <Routes><Route path="/projects/:projectId/audit" element={<AuditPage />} /></Routes>
  </MemoryRouter>);
}

describe('flag change history', () => {
  beforeEach(() => {
    vi.mocked(fetchAuditLogs).mockReset();
    vi.mocked(fetchAuditLogs).mockResolvedValue([event]);
  });

  it('shows the change, actor and expandable before and after values', async () => {
    renderPage();
    expect(await screen.findByText('25% → 50% rollout')).toBeInTheDocument();
    expect(screen.getByText('checkout', { selector: 'code' })).toBeInTheDocument();
    expect(screen.getByText(/By owner@example.com/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('View change details'));
    expect(screen.getByText('Before')).toBeVisible();
    expect(screen.getByText('After')).toBeVisible();
  });

  it('requests filtered history and handles empty results', async () => {
    renderPage();
    await screen.findByText('25% → 50% rollout');
    vi.mocked(fetchAuditLogs).mockResolvedValue([]);
    fireEvent.change(screen.getByLabelText('Environment'), { target: { value: 'dev' } });
    await waitFor(() => expect(fetchAuditLogs).toHaveBeenLastCalledWith('p1',
      expect.objectContaining({ flagOnly: true, env: 'dev' })));
    expect(await screen.findByText('No matching flag changes.')).toBeInTheDocument();
  });

  it('shows an error and can retry', async () => {
    vi.mocked(fetchAuditLogs).mockRejectedValueOnce(new Error('offline'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load change history');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh history' }));
    expect(await screen.findByText('25% → 50% rollout')).toBeInTheDocument();
  });
});
