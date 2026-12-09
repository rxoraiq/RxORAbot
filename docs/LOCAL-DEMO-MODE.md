# RxORA Local Demo Mode

## Purpose

Local Demo Mode lets the Mini App UI and the Phase 3 medical calculation workspace be inspected in a normal mobile/desktop browser without Telegram `initData`.

## Activation rules

The mode activates only when all conditions hold:

- The browser origin is `localhost`, `127.0.0.1`, or IPv6 loopback.
- There is no authenticated Telegram runtime with both non-empty `initData` and the Serverless bridge.

The hosted TgCloud origin is never eligible for this fallback. A valid Telegram runtime always takes precedence.

## Demo behavior

- Uses a synthetic demo profile and placeholder subscription plans.
- Starts past the Terms/Privacy gate for UI review only; it does not record any consent on the server.
- Language and theme preferences are local to the browser.
- Dose, unit conversion, infusion, dilution and calculation-history UI can be tested locally. Calculation history remains in React memory and is lost on refresh.
- Prescription previews, where used, stay in the browser and are not uploaded.
- Payment, subscription changes, activation-code redemption, account deletion and owner operations are not executed.
- The demo banner warns that all data are synthetic and calculations are for UI/engineering testing, not clinical recommendations.

## Run on Termux

```bash
cd ~/RxORA-Telegram-Serverless-V2
npm run build
npm run preview -- --host 127.0.0.1
```

Open `http://127.0.0.1:4173` in the same Android device browser. Keep Termux running while previewing.

## Safety boundary

This mode is a browser-only preview convenience. It does not create a mock authenticated Telegram identity, does not alter Serverless authentication, and must not be used to validate real patient data, payments, reminders or live medical decisions.
