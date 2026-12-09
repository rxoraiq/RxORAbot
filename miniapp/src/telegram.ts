import { shouldEnableLocalPreview } from './localPreview';

export type TgPaymentStatus = 'paid' | 'cancelled' | 'failed' | 'pending';

export interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
  is_premium?: boolean;
}

export interface TelegramBottomButton {
  text: string;
  isVisible: boolean;
  isActive: boolean;
  iconCustomEmojiId?: string;
  hasShineEffect?: boolean;
  setText(text: string): TelegramBottomButton;
  show(): TelegramBottomButton;
  hide(): TelegramBottomButton;
  enable(): TelegramBottomButton;
  disable(): TelegramBottomButton;
  showProgress(leaveActive?: boolean): TelegramBottomButton;
  hideProgress(): TelegramBottomButton;
  onClick(callback: () => void): TelegramBottomButton;
  offClick(callback: () => void): TelegramBottomButton;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe?: { user?: TelegramUser };
  colorScheme?: 'light' | 'dark';
  version?: string;
  isFullscreen?: boolean;
  onEvent?(eventType: string, callback: (...args: any[]) => void): void;
  offEvent?(eventType: string, callback: (...args: any[]) => void): void;
  themeParams?: Record<string, string>;
  ready(): void;
  expand(): void;
  close?(): void;
  isVersionAtLeast?(version: string): boolean;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  setBottomBarColor?(color: string): void;
  requestFullscreen?(): void;
  exitFullscreen?(): void;
  enableVerticalSwipes?(): void;
  disableVerticalSwipes?(): void;
  openLink?(url: string, options?: Record<string, unknown>): void;
  openInvoice?(url: string, callback?: (status: TgPaymentStatus) => void): void;
  showAlert?(message: string, callback?: () => void): void;
  showConfirm?(message: string, callback: (confirmed: boolean) => void): void;
  HapticFeedback?: {
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred(type: 'error' | 'success' | 'warning'): void;
    selectionChanged(): void;
  };
  BackButton?: {
    show(): void;
    hide(): void;
    onClick(callback: () => void): void;
    offClick(callback: () => void): void;
  };
  MainButton?: TelegramBottomButton;
  SecondaryButton?: TelegramBottomButton;
  Serverless?: {
    call(name: string, input: Record<string, unknown>, callback: (error: any, result: any) => void): void;
  };
}

declare global {
  interface Window { Telegram?: { WebApp?: TelegramWebApp } }
}

export function telegramApp(): TelegramWebApp | undefined {
  return window.Telegram?.WebApp;
}

/** Local UI preview is allowed only on loopback hosts and without an authenticated Telegram bridge. */
export function isLocalPreviewRuntime(app = telegramApp()): boolean {
  return shouldEnableLocalPreview(
    window.location.hostname,
    Boolean(app?.initData?.trim()),
    Boolean(app?.Serverless?.call)
  );
}
