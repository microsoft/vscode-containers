# Contributing to Container Tools extension for VS Code

Welcome, and thank you for your interest in contributing to Container Tools extension for VS Code!. There are several of ways you can contribute to this extension.

## Ideas, feature requests, and bugs
We are open to all ideas and we want to get rid of bugs! Use the Issues section to either report a new issue, provide your ideas or contribute to existing threads.

## Documentation
The primary documentation for the extension is available at the [VS Code documentation website](https://code.visualstudio.com/docs/containers/overview). If something is unclear or does not ring true, tell us using "unhelpful documentation" link that you can find at the bottom of every page.

If something seems wrong with [the README file](README.md) or [the Container Tools extension wiki](https://github.com/microsoft/vscode-containers/wiki),  please open an issue, or submit a PR with correction!

## Code
To contribute bug fixes, features, or design changes:
  * Clone the repository locally and open in VS Code.
  * Install [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) and [esbuild Problem Matchers](https://marketplace.visualstudio.com/items?itemName=connor4312.esbuild-problem-matchers) for Visual Studio Code.
  * Install the prerequisites in [Building and developing](docs/build-and-dev.md). Microsoft developers, also do the one-time [Package registry](docs/build-and-dev.md#package-registry) setup.
  * Open the terminal (<kbd>CTRL</kbd>+ <kbd>\`</kbd> by default) and run `pnpm install`.
  * To build, open the Command Palette (<kbd>F1</kbd> by default) and type in `Tasks: Run Build Task`.
  * Debug: press <kbd>F5</kbd> (by default) to start debugging the extension.

## Localization
Every user-facing string must be localizable: use `vscode.l10n.t('...')` in code, and a `%key%` placeholder in `package.json` with the English text in [`package.nls.json`](extensions/vscode-containers/package.nls.json). After adding or changing a `vscode.l10n.t` string, run `pnpm --filter vscode-containers run l10n` and commit the updated `extensions/vscode-containers/l10n/bundle.l10n.json`. The lint step fails when it is out of date.

Translations are plain JSON files, one per VS Code display language, and strings without a translation fall back to English. Translations of the extension into Simplified Chinese (`zh-cn`) are included, and you are welcome to improve them or add other languages. See [Localization](docs/localization.md) for how.

## Legal

Before we can accept your pull request you will need to sign a **Contribution License Agreement**. All you need to do is to submit a pull request, then the PR will get appropriately labelled (e.g. `cla-required`, `cla-norequired`, `cla-signed`, `cla-already-signed`). If you already signed the agreement we will continue with reviewing the PR, otherwise system will tell you how you can sign the CLA. Once you sign the CLA all future PR's will be labeled as `cla-signed`.
