# Privacy and permissions

RoomDial has no project-operated backend, advertising, or analytics. The desktop preview serves local assets on the loopback interface. The Android app runs the same interface in a WebView.

## Data leaving your device

| Feature | Recipient and data |
| --- | --- |
| Spotify sign-in | Spotify receives the app client ID, redirect URI, authorization request and PKCE exchange. Sign-in happens on Spotify's site. |
| Playback | Spotify receives authenticated playback state, queue and control requests. Album artwork loads from Spotify's image servers. |
| Optional timing lookup | LRCLIB receives the track title and first artist, plus the configured public project URL in the client header. If needed, GitHub's raw content service receives a file existence request containing the Spotify track ID. Neither receives your Spotify token. |

The timing lookup defaults to off. Like other network services, providers can see connection information such as the requesting IP address. The demo can run locally without contacting these services.

## Permissions and storage

- Spotify scopes are `user-read-playback-state` and `user-modify-playback-state`. Anyone with access to an unlocked display can control the connected session. There is no settings PIN.
- Microphone access is optional. The spectrum is calculated in memory on the device. RoomDial does not save or transmit the captured audio. Let others in the room know when the microphone is active.
- Selected files are read locally. A connected folder grants read access to its contents, so choose a dedicated lyrics directory. A cloud-backed file picker may retrieve files through its own provider.
- The browser profile or Android WebView holds preferences, the client ID, authorization tokens and manual imports in local storage. Tokens are not protected by a separate hardware-backed vault. IndexedDB holds cached lyrics and, on supported browsers, the folder handle. Android can persist the selected folder permission.

## Remove your data

1. Choose **Sign out** to clear local Spotify credentials. Switching to Demo retains the session. To revoke access at Spotify, visit [connected apps](https://www.spotify.com/account/apps/).
2. Choose **Disconnect** to forget the connected folder and clear its cache. **Clear cache** retains the connection. Neither action deletes original files.
3. Use **Clear lyrics** and confirm to remove manual imports.
4. To reset everything, clear site data for the preview origin or clear the Android app's storage. The desktop and Android installations store data separately.

Do not include tokens, authorization callback URLs, browser storage dumps, private lyrics, or unredacted personal screenshots in public bug reports.
