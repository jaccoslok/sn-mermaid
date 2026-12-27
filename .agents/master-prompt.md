# Goal
Build a Supernote E-Ink plugin called **InkMermaid** on macOS using React Native and Supernote's `sn-plugin-lib` SDK. The plugin will take lassoed handwritten text (or typed Mermaid syntax), convert it via OCR, render a crisp high-contrast black-and-white Mermaid diagram, and insert it onto the active Supernote note page.

# Reference Docs & Agent Skills
Before writing code, load and consult these resources so you follow exact `sn-plugin-lib` signatures and E-Ink constraints:
1. Official Supernote Developer Docs: https://docs.supernote.com/en (specifically Plugin Principles, Environment Setup, `PluginNoteAPI`, `PluginCommAPI`, Lasso APIs, and `Picture` insertion).
2. Community Agent Skill & Gotchas: https://github.com/gorlix/supernote-plugin-dev (review and download to this folder `SKILL.md` and `references/` for Supernote plugin lifecycle, floating window sizing, coordinate systems, and packaging rules).
3. Official Template Reference: https://github.com/Ziv-Ink/supernote-plugin-template

# Step 1: Verify & Set Up the macOS Environment
Check my Mac for the required toolchain and guide me through installing any missing pieces:
- Node.js (v18+ or v22+), Watchman (`brew install watchman`), and JDK 17 (`brew install --cask temurin@17`).
- Android Studio / Android SDK (Platform 35, Build-Tools 35.0.0, NDK, and `adb` in `$PATH` via `android-platform-tools`).
- Verify `adb devices` works if my Supernote is connected via USB.

# Step 2: Initialize the Project
1. Scaffold the plugin project using Supernote's official template:
   `npx @react-native-community/cli init InkMermaid --template @supernote-plugin/sn-plugin-template --version 0.79.2`
2. Inspect `PluginConfig.json`, `package.json`, and the Gradle build scripts to confirm how `.snplg` packages are compiled and how `versionCode` increments work (Supernote rejects installs if `versionCode` is not higher than the currently installed version).

# Step 3: Architecture & Phased Implementation Plan
Implement the plugin in clean, testable milestones:

### Phase 1: Hello World & Toolbar Registration
- Register a plugin entry button in the Note toolbar (`PluginNoteAPI` / `PluginManager`).
- Create a minimal, high-contrast E-Ink UI modal/floating panel (pure `#FFFFFF` background, `#000000` 2px borders, no drop shadows or animations) that opens when tapped.
- Build and verify packaging into `InkMermaid.snplg` and test installation on the Supernote (`/storage/emulated/0/MyStyle/` -> Settings > Apps > Plugins).

### Phase 2: Mermaid Rendering Engine (Offline)
- Research and integrate a lightweight way to render Mermaid syntax to an SVG or PNG completely offline inside React Native on Android (e.g., an embedded headless WebView running `mermaid.min.js` with a strict monochrome E-Ink theme—black strokes `#000000`, white fills `#FFFFFF`, thick lines `2px`, clean sans-serif font—captured to PNG/base64, or a pure-JS graph layout + `react-native-svg` view-shot).
- Include a live text editor & preview modal with quick starter templates (`Flowchart`, `Sequence`, `Mindmap`) so users can test diagram rendering immediately even without handwriting.

### Phase 3: Lasso Selection & OCR Integration
- Use `PluginNoteAPI` lasso APIs to detect active lasso selections on the current note page.
- Extract the recognized text from the lasso selection (`RecognData` / `RecogResultData`), clean up common OCR quirks in Mermaid syntax (e.g., `—>` or `->` normalized to `-->`, smart quotes converted to straight quotes), and display the parsed code in an editable preview box so the user can fix any OCR typos before rendering.

### Phase 4: Canvas Insertion
- Convert the rendered monochrome diagram into a PNG file in local storage.
- Use `PluginNoteAPI` (`Picture` / element insertion APIs) to insert the diagram image onto the current note page at the bounding box of the original lasso selection (or center of the viewport if created from scratch), properly scaled to Supernote's coordinate system.

# Rules for Working With Me
- Start by running environment checks on my Mac and initializing the repository.
- Keep all UI strictly E-Ink friendly (high contrast black/white, large touch targets for EMR stylus, zero animations).
- Pause after each phase so I can build the `.snplg` and test it on my physical Supernote device.
