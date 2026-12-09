# Termux + GitHub setup

## 1) Prepare Termux
Use a current Termux build from a supported distribution source. Old Play Store builds are deprecated.
```bash
pkg update -y && pkg upgrade -y
pkg install nodejs-lts git gh openssh unzip nano -y
node --version
npm --version
git --version
gh --version
```
Telegram Serverless CLI requires Node.js 18 or newer. If `nodejs-lts` is not present in your configured repository, try `pkg install nodejs`.

Optional access to Android shared storage:
```bash
termux-setup-storage
```

## 2) Extract project
```bash
cd ~
unzip ~/storage/downloads/RxORA-Telegram-Serverless-V2.zip
cd RxORA-Telegram-Serverless-V2
npm install
npm run build
```

## 3) Push into the existing repository
The supplied repository is `https://github.com/rxoraiq/RxORAbot.git` and was verified as an empty repository on `main`. It is currently **public**. Because this project is intended to handle health-related data, change it to **Private** in GitHub Settings → General → Change repository visibility before publishing the source, if that matches your intended collaboration model.

Then run from the project root:
```bash
git init -b main
git add .
git status
git commit -m "Initial RxORA Telegram Serverless V2"
gh auth login
git remote add origin https://github.com/rxoraiq/RxORAbot.git
git push -u origin main
```
If `origin` already exists, use `git remote set-url origin https://github.com/rxoraiq/RxORAbot.git` instead. Never commit `.tgcloud/credentials`, Bot API tokens, CLI access tokens or external provider keys.

## 4) Normal Git workflow
```bash
git status
git add .
git commit -m "Describe the change"
git push
```
