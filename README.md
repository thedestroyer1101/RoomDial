# RoomDial

A landscape music dashboard for a spare Android phone, a wall display, or a desktop browser. RoomDial follows your active Spotify session while the music keeps playing on your speaker. An optional microphone spectrum responds to sound in the room.

**Version 0.1** · Android 9+ · Desktop preview · [MIT license](LICENSE)

![Standard view with Blue Hour artwork, a highlighted lyric, spectrum and playback controls](docs/standard.png)

## Try it in a browser

The silent demo runs without a Spotify account, microphone, or extra Python packages. Use Python 3.9 or newer.

1. Extract the project and open a terminal in the folder containing this README.
2. Run the command below, or double-click **Start_PC.cmd** on Windows.
3. Open [the local preview](http://127.0.0.1:8765/) if the browser doesn't open automatically. Keep the terminal running. Press Ctrl+C to stop.

```powershell
python preview.py
```

On macOS or Linux, use `python3 preview.py` if needed. Use Chrome or Edge for folder access. The preview listens on the local machine only.

Try **Next** to switch between the two demo tracks. *Night Drive* demonstrates a left-to-right lyric fill. *Blue Hour* highlights individual words. Seek into the final 20 seconds to preview **Up Next**.

## Set up the display

- **Standard view** shows album colors, playback controls, timestamps, a progress bar, and an optional lyric line. Open settings with the three dots.
- **Minimalist mode** enlarges the title and spectrum and hides controls. Tap the cover to reopen settings.
- **Room microphone** draws the spectrum from ambient sound. With headphones, the microphone may pick up little music. The simulated spectrum is available in demo mode.
- **Lyrics** expand when both the microphone and simulated spectrum are off. Turn off lyrics to give the spectrum the full area.
- **Idle clock** dims the interface after two minutes paused. Tap to wake. Re-enable the microphone after returning from idle or another app.

![Minimalist view of Night Drive with a larger spectrum and no playback controls](docs/minimal.png)

## Build for Android

Open the repository root in Android Studio. Use JDK 17, Android SDK Platform 35, and the included Gradle 8.9 wrapper. The Android Gradle plugin version is 8.7.3. Let Gradle sync, select a device or emulator, and run the `app` configuration. The first build needs internet access for dependencies.

For a debug APK on Windows, run

```powershell
.\gradlew.bat assembleDebug
```

On macOS or Linux, run `./gradlew assembleDebug`. If the executable bit was lost during extraction, use `sh gradlew assembleDebug`. The output is `app/build/outputs/apk/debug/app-debug.apk`. A local build uses your signing key. Android requires a matching signing key to update an existing installation. Uninstalling the old app erases local data.

The app runs in landscape, keeps the screen awake while in the foreground, and uses Android System WebView. The phone works independently of the desktop preview. There is no boot service or background player.

## Connect Spotify

1. Create your own app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) with Web API access. Use an account that has access to that app. Playback controls require Premium.
2. Register the exact redirect URI for each platform you use.

   | Platform | Redirect URI |
   | --- | --- |
   | Desktop preview | `http://127.0.0.1:8765/` |
   | Android phone or emulator | `roomdial-wall://callback` |

3. In RoomDial settings, paste the **Client ID** and select **Connect**. Sign in through Spotify. On Android, allow the browser to return to RoomDial.
4. Start music on a Spotify device. Changes in RoomDial control that session. Playback updates arrive periodically, so remote changes can take a few seconds to appear.

RoomDial uses authorization code with PKCE. Never put a client secret, password, or token in this repository. See [Privacy and permissions](PRIVACY.md) for the requested scopes and storage details.

## Timed lyrics and queue cache

Use **Import lyrics** for individual files or **Connect folder** for automatic matching. Use UTF-8 files you have permission to display, up to 256 KiB per file. Place files directly in the selected folder. Use the first artist and exact title, or the Spotify track ID for a specific recording.

| Format | Example filename | Display |
| --- | --- | --- |
| Standard or enhanced LRC | `Artist - Title.lrc` | Line sweep or word highlighting |
| Lyricsfile YAML | `Artist - Title.lyricsfile.yaml` | Line or word timing |
| TTML | `Artist - Title.ttml` | Timed paragraphs and spans |

The TTML importer supports a subset of the format. Overlapping voices, translations, and relative timing may not display correctly. For exact ID matching in a connected folder, replace `Artist - Title` with the track ID.

When a folder is connected, RoomDial checks the queue early, then again in the last 27 seconds when possible. A skip can trigger an immediate lookup. The cache holds up to **50 MiB** of file data plus database overhead, evicting the least recently used entries first. Clear the cache after editing a source file and switch tracks to reload. Manual imports are stored separately.

### Optional catalog checks

The online check reports timing availability only. It does not download lyrics. Local lyrics work without it.

To enable this integration in your build, set `projectURL` in [catalog.js](app/src/main/assets/catalog.js) to your project's public HTTPS URL and reload or rebuild. Then enable **Check online word timing**. The URL identifies the client to [LRCLIB](https://lrclib.net/docs). If a matching word-timed record isn't listed, RoomDial checks for an [AMLL TTML](https://github.com/amll-dev/amll-ttml-db) file using the track ID. File presence alone cannot confirm word timing.

## Development

The desktop and Android versions share [the web interface](app/src/main/assets/). The [Android activity](app/src/main/java/dev/roomdial/app/MainActivity.java) handles permissions, file access, and the sign-in callback. [preview.py](preview.py) serves the interface locally.

For the optional browser smoke test, start the desktop preview, then run these commands in a second terminal from the repository root.

```powershell
python -m pip install playwright
python -m playwright install chromium
python tests/smoke.py
```

The test uses simulated Spotify responses, catalog results, and folder entries. It checks login, controls, lyric parsing, queue changes, and cache persistence. It does not require personal credentials.

## License and credits

RoomDial's original code is available under the [MIT License](LICENSE). Bundled components retain their own licenses. See [third-party notices](THIRD_PARTY_NOTICES.md).

RoomDial is an independent project. Spotify, LRCLIB, and AMLL do not sponsor or endorse it. The project license grants no rights to third-party music, lyrics, artwork, or services. Review the [Spotify Developer Policy](https://developer.spotify.com/policy) and applicable provider terms before distributing an integration.
