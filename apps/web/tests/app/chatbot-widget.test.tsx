import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from '@school-portal/shared';

let mockPathname = '/admin/users';
vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

const testUser: User = {
  id: '1',
  role: 'admin',
  name: 'Admin',
  email: 'admin@example.com',
  status: 'active',
  teacherGroupId: null,
};

// NEXT_PUBLIC_CHATBOT_ENABLED is read once at module load (mirroring how
// Next.js inlines it at build time in real deployments), so each scenario
// needs a fresh module registry to pick up a different value.
async function loadWidgetWithFlag(enabled: boolean) {
  process.env.NEXT_PUBLIC_CHATBOT_ENABLED = String(enabled);
  vi.resetModules();
  const { ChatbotWidget } = await import('@/app/chatbot/chatbot-widget');
  const { SessionProvider } = await import('@/lib/use-session');
  return { ChatbotWidget, SessionProvider };
}

describe('ChatbotWidget', () => {
  const originalFlag = process.env.NEXT_PUBLIC_CHATBOT_ENABLED;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockPathname = '/admin/users';
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_CHATBOT_ENABLED = originalFlag;
    vi.resetModules();
  });

  it('renders nothing when the feature flag is off', async () => {
    const { ChatbotWidget, SessionProvider } = await loadWidgetWithFlag(false);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(testUser)));

    const { container } = render(
      <SessionProvider>
        <ChatbotWidget />
      </SessionProvider>
    );
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('renders nothing on the /login page even when enabled', async () => {
    mockPathname = '/login';
    const { ChatbotWidget, SessionProvider } = await loadWidgetWithFlag(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(testUser)));

    const { container } = render(
      <SessionProvider>
        <ChatbotWidget />
      </SessionProvider>
    );
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('lets a signed-in user ask a question and close the widget', async () => {
    const { ChatbotWidget, SessionProvider } = await loadWidgetWithFlag(true);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(testUser))
      .mockResolvedValueOnce(jsonResponse({ answer: 'You are enrolled in Biology.' }));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(
      <SessionProvider>
        <ChatbotWidget />
      </SessionProvider>
    );

    await user.click(await screen.findByRole('button', { name: 'Ask a question' }));
    await user.type(screen.getByLabelText('Question'), 'What classes am I in?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    await waitFor(() => expect(screen.getByText('You are enrolled in Biology.')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByLabelText('Question')).not.toBeInTheDocument();
  });

  it('shows an error message when asking fails', async () => {
    const { ChatbotWidget, SessionProvider } = await loadWidgetWithFlag(true);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(testUser))
      .mockResolvedValueOnce(jsonResponse({ message: 'Chatbot is not configured' }, 503));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(
      <SessionProvider>
        <ChatbotWidget />
      </SessionProvider>
    );

    await user.click(await screen.findByRole('button', { name: 'Ask a question' }));
    await user.type(screen.getByLabelText('Question'), 'Hi');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Chatbot is not configured');
  });

  it('shows a generic error message on a non-API (network) failure', async () => {
    const { ChatbotWidget, SessionProvider } = await loadWidgetWithFlag(true);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(testUser))
      .mockRejectedValueOnce(new Error('network down'));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(
      <SessionProvider>
        <ChatbotWidget />
      </SessionProvider>
    );

    await user.click(await screen.findByRole('button', { name: 'Ask a question' }));
    await user.type(screen.getByLabelText('Question'), 'Hi');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The chatbot is unavailable right now.');
  });
});
