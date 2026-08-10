import type { Server } from 'node:http';

type HttpTimeoutConfig = {
  requestTimeoutMs: number;
  headersTimeoutMs: number;
  keepAliveTimeoutMs: number;
};

type SignalName = 'SIGTERM' | 'SIGINT';

type SignalSource = {
  once(event: SignalName, listener: () => void): unknown;
  off(event: SignalName, listener: () => void): unknown;
};

type ShutdownOptions = {
  server: Server;
  closeBackgroundJobs?: () => Promise<void>;
  closeDatabase: () => Promise<void>;
  graceMs: number;
  signalSource?: SignalSource;
  setExitCode?: (code: number) => void;
  exit?: (code: number) => never | void;
  logger?: Pick<Console, 'info' | 'error'>;
};

export function configureHttpServer(server: Server, config: HttpTimeoutConfig) {
  server.requestTimeout = config.requestTimeoutMs;
  server.headersTimeout = config.headersTimeoutMs;
  server.keepAliveTimeout = config.keepAliveTimeoutMs;
  server.maxRequestsPerSocket = 1000;
}

export function installGracefulShutdown(options: ShutdownOptions) {
  const signalSource = options.signalSource ?? process;
  const setExitCode = options.setExitCode ?? ((code: number) => (process.exitCode = code));
  const exit = options.exit ?? ((code: number) => process.exit(code));
  const logger = options.logger ?? console;
  let stopping = false;
  let finished = false;
  let forceTimer: NodeJS.Timeout | null = null;

  const finish = async (exitCode: number, forceExit: boolean) => {
    if (finished) return;
    finished = true;
    if (forceTimer) clearTimeout(forceTimer);
    try {
      await options.closeBackgroundJobs?.();
    } catch (error) {
      exitCode = 1;
      logger.error(`Background job close failed during shutdown: ${safeError(error)}`);
    }
    try {
      await options.closeDatabase();
    } catch (error) {
      exitCode = 1;
      logger.error(`Database close failed during shutdown: ${safeError(error)}`);
    }
    setExitCode(exitCode);
    if (forceExit) exit(exitCode || 1);
  };

  const force = () => {
    options.server.closeAllConnections();
    void finish(1, true);
  };

  const shutdown = (signal: SignalName) => {
    if (stopping) {
      force();
      return;
    }
    stopping = true;
    logger.info(`${signal} received; stopping HTTP intake and closing the database.`);
    forceTimer = setTimeout(force, options.graceMs);
    forceTimer.unref();
    options.server.close((error) => {
      if (error) logger.error(`HTTP server close failed: ${safeError(error)}`);
      void finish(error ? 1 : 0, false);
    });
    options.server.closeIdleConnections();
  };

  const onSigterm = () => shutdown('SIGTERM');
  const onSigint = () => shutdown('SIGINT');
  signalSource.once('SIGTERM', onSigterm);
  signalSource.once('SIGINT', onSigint);

  return () => {
    signalSource.off('SIGTERM', onSigterm);
    signalSource.off('SIGINT', onSigint);
    if (forceTimer) clearTimeout(forceTimer);
  };
}

function safeError(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).replace(/[\r\n]+/g, ' ').slice(0, 500);
}
