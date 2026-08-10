import { EventEmitter } from 'node:events';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureHttpServer, installGracefulShutdown } from '../services/serverRuntimeService.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('server runtime service', () => {
  it('sets bounded HTTP timeouts and a per-socket request ceiling', () => {
    const server = fakeServer();

    configureHttpServer(server, {
      requestTimeoutMs: 30_000,
      headersTimeoutMs: 15_000,
      keepAliveTimeoutMs: 5000
    });

    expect(server).toMatchObject({
      requestTimeout: 30_000,
      headersTimeout: 15_000,
      keepAliveTimeout: 5000,
      maxRequestsPerSocket: 1000
    });
  });

  it('stops intake, closes idle sockets, and closes SQLite after a graceful signal', async () => {
    const signalSource = new EventEmitter();
    const server = fakeServer();
    let closeCallback: ((error?: Error) => void) | undefined;
    vi.mocked(server.close).mockImplementation((callback?: (error?: Error) => void) => {
      closeCallback = callback;
      return server;
    });
    const closeOrder: string[] = [];
    const closeBackgroundJobs = vi.fn().mockImplementation(async () => {
      closeOrder.push('background');
    });
    const closeDatabase = vi.fn().mockResolvedValue(undefined);
    closeDatabase.mockImplementation(async () => {
      closeOrder.push('database');
    });
    const setExitCode = vi.fn();
    const cleanup = installGracefulShutdown({
      server,
      closeBackgroundJobs,
      closeDatabase,
      graceMs: 10_000,
      signalSource,
      setExitCode,
      exit: vi.fn(),
      logger: { info: vi.fn(), error: vi.fn() }
    });

    signalSource.emit('SIGTERM');
    expect(server.close).toHaveBeenCalledOnce();
    expect(server.closeIdleConnections).toHaveBeenCalledOnce();
    closeCallback?.();
    await vi.waitFor(() => expect(closeDatabase).toHaveBeenCalledOnce());
    expect(closeBackgroundJobs).toHaveBeenCalledOnce();
    expect(closeOrder).toEqual(['background', 'database']);
    expect(setExitCode).toHaveBeenCalledWith(0);
    expect(server.closeAllConnections).not.toHaveBeenCalled();
    cleanup();
  });

  it('forces outstanding connections closed after the shutdown grace period', async () => {
    vi.useFakeTimers();
    const signalSource = new EventEmitter();
    const server = fakeServer();
    const closeDatabase = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();
    installGracefulShutdown({
      server,
      closeDatabase,
      graceMs: 1000,
      signalSource,
      setExitCode: vi.fn(),
      exit,
      logger: { info: vi.fn(), error: vi.fn() }
    });

    signalSource.emit('SIGINT');
    await vi.advanceTimersByTimeAsync(1000);
    await Promise.resolve();

    expect(server.closeAllConnections).toHaveBeenCalledOnce();
    expect(closeDatabase).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledWith(1);
  });
});

function fakeServer() {
  return {
    requestTimeout: 0,
    headersTimeout: 0,
    keepAliveTimeout: 0,
    maxRequestsPerSocket: 0,
    close: vi.fn(),
    closeIdleConnections: vi.fn(),
    closeAllConnections: vi.fn()
  } as unknown as Server;
}
