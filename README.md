# InkMermaid

InkMermaid is an experimental Supernote plugin for creating Mermaid diagrams on
an E Ink device. Type Mermaid syntax, build a flowchart with a guided editor, or
recognize handwriting selected with the lasso. The plugin renders a
black-and-white preview offline and can export it as a PNG for insertion into
the current note.

The interface is designed for a stylus and E Ink: high contrast, large touch
targets, and no animation. It uses React Native, Supernote's `sn-plugin-lib`,
and a bundled Mermaid renderer.

![Supernote note showing flowchart and sequence diagrams and a work-in-progress mindmap](./Screenshot.png)

## Status

This is early-stage software, not a finished release. The toolbar, preview, and
lasso recognition have been exercised on a Supernote device. The guided
flowchart builder and note-image insertion still need physical-device
verification. Back up important notes and use a test note when trying
insertion.

Current capabilities:

- Edit Mermaid text with live preview and flowchart, sequence, and mindmap
  starter templates.
- Build flowcharts from process and decision nodes, connections, and labels
  without writing Mermaid syntax.
- Recognize a lasso selection using Supernote's built-in handwriting
  recognition, then edit the result before rendering.
- Export the current diagram to a black-and-white PNG and request insertion
  into the active note's current layer.

Known limitations:

- Handwriting recognition can misread identifiers, symbols, and line breaks.
  Review the result; use the guided builder when recognition is unreliable.
- The documented image API does not expose a position or size. Automatic
  placement at the lasso or page center is not implemented; move and resize the
  image manually. Image insertion is supported only in notes, not PDFs or
  other documents.
- Insertion, including whether the note app can read the PNG from the plugin's
  private directory, must be tested on a device. PNG files are currently
  retained in that directory.
- Not every Mermaid diagram type or syntax combination has been tested on the
  device. The bundled renderer and PNG export should be tested when changing
  Mermaid or the WebView.

## Using the plugin

1. Download `InkMermaid.snplg` from the repository's Releases page, or build it
   locally, and install it via **Settings > Apps > Plugins > Add Plugin**.
2. Open a note and choose **InkMermaid** from the toolbar.
3. Type Mermaid text or choose a starter template. Alternatively, select
   **Build flowchart**, add and label nodes, connect them, and choose **Use in
   editor**.
4. Review the preview. For insertion, choose **Insert into note**, grant write
   permission when prompted, then close the plugin and position and resize the
   image on the page.

To try handwriting recognition, first lasso handwriting in a note and choose
**Mermaid from Lasso** from the selection toolbar. Grant read permission, then
review and correct the text. **Recognize lasso** retries the current
selection; it requires an existing lasso action.

The OCR cleanup corrects diagram-type capitalization, converts common
right-arrow symbols to Mermaid arrows, and turns a flowchart label such as
`A[decision: Ready?]` into `A{Ready?}`. It cannot reliably recover words or
structure that the recognition service misread.

## Development setup

These instructions describe the macOS/Android build used for this project.
Other platforms and tool versions have not been verified to the same extent.

### Prerequisites

- Node.js and npm; `package.json` specifies Node 18 or newer.
- Android Studio and Android SDK Platform 35, Build-Tools 35.0.0, NDK
  27.1.12297006, and platform-tools (`adb`).
- A JDK compatible with the Android build. JDK 21 has built this project;
  JDK 17 is recommended in the original setup guidance.
- A Supernote device with plugin support for end-to-end testing. An emulator
  does not replace testing against the Supernote plugin host.
- `jq` or Python 3, plus standard shell tools and `zip`, for the build script.
  Watchman is optional for the one-shot build.

From the repository root, enter the project directory and install dependencies:

```sh
cd InkMermaid
npm ci
```

Run the remaining commands in this section from `InkMermaid/`.

For example, on macOS, configure the Android SDK and JDK paths for your
installation:

```sh
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
export ANDROID_HOME="$HOME/Library/Android/sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
adb devices
```

Adjust these paths and the Java version as needed. A connected device must
appear as `device`, not `offline`, for ADB-based inspection.

### Checks

```sh
npm run lint
npx tsc --noEmit
npm test -- --runInBand
```

The Jest tests cover the builder, OCR normalization, button routing, HTML
transformer, and insertion safeguards. They mock native APIs and cannot establish
that a plugin package works on a real device.

### Build and install

```sh
./buildPlugin.sh
```

The output is `InkMermaid/build/outputs/InkMermaid.snplg` relative to the
repository root. The build bundles the
JavaScript and packages an Android native module for the WebView and file
writer. Check the build log for **BUILD SUCCESSFUL** and **APK build
succeeded**: the packaging script can continue after a native build failure.

Copy the package to the device and use **Settings > Apps > Plugins > Add
Plugin** to select it. For updates, increment `versionCode` in
[`PluginConfig.json`](./InkMermaid/PluginConfig.json), keep the plugin ID stable, rebuild,
and explicitly select the newly built package using **Add Plugin**. Reinstalling
an older managed copy may not install the new build.

### GitHub builds and releases

The [build workflow](./.github/workflows/build-plugin.yml) runs the checks and
builds the plugin on pushes to `main`, pull requests, version tags, and manual
dispatch. Successful runs retain `InkMermaid.snplg` as a workflow artifact;
GitHub may require sign-in to download artifacts.

Pushing a `v`-prefixed tag matching the version in both `package.json` and
`PluginConfig.json` (for example, `v0.0.8`) also creates a GitHub prerelease
with the plugin as a downloadable asset. Increment `versionCode` for device
updates before tagging. Review and test the package on a physical device before
promoting the prerelease; automated checks do not verify device behavior.

## How it works

1. [`index.js`](./InkMermaid/index.js) registers toolbar and selection actions;
   [`buttonEvents.ts`](./InkMermaid/buttonEvents.ts) queues early button events until the
   UI is ready.
2. [`App.tsx`](./InkMermaid/App.tsx) hosts the editor and WebView.
   [`FlowchartBuilder.tsx`](./InkMermaid/FlowchartBuilder.tsx) and
   [`flowchart.ts`](./InkMermaid/flowchart.ts) implement the guided builder and generate
   Mermaid text.
3. [`lassoRecognition.ts`](./InkMermaid/lassoRecognition.ts) requests read permission,
   obtains selected elements, calls the Supernote recognizer, and normalizes
   common OCR errors.
4. [`mermaid.html`](./InkMermaid/android/app/src/main/assets/mermaid.html) contains the
   bundled Mermaid engine, preview, and PNG export. The
   [`html-transformer.js`](./InkMermaid/html-transformer.js) and
   [`metro.config.js`](./InkMermaid/metro.config.js) embed the HTML in the React Native
   bundle. Do not switch to a `file:///android_asset/` URL without testing the
   plugin host: it previously resolved against the host rather than the plugin.
5. [`insertDiagram.ts`](./InkMermaid/insertDiagram.ts) checks the active note and page,
   requests write permission, stores the exported PNG in the plugin directory,
   rechecks the note and page, and calls Supernote's image insertion API.

The renderer is bundled for offline use; installing dependencies and building
may require internet access. Reading a lasso requires `FILE:READ`; modifying a
note requires `FILE:WRITE`. Both permissions are declared in
[`PluginConfig.json`](./InkMermaid/PluginConfig.json) and requested when needed. The
plugin does not need shared-storage permission merely to display the bundled
preview.

The Mermaid JavaScript is already embedded in `mermaid.html`; changing the npm
dependency alone does **not** rebuild that embedded copy. There is currently no
documented regeneration script. Preserve third-party license notices and
verify rendering and export when updating it.

## How to help

Useful contributions include:

- Test the builder and insertion on physical Supernote devices, including
  permission denial, note/page changes, image visibility, and resizing.
- Improve recognition correction without silently changing valid Mermaid text.
- Improve guided diagram creation, readable PNG export, accessibility, and
  E Ink layout while keeping the interface monochrome and animation-free.
- Investigate documented ways to position inserted images and improve handling
  of retained PNGs, without risking existing note content.
- Add focused tests and improve packaging and troubleshooting documentation.

Before a substantial change, discuss the approach with the maintainer. Keep
changes focused, add tests for behavior changes, and run the checks above. For
device-dependent changes, describe what was tested on hardware and what remains
unverified. Bug reports are most useful with device model, firmware and plugin
versions, steps to reproduce, expected and actual behavior, and relevant error
messages. Do not include private notes or sensitive information in reports.

## License and acknowledgments

InkMermaid is licensed under the [MIT License](./InkMermaid/LICENSE). Dependencies and
bundled third-party code have their own licenses and notices.

InkMermaid uses [Mermaid](https://mermaid.js.org/),
[React Native](https://reactnative.dev/), and the
[Supernote plugin SDK](https://docs.supernote.com/en). Its initial project
structure is based on the
[Supernote plugin template](https://github.com/Ziv-Ink/supernote-plugin-template).
The [Supernote plugin development guide](https://github.com/gorlix/supernote-plugin-dev)
is a useful community reference.
