declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
        ready: () => void;
        expand: () => void;
        colorScheme?: string;
        Serverless?: {
          call: (name: string, input: Record<string, unknown>, callback: (error: any, result: any) => void) => void;
        };
      };
    };
  }
}

export function callEndpoint<T>(name: string, input: Record<string, unknown> = {}): Promise<T> {
  const api = window.Telegram?.WebApp?.Serverless;
  if (!api?.call) {
    return Promise.reject(new Error('Open RxORA inside Telegram after the Serverless deployment.'));
  }
  return new Promise((resolve, reject) => {
    api.call(name, input, (error, result) => {
      if (error) reject(new Error(error.message || 'Serverless request failed'));
      else resolve(result as T);
    });
  });
}
