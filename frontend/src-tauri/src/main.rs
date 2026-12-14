// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// Preferred API port. Keep in sync with backend/run_backend.py and
/// frontend/src/api.ts (the TS constant is only the fallback when this side
/// didn't inject one).
const PREFERRED_PORT: u16 = 18473;

/// Tried in order when the preferred port is unusable (a foreign process is
/// listening on it, or our sidecar could not bind). The winner is injected
/// into the webview as `window.__SMRITI_API_BASE__` before any page script
/// runs, so the UI follows automatically.
const FALLBACK_PORTS: [u16; 3] = [18474, 18475, 18476];

/// Sidecar binary relative to the bundle's resource dir.
const BACKEND_EXE: &str = "backend/smriti-backend.exe";
/// Browser extension folder relative to the resource dir.
const EXTENSION_DIR: &str = "extension";

/// How long we hold the window closed waiting for the engine's first breath.
/// Cold PyInstaller starts (AV scans, import-heavy modules) can take a while;
/// past this the UI opens and its own probe loop takes over.
const PRE_WINDOW_WAIT: Duration = Duration::from_secs(15);

/// Marker inside the JSON returned by /api/setup/status — proves the server
/// on the port is actually Smriti and not some unrelated dev server.
const IDENTITY_MARKER: &str = "\"app\":\"smriti\"";

/// CREATE_NO_WINDOW — keeps the sidecar from flashing a console window.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

struct BackendChild(Mutex<Option<Child>>);

/// Engine connection info shared by every webview (main + action-center),
/// so each window injects the same API base + local token before page load.
struct EngineInfo {
    port: u16,
    token: String,
}

fn init_script_for(info: &EngineInfo) -> String {
    // Seed localStorage ONLY when we actually have a token — writing ''
    // would clobber a good token the user saved previously.
    let seed = if info.token.is_empty() {
        String::new()
    } else {
        format!(
            "try{{localStorage.setItem('smriti_token','{}');}}catch(e){{}}",
            js_quote(&info.token)
        )
    };
    format!(
        "window.__SMRITI_API_BASE__ = 'http://127.0.0.1:{}';\
         window.__SMRITI_TOKEN__ = '{}';{}",
        info.port,
        js_quote(&info.token),
        seed
    )
}

enum PortState {
    /// A Smriti engine is already answering here — reuse it.
    SmritiAlive,
    /// Something else owns this port — never adopt it.
    Foreign,
    /// Nothing listening — a candidate for spawning our sidecar.
    Free,
}

fn log(app: &AppHandle, message: &str) {
    let Ok(dir) = app.path().app_log_dir() else { return };
    let _ = std::fs::create_dir_all(&dir);
    let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join("Smriti.log"))
    else {
        return;
    };
    let now = chrono::Local::now();
    let _ = writeln!(
        file,
        "[{}][{}][app_lib][INFO] {}",
        now.format("%Y-%m-%d"),
        now.format("%H:%M:%S"),
        message
    );
}

fn startup_pref_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("startup.json"))
}

fn load_startup_choice(app: &AppHandle) -> Option<bool> {
    let path = startup_pref_path(app).ok()?;
    let text = std::fs::read_to_string(path).ok()?;
    serde_json::from_str::<bool>(&text).ok()
}

fn save_startup_choice(app: &AppHandle, enabled: bool) -> Result<(), String> {
    let path = startup_pref_path(app)?;
    std::fs::write(path, serde_json::to_string(&enabled).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(windows)]
fn set_windows_startup(enabled: bool) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_value = format!("\"{}\"", exe.display());
    let mut cmd = Command::new("reg");
    if enabled {
        cmd.args([
            "add",
            "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
            "/v",
            "Smriti",
            "/t",
            "REG_SZ",
            "/d",
            &exe_value,
            "/f",
        ]);
    } else {
        cmd.args([
            "delete",
            "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
            "/v",
            "Smriti",
            "/f",
            ]);
    }
    let status = cmd
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .map_err(|e| e.to_string())?;

    if !status.success() {
        if !enabled {
            return Ok(());
        }
        return Err(format!("windows startup registration failed with exit code {:?}", status.code()));
    }

    Ok(())
}

#[cfg(not(windows))]
fn set_windows_startup(_enabled: bool) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
fn prompt_startup_permission() -> bool {
    let output = Command::new("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "$answer = [System.Windows.Forms.MessageBox]::Show('Allow Smriti to start automatically when Windows starts and launch its memory backend in the background?', 'Smriti', [System.Windows.Forms.MessageBoxButtons]::YesNo, [System.Windows.Forms.MessageBoxIcon]::Question); if ($answer -eq [System.Windows.Forms.DialogResult]::Yes) { 'YES' } else { 'NO' }",
        ])
        .output();

    match output {
        Ok(result) => {
            let stdout = String::from_utf8_lossy(&result.stdout).trim().to_string();
            stdout == "YES"
        }
        Err(_) => false,
    }
}

#[cfg(not(windows))]
fn prompt_startup_permission() -> bool {
    false
}

fn ensure_startup_permission(app: &AppHandle) -> bool {
    if let Some(saved) = load_startup_choice(app) {
        let _ = set_windows_startup(saved);
        return saved;
    }

    let enabled = prompt_startup_permission();

    if let Err(err) = save_startup_choice(app, enabled) {
        log(app, &format!("failed to persist startup preference: {err}"));
    }

    if let Err(err) = set_windows_startup(enabled) {
        log(app, &format!("failed to update Windows startup registration: {err}"));
    }

    enabled
}

/// Ask `port` who it is by fetching /api/setup/status over a raw socket.
/// No HTTP client dependency needed for one GET.
fn probe_port(port: u16) -> PortState {
    let Ok(addr): Result<SocketAddr, _> = format!("127.0.0.1:{port}").parse() else {
        return PortState::Free;
    };
    let mut stream = match TcpStream::connect_timeout(&addr, Duration::from_millis(800)) {
        Ok(s) => s,
        Err(_) => return PortState::Free,
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(1200)));
    let request =
        format!("GET /api/setup/status HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n");
    if stream.write_all(request.as_bytes()).is_err() {
        return PortState::Foreign;
    }
    let mut response = String::new();
    // Read errors are fine mid-body; whatever arrived decides.
    let _ = stream.read_to_string(&mut response);
    if response.contains(IDENTITY_MARKER) {
        PortState::SmritiAlive
    } else {
        PortState::Foreign
    }
}

/// Pick the launch port: reuse an existing Smriti instance when found, claim
/// the first free port otherwise, refuse to share with foreign servers.
fn resolve_port(app: &AppHandle) -> Result<u16, String> {
    let mut foreign = Vec::new();
    for port in [PREFERRED_PORT].into_iter().chain(FALLBACK_PORTS) {
        match probe_port(port) {
            PortState::SmritiAlive => {
                log(app, &format!("smriti engine already running on :{port} — reusing it"));
                return Ok(port);
            }
            PortState::Free => return Ok(port),
            PortState::Foreign => foreign.push(port),
        }
    }
    Err(format!(
        "every candidate port ({PREFERRED_PORT}, {foreign:?}) is held by other programs"
    ))
}

fn spawn_sidecar(app: &AppHandle, exe: PathBuf, port: u16) -> bool {
    let mut command = Command::new(&exe);
    command
        .current_dir(exe.parent().expect("exe path has a parent"))
        .env("SMRITI_PORT", port.to_string());
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
    match command.spawn() {
        Ok(child) => {
            *app.state::<BackendChild>().0.lock().unwrap() = Some(child);
            log(app, &format!("spawned sidecar {} on port {port}", exe.display()));
            true
        }
        Err(err) => {
            log(app, &format!("failed to spawn sidecar {}: {err}", exe.display()));
            false
        }
    }
}

fn wait_until_healthy(port: u16, deadline: Instant) -> bool {
    while Instant::now() < deadline {
        if matches!(probe_port(port), PortState::SmritiAlive) {
            return true;
        }
        std::thread::sleep(Duration::from_millis(400));
    }
    false
}

/// Bring the engine up (or find one already running) and report which port
/// the UI should talk to.
fn start_backend(app: &AppHandle) -> Result<u16, String> {
    let port = resolve_port(app)?;

    // Reused instance — nothing to spawn.
    if matches!(probe_port(port), PortState::SmritiAlive) {
        return Ok(port);
    }

    let exe = match app.path().resource_dir() {
        Ok(dir) => dir.join(BACKEND_EXE),
        Err(err) => return Err(format!("cannot locate resources: {err}")),
    };

    if !exe.exists() {
        // Dev layout: no bundled sidecar next to the sources. The developer
        // starts the engine themselves (`python run_backend.py`); the shell
        // just publishes the port and lets the UI probe handle the rest.
        log(
            app,
            &format!(
                "sidecar not found at {} — dev mode, expecting a manually started backend",
                exe.display()
            ),
        );
        return Ok(port);
    }

    spawn_sidecar(app, exe, port);
    if wait_until_healthy(port, Instant::now() + PRE_WINDOW_WAIT) {
        Ok(port)
    } else {
        log(
            app,
            &format!(
                "sidecar not healthy yet on :{port} after {}s — opening UI anyway",
                PRE_WINDOW_WAIT.as_secs()
            ),
        );
        Ok(port)
    }
}

/// Read the local-API session token the engine wrote to its data dir
/// (backend/smriti/auth.py: `<exe-dir>/data/.smriti_token` frozen,
/// `repo/data/.smriti_token` in dev). Same user, same machine — no IPC secret
/// passing. Empty string when the engine hasn't written one yet; the UI's
/// fetch patch then sends no header and retries on its probe loop.
fn read_local_token(app: &AppHandle) -> String {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(res) = app.path().resource_dir() {
        // Frozen layout: sidecar at <res>/backend/smriti-backend.exe, so its
        // data dir (paths.backend_dir()/data) is <res>/backend/data.
        candidates.push(res.join("backend").join("data").join(".smriti_token"));
        candidates.push(res.join("data").join(".smriti_token"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("data").join(".smriti_token"));
            candidates.push(dir.join(".smriti_token"));
        }
    }
    // Dev layouts (`tauri dev`, manual `python run_backend.py`): the token
    // lives at <repo>/data/.smriti_token, a few levels above the dev binary
    // (target/debug/) or the frontend cwd — walk up looking for it.
    let mut anchors: Vec<PathBuf> = Vec::new();
    if let Ok(cwd) = std::env::current_dir() {
        anchors.push(cwd);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            anchors.push(parent.to_path_buf());
        }
    }
    for anchor in anchors {
        let mut dir = anchor;
        for _ in 0..7 {
            candidates.push(dir.join("data").join(".smriti_token"));
            candidates.push(dir.join("backend").join("data").join(".smriti_token"));
            if !dir.pop() {
                break;
            }
        }
    }
    for cand in candidates {
        if let Ok(text) = std::fs::read_to_string(&cand) {
            let token = text.trim().to_string();
            if token.len() >= 16 {
                return token;
            }
        }
    }
    String::new()
}

/// Escape a token for single-quoted JS injection (tokens are urlsafe base64,
/// but never trust the file blindly).
fn js_quote(s: &str) -> String {
    s.replace('\\', "\\\\").replace('\'', "\\'")
}

fn kill_backend(state: State<'_, BackendChild>) {
    if let Some(mut child) = state.0.lock().unwrap().take() {
        let _ = child.kill();
        let _ = child.wait();
    }
}

#[tauri::command]
fn extension_path(app: AppHandle) -> Result<String, String> {
    let dir = app
        .path()
        .resource_dir()
        .map_err(|e| e.to_string())?
        .join(EXTENSION_DIR);
    if !dir.exists() {
        return Err(format!("extension folder not bundled at {}", dir.display()));
    }
    Ok(dir.to_string_lossy().into_owned())
}

#[tauri::command]
fn open_in_explorer(path: String) -> Result<(), String> {
    Command::new("explorer")
        .arg(&path)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Open a URL in the system browser. The webview blocks target=_blank
/// navigation, so links must go through here. Strictly http(s) only —
/// quotes and control chars are refused, never handed to a shell raw.
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    let http = url.starts_with("https://") || url.starts_with("http://");
    let clean = !url
        .chars()
        .any(|c| matches!(c, '"' | '\'' | '\n' | '\r' | '`' | '$' | ';' | '|' | '&'));
    if !http || !clean || url.len() > 2048 {
        return Err("refused to open URL".into());
    }
    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn minimize_window(window: tauri::Window) {
    let _ = window.minimize();
}

#[tauri::command]
fn maximize_window(window: tauri::Window) {
    if let Ok(is_max) = window.is_maximized() {
        if is_max {
            let _ = window.unmaximize();
        } else {
            let _ = window.maximize();
        }
    }
}

#[tauri::command]
fn close_window(window: tauri::Window) {
    let _ = window.close();
}

#[tauri::command]
fn start_drag(window: tauri::Window) {
    let _ = window.start_dragging();
}

/// Build (or reveal) the floating Action Center. Narrow + tall by design —
/// a Spotlight-style companion that lives on the desktop independently of
/// the main window, against the same engine (no second backend).
fn open_action_center_inner(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("action-center") {
        let _ = win.show();
        let _ = win.unminimize();
        // A hidden mini widget comes back as the full card.
        let _ = restore_action_center_size(&win);
        let _ = clamp_current(&win, CENTER_FULL_W, CENTER_FULL_H);
        let _ = win.set_focus();
        return Ok(());
    }
    // Copy what the builder needs, then release the state guard before
    // creating the window (builder callbacks may touch app state).
    let script = {
        let info = app.state::<EngineInfo>();
        init_script_for(&info)
    };
    // NOTE: plain "index.html" with NO hash fragment — the frontend picks
    // the action-center UI by window label (see main.tsx). Embedding
    // "#/..." here breaks loading (the fragment gets mangled into the URL
    // path and the webview ends up blank/transparent).
    let _win = WebviewWindowBuilder::new(
        app,
        "action-center",
        WebviewUrl::App("index.html".into()),
    )
    .title("Smriti — Action Center")
    .inner_size(320.0, 500.0)
    .min_inner_size(300.0, 440.0)
    .center()
    .decorations(false)
    .transparent(true)
    // No native shadow: DWM draws it as a rectangle, which would stick out
    // square behind the rounded card. The card's own border defines the edge.
    .shadow(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .focused(true)
    .initialization_script(&script)
    .build()
    .map_err(|e| e.to_string())?;

    Ok(())
}

/// Toggle the floating window: hide when visible, reveal when hidden,
/// create on first use. Wired to the OS-wide hotkey + tray.
fn toggle_action_center(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("action-center") {
        let visible = win.is_visible().unwrap_or(false);
        let minimized = win.is_minimized().unwrap_or(false);
        if visible && !minimized {
            win.hide().map_err(|e| e.to_string())
        } else {
            open_action_center_inner(app)
        }
    } else {
        open_action_center_inner(app)
    }
}

/// Open (or focus) the floating Action Center — invocable from the main
/// window even though the card itself lives independently of it.
#[tauri::command]
fn open_action_center(app: AppHandle) -> Result<(), String> {
    open_action_center_inner(&app)
}

/// Full card + mini widget geometry (logical px).
const CENTER_FULL_W: f64 = 320.0;
const CENTER_FULL_H: f64 = 500.0;
const CENTER_MIN_W: f64 = 300.0;
const CENTER_MIN_H: f64 = 440.0;
const CENTER_MINI: f64 = 64.0;

/// Restore the full card size (used when revealing the window and when
/// expanding back from the mini logo widget).
fn restore_action_center_size(win: &tauri::WebviewWindow) -> Result<(), String> {
    win.set_size(tauri::Size::Logical(tauri::LogicalSize {
        width: CENTER_FULL_W,
        height: CENTER_FULL_H,
    }))
    .map_err(|e| e.to_string())?;
    win.set_min_size(Some(tauri::Size::Logical(tauri::LogicalSize {
        width: CENTER_MIN_W,
        height: CENTER_MIN_H,
    })))
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Current top-left in logical px plus the scale factor.
fn logical_pos(win: &tauri::WebviewWindow) -> Result<(f64, f64, f64), String> {
    let s = win.scale_factor().map_err(|e| e.to_string())?;
    let p = win.outer_position().map_err(|e| e.to_string())?;
    Ok((p.x as f64 / s, p.y as f64 / s, s))
}

/// Move a w×h (logical) rect with desired top-left (x, y) so it stays
/// fully on the window's current monitor.
fn clamp_to_monitor(
    win: &tauri::WebviewWindow,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
) -> Result<(), String> {
    let monitor = win
        .current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "no current monitor".to_string())?;
    let mpos = monitor.position();
    let msize = monitor.size();
    let s = win.scale_factor().map_err(|e| e.to_string())?;
    let (mx, my) = (mpos.x as f64, mpos.y as f64);
    let (mw, mh) = (msize.width as f64, msize.height as f64);
    let (pw, ph) = (w * s, h * s);
    let mut px = x * s;
    let mut py = y * s;
    if pw < mw {
        px = px.clamp(mx, mx + mw - pw);
    } else {
        px = mx;
    }
    if ph < mh {
        py = py.clamp(my, my + mh - ph);
    } else {
        py = my;
    }
    win.set_position(tauri::Position::Physical(tauri::PhysicalPosition {
        x: px as i32,
        y: py as i32,
    }))
    .map_err(|e| e.to_string())
}

/// Keep the window where it is, just pulled fully on-screen.
fn clamp_current(win: &tauri::WebviewWindow, w: f64, h: f64) -> Result<(), String> {
    let (x, y, _) = logical_pos(win)?;
    clamp_to_monitor(win, x, y, w, h)
}

/// Shrink the floating card to a mini logo widget that stays on screen.
/// The minimum size is cleared first — it is larger than the widget.
/// The widget is centered on the card, which makes open→minimize an exact
/// round trip (expand centers the card on the logo), then pulled on-screen.
#[tauri::command]
fn shrink_action_center(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("action-center") {
        let s = win.scale_factor().map_err(|e| e.to_string())?;
        let pos = win.outer_position().map_err(|e| e.to_string())?;
        let size = win.outer_size().map_err(|e| e.to_string())?;
        let cx = pos.x as f64 / s + (size.width as f64 / s) / 2.0;
        let cy = pos.y as f64 / s + (size.height as f64 / s) / 2.0;
        win.set_min_size(None::<tauri::Size>).map_err(|e| e.to_string())?;
        win.set_size(tauri::Size::Logical(tauri::LogicalSize {
            width: CENTER_MINI,
            height: CENTER_MINI,
        }))
        .map_err(|e| e.to_string())?;
        let _ = clamp_to_monitor(
            &win,
            cx - CENTER_MINI / 2.0,
            cy - CENTER_MINI / 2.0,
            CENTER_MINI,
            CENTER_MINI,
        );
    }
    Ok(())
}

/// Restore the floating card from the mini logo widget. The card is
/// centered on the logo (so a corner-parked logo doesn't push it
/// off-screen) and clamped fully onto the monitor.
#[tauri::command]
fn expand_action_center(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("action-center") {
        let (lx, ly, _) = logical_pos(&win)?;
        restore_action_center_size(&win)?;
        let _ = clamp_to_monitor(
            &win,
            lx + CENTER_MINI / 2.0 - CENTER_FULL_W / 2.0,
            ly + CENTER_MINI / 2.0 - CENTER_FULL_H / 2.0,
            CENTER_FULL_W,
            CENTER_FULL_H,
        );
        let _ = win.set_focus();
    }
    Ok(())
}

/// Hide (don't destroy) the floating card — Esc / ✕. The hotkey, tray or
/// main window brings it straight back with its state intact.
#[tauri::command]
fn hide_action_center(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("action-center") {
        win.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Show the main Smriti window (used by the tray when it was hidden).
#[tauri::command]
fn show_main(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
    Ok(())
}

/// Quit the whole app (tray menu). Closing windows only hides them —
/// this is the deliberate way out so the backend isn't killed by accident.
#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

fn build_tray(app: &AppHandle) -> Result<(), String> {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::TrayIconBuilder;

    let icon = app
        .default_window_icon()
        .cloned()
        .or_else(|| {
            // Bundled fallback: icons/32x32.png next to Cargo.toml.
            tauri::image::Image::from_bytes(include_bytes!("../icons/32x32.png")).ok()
        })
        .ok_or_else(|| "no tray icon available".to_string())?;

    let center =
        MenuItem::with_id(app, "show-center", "Open Action Center", true, None::<&str>)
            .map_err(|e| e.to_string())?;
    let main =
        MenuItem::with_id(app, "show-main", "Show Smriti", true, None::<&str>)
            .map_err(|e| e.to_string())?;
    let quit =
        MenuItem::with_id(app, "quit", "Quit Smriti", true, None::<&str>)
            .map_err(|e| e.to_string())?;
    let menu = Menu::with_items(app, &[&center, &main, &quit])
        .map_err(|e| e.to_string())?;

    TrayIconBuilder::with_id("smriti-tray")
        .icon(icon)
        .menu(&menu)
        .tooltip("Smriti — Action Center (Ctrl+Shift+Space)")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show-center" => {
                let _ = open_action_center_inner(app);
            }
            "show-main" => {
                let _ = show_main(app.clone());
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            use tauri::tray::TrayIconEvent;
            if matches!(event, TrayIconEvent::Click { .. }) {
                let _ = toggle_action_center(tray.app_handle());
            }
        })
        .build(app)
        .map(|_| ())
        .map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .manage(BackendChild(Mutex::new(None)))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        let _ = toggle_action_center(app);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            extension_path,
            open_in_explorer,
            open_url,
            minimize_window,
            maximize_window,
            close_window,
            start_drag,
            open_action_center,
            hide_action_center,
            shrink_action_center,
            expand_action_center,
            show_main,
            quit_app
        ])
        // Independent lifecycle: the main window hides to the tray instead
        // of quitting (backend + floating card keep working). The floating
        // card keeps the default close behaviour. Quitting is deliberate
        // via the tray menu so the engine is never killed by accident.
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .setup(|app| {
            // Build marker in the shared log — proves which shell binary is
            // actually running (dev and installed builds share this file).
            log(app.handle(), "smriti shell build 2026-09-26-glass-tint");
            let _ = ensure_startup_permission(app.handle());

            // Resolve/spawn the engine BEFORE the window exists so the very
            // first page load already knows the right API base.
            let (port, failure) = match start_backend(app.handle()) {
                Ok(port) => (port, None),
                Err(err) => (PREFERRED_PORT, Some(err)),
            };
            if let Some(err) = &failure {
                log(app.handle(), &format!("ENGINE FAILED TO START: {err}"));
            }

            // Token file may not exist yet on a first-ever cold start (the
            // engine writes it during import); the UI probe loop retries, and
            // browsers can paste it on the unlock screen.
            let info = EngineInfo {
                port,
                token: read_local_token(app.handle()),
            };
            let init_script = init_script_for(&info);
            app.manage(info);
            if let Err(err) = build_tray(app.handle()) {
                log(app.handle(), &format!("tray unavailable: {err}"));
            }
            // OS-wide hotkey for the floating card — works even when every
            // Smriti window is hidden. A conflict only logs; the tray +
            // sidebar entry keep working as fallbacks.
            if let Err(err) = app
                .handle()
                .global_shortcut()
                .register("ctrl+shift+space")
            {
                log(
                    app.handle(),
                    &format!("global hotkey unavailable: {err}"),
                );
            }
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Smriti")
                .inner_size(1240.0, 820.0)
                .min_inner_size(940.0, 620.0)
                .center()
                .decorations(false)
                .initialization_script(&init_script)
                .build()?;

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building smriti")
        .run(|app_handle, event| {
            if let RunEvent::Exit = event {
                kill_backend(app_handle.state::<BackendChild>());
            }
        });
}
