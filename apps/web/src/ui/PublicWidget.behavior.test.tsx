import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import { ChatDockProvider } from '../site/ChatDockContext';
import { PublicWidget } from './PublicWidget';

vi.mock('../api', () => ({ api: vi.fn() }));

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const apiMock = vi.mocked(api);

beforeEach(() => {
  window.sessionStorage.clear();
  apiMock.mockReset();
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn(() => ({ matches: false }))
  });
  Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, value: vi.fn(() => 1) });
  Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, value: vi.fn() });
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
});

afterEach(cleanup);

describe('public widget transcript resilience', () => {
  it('preserves an interleaved lead confirmation and the frozen typing markup', async () => {
    const leadRequest = deferred<{ duplicate: boolean }>();
    const chatRequest = deferred<{
      answer: string;
      response_language: string;
      sessionId: string;
      sessionToken: string;
    }>();

    apiMock.mockImplementation(<T,>(path: string) => {
      if (path === '/api/public/bot-settings') {
        return Promise.resolve({ quickQuestions: [] }) as Promise<T>;
      }
      if (path === '/api/public/leads') return leadRequest.promise as Promise<T>;
      if (path === '/api/public/chat') return chatRequest.promise as Promise<T>;
      return Promise.reject(new Error(`Unexpected API path: ${path}`));
    });

    const user = userEvent.setup();
    render(
      <ChatDockProvider>
        <PublicWidget />
      </ChatDockProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Open Sunaar chat' }));
    await user.click(screen.getByRole('button', { name: /Need personal assistance/i }));
    await user.type(screen.getByLabelText('Name'), 'Aman');
    await user.type(screen.getByLabelText('Phone'), '9876543210');
    await user.click(screen.getByLabelText(/I agree that Sunaar may contact me/i));
    await user.click(screen.getByRole('button', { name: 'Request callback' }));

    await user.type(screen.getByLabelText('Message Sunaar'), 'Aaj ka gold rate kya hai?');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    const typing = screen.getByLabelText('Sunaar is typing');
    expect({
      parentTag: typing.parentElement?.tagName,
      parentClasses: Array.from(typing.parentElement?.classList ?? []),
      direction: typing.parentElement?.getAttribute('dir'),
      indicatorTag: typing.tagName,
      indicatorClass: typing.className,
      ariaLabel: typing.getAttribute('aria-label'),
      childTags: Array.from(typing.children).map((child) => child.tagName)
    }).toMatchInlineSnapshot(`
      {
        "ariaLabel": "Sunaar is typing",
        "childTags": [
          "I",
          "I",
          "I",
        ],
        "direction": "ltr",
        "indicatorClass": "typing-indicator",
        "indicatorTag": "SPAN",
        "parentClasses": [
          "bubble",
          "assistant",
          "is-typing",
        ],
        "parentTag": "DIV",
      }
    `);

    await act(async () => leadRequest.resolve({ duplicate: false }));
    expect(await screen.findByText('Thank you. Aapki details Sunaar team ke saath securely share ho gayi hain.')).toBeTruthy();
    expect(screen.getByLabelText('Sunaar is typing')).toBeTruthy();

    await act(async () => chatRequest.resolve({
      answer: 'Verified gold rate response',
      response_language: 'en',
      sessionId: 'session-1',
      sessionToken: 'token-1'
    }));

    await waitFor(() => expect(screen.getByText('Verified gold rate response')).toBeTruthy());
    expect(screen.getByText('Thank you. Aapki details Sunaar team ke saath securely share ho gayi hain.')).toBeTruthy();
    expect(screen.queryByLabelText('Sunaar is typing')).toBeNull();
  });
});
