import { telegramApp } from './telegram';

export function callEndpoint<T>(
  name: string,
  input: Record<string, unknown> = {}
): Promise<T> {
  const api = telegramApp()?.Serverless;
  if (!api?.call) {
    return Promise.reject(
      new Error('Open RxORA inside Telegram after the Serverless deployment.')
    );
  }

  return new Promise((resolve, reject) => {
    api.call(name, input, (error, result) => {
      if (error) {
        const message = error.message || 'Serverless request failed';
        reject(new Error(message));
        return;
      }
      resolve(result as T);
    });
  });
}
