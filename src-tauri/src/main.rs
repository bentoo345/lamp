// LAMP desktop shell: starts the bundled Node server, then opens and places the windows it asks for
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use serde_json::{json, Value};
use std::{io::{BufRead, BufReader, Write}, process::{Child, Command, Stdio}, sync::{atomic::{AtomicBool, AtomicU64, Ordering}, Mutex}, time::Duration};
use tauri::{AppHandle, Manager, Monitor, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_updater::UpdaterExt;

struct Server(Mutex<Option<Child>>);

const SPLASH: std::time::Duration = std::time::Duration::from_secs(4);

// macOS does not switch an app's Dock icon with light and dark mode, so LAMP does it while running
fn dock_icon(theme: tauri::Theme) {
    #[cfg(target_os = "macos")]
    {
        use objc2::{class, msg_send, rc::{Allocated, Retained}, runtime::AnyObject};
        let png: &[u8] = if theme == tauri::Theme::Dark { include_bytes!("../icon.png") } else { include_bytes!("../icon-light.png") };
        // only called on the main thread
        unsafe {
            let data: Retained<AnyObject> = msg_send![class!(NSData), dataWithBytes: png.as_ptr().cast::<std::ffi::c_void>(), length: png.len()];
            let blank: Allocated<AnyObject> = msg_send![class!(NSImage), alloc];
            let image: Option<Retained<AnyObject>> = msg_send![blank, initWithData: &*data];
            let ns: Retained<AnyObject> = msg_send![class!(NSApplication), sharedApplication];
            let _: () = msg_send![&*ns, setApplicationIconImage: image.as_deref()];
        }
    }
    #[cfg(not(target_os = "macos"))]
    let _ = theme;
}

fn match_dock_icon(app: &AppHandle) {
    let a = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(t) = a.webview_windows().values().next().and_then(|w| w.theme().ok()) { dock_icon(t); }
    });
}

fn close_splash(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("splash") { let _ = w.destroy(); }
}

fn open(app: &AppHandle, port: u64, label: &str, page: &str, on: Option<&Monitor>) -> bool {
    let Ok(url) = format!("http://127.0.0.1:{port}/{page}").parse() else { return false };
    let (main, lights) = (label == "main", label == "part-lights");
    let mut b = WebviewWindowBuilder::new(app, label, WebviewUrl::External(url))
        .title(if lights { "LAMP Lights" } else { "LAMP" })
        .initialization_script(include_str!("bridge.js"))
        .disable_drag_drop_handler() // file drops go to the page
        .accept_first_mouse(true);
    b = if main { b.inner_size(1400.0, 860.0).min_inner_size(1180.0, 640.0).visible(false) }
        else if lights { b.inner_size(1280.0, 800.0).min_inner_size(900.0, 600.0) }
        else { b.inner_size(960.0, 540.0) };
    if let Some(m) = on {
        let p = m.position().to_logical::<f64>(m.scale_factor());
        b = b.position(p.x, p.y);
    }
    let Ok(win) = b.build() else { return false };
    if on.is_some() { let _ = win.set_fullscreen(true); }
    let (app, label) = (app.clone(), label.to_string());
    win.on_window_event(move |e| {
        if let WindowEvent::ThemeChanged(t) = e { dock_icon(*t); return; }
        if !matches!(e, WindowEvent::Destroyed) { return; }
        if label == "main" { if !AGAIN.load(Ordering::Relaxed) { app.exit(0); } return; }
        if label.starts_with("part-") { return; }
        if let Some(m) = app.get_webview_window("main") {
            let (name, id) = match label.strip_prefix("screen-") { Some(id) => ("screen-closed", id), None => ("output-closed", "") };
            let _ = m.eval(&format!("window.__lamp&&__lamp({},{})", json!(name), json!(id)));
        }
    });
    true
}

// Cmd+R, from the menu bar. A page that answers starts again by itself. One that hangs never would, so its window is closed and opened again; the slides, the lights and the phones go on
static PORT: AtomicU64 = AtomicU64::new(0);
static AGAIN: AtomicBool = AtomicBool::new(false);
#[cfg(target_os = "macos")]
static ASKED: AtomicBool = AtomicBool::new(false);   // one press at a time
#[cfg(target_os = "macos")]
fn again(app: &AppHandle) {
    let all = app.webview_windows();
    let ours = |l: &str| l == "main" || l.starts_with("part-");
    let Some((label, w)) = all.iter().find(|(l, w)| ours(l) && w.is_focused().unwrap_or(false)).or_else(|| all.iter().find(|(l, _)| *l == "main")).map(|(l, w)| (l.clone(), w.clone())) else { return };
    if ASKED.swap(true, Ordering::Relaxed) { return; }
    let app = app.clone();
    std::thread::spawn(move || {
        let (tx, rx) = std::sync::mpsc::channel();
        let _ = w.eval_with_callback("1", move |_| { let _ = tx.send(()); });
        if rx.recv_timeout(Duration::from_millis(1500)).is_ok() { let _ = w.eval("window.Parts&&Parts.reload?Parts.reload():location.reload()"); ASKED.store(false, Ordering::Relaxed); return; }
        AGAIN.store(true, Ordering::Relaxed);
        let (at, size) = (w.outer_position(), w.inner_size());
        let _ = w.destroy();
        for _ in 0..40 { if app.get_webview_window(&label).is_none() { break; } std::thread::sleep(Duration::from_millis(50)); }
        let page = match label.strip_prefix("part-") { Some(id) => format!("{id}.html"), None => "operator.html#back".into() };
        open(&app, PORT.load(Ordering::Relaxed), &label, &page, None);
        if let Some(n) = app.get_webview_window(&label) {
            if let Ok(s) = size { let _ = n.set_size(s); }
            if let Ok(p) = at { let _ = n.set_position(p); }
            let _ = n.show(); let _ = n.set_focus();
        }
        AGAIN.store(false, Ordering::Relaxed); ASKED.store(false, Ordering::Relaxed);
    });
}
// macOS gives the keys to the page before the menu bar, and a page that hangs never hands them on: so LAMP looks at Cmd+R before the page does
#[cfg(target_os = "macos")]
fn watch_keys(app: &AppHandle) {
    use objc2::{class, msg_send, rc::Retained, runtime::AnyObject};
    let app = app.clone();
    let seen = block2::RcBlock::new(move |e: *mut AnyObject| -> *mut AnyObject {
        // only called on the main thread, with a key event
        let (flags, held, key): (usize, bool, Option<Retained<AnyObject>>) = unsafe { (msg_send![e, modifierFlags], msg_send![e, isARepeat], msg_send![e, charactersIgnoringModifiers]) };
        let r = key.is_some_and(|k| unsafe { let s: *const std::ffi::c_char = msg_send![&*k, UTF8String]; !s.is_null() && std::ffi::CStr::from_ptr(s).to_bytes() == b"r" });
        if flags & 0x1E_0000 != 0x10_0000 || !r { return e; }   // Command, without Shift, Control or Option
        if !held { again(&app); }
        std::ptr::null_mut()
    });
    let kept: Option<Retained<AnyObject>> = unsafe { msg_send![class!(NSEvent), addLocalMonitorForEventsMatchingMask: 1u64 << 10, handler: &*seen] };
    std::mem::forget(kept);   // for as long as LAMP runs
}

// The projector window was full screen when Desktop hid it
static WAS_FULL: AtomicBool = AtomicBool::new(false);

// Is the window still in a full-screen desktop of its own? macOS leaves it with an animation
#[cfg(target_os = "macos")]
fn in_space(app: &AppHandle, w: &tauri::WebviewWindow) -> bool {
    use objc2::{msg_send, runtime::AnyObject};
    let (tx, rx) = std::sync::mpsc::channel();
    let w = w.clone();
    let _ = app.run_on_main_thread(move || {
        let mask: usize = w.ns_window().map_or(0, |p| unsafe { msg_send![p.cast::<AnyObject>(), styleMask] });
        let _ = tx.send(mask & (1 << 14) != 0); // NSWindowStyleMaskFullScreen
    });
    rx.recv_timeout(Duration::from_secs(1)).unwrap_or(false)
}
#[cfg(not(target_os = "macos"))]
fn in_space(_: &AppHandle, _: &tauri::WebviewWindow) -> bool { false }

// A display that is not the main one and has no LAMP window on it
fn spare(app: &AppHandle) -> Option<Monitor> {
    let mut used: Vec<_> = app.primary_monitor().ok().flatten().map(|m| *m.position()).into_iter().collect();
    for (label, w) in app.webview_windows() {
        if label != "main" && !label.starts_with("part-") { if let Ok(Some(m)) = w.current_monitor() { used.push(*m.position()); } }
    }
    app.available_monitors().ok()?.into_iter().find(|m| !used.contains(m.position()))
}

fn run(app: &AppHandle, port: u64, cmd: &str, arg: &Value) -> Value {
    let id: String = arg.as_str().unwrap_or("").chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').collect();
    let screen = format!("screen-{id}");
    let toggle = |label: &str, page: String| -> Value {
        if let Some(w) = app.get_webview_window(label) { let _ = w.destroy(); return json!(false); }
        json!(open(app, port, label, &page, spare(app).as_ref()))
    };
    match cmd {
        "toggleOutput" => toggle("output", "output.html".into()),
        "toggleScreen" => toggle(&screen, format!("screen.html?id={id}")),
        "closeScreen" => { if let Some(w) = app.get_webview_window(&screen) { let _ = w.destroy(); } Value::Null }
        "openScreens" => json!(app.webview_windows().keys().filter_map(|l| l.strip_prefix("screen-").map(String::from)).collect::<Vec<_>>()),
        "setDesktop" => {
            let hide = arg.as_bool().unwrap_or(false);
            let Some(w) = app.get_webview_window("output") else { return json!(false) };
            if hide {
                // On a Mac a full-screen window has a desktop of its own, which stays black when the window is hidden: leave full screen first
                let full = cfg!(target_os = "macos") && w.is_fullscreen().unwrap_or(false);
                WAS_FULL.store(full, Ordering::Relaxed);
                if full {
                    let _ = w.set_fullscreen(false);
                    let began = std::time::Instant::now();
                    std::thread::sleep(Duration::from_millis(300));
                    while in_space(app, &w) && began.elapsed() < Duration::from_secs(4) { std::thread::sleep(Duration::from_millis(50)); }
                    std::thread::sleep(Duration::from_millis(400)); // macOS finishes its animation
                }
                let _ = w.hide();
            } else {
                let _ = w.show();
                if WAS_FULL.swap(false, Ordering::Relaxed) { let _ = w.set_fullscreen(true); }
                if let Some(m) = app.get_webview_window("main") { let _ = m.set_focus(); }
            }
            json!(hide)
        }
        #[cfg(target_os = "macos")]
        "setMenu" => {
            let (a, spec) = (app.clone(), serde_json::from_str::<Value>(arg.as_str().unwrap_or("")).unwrap_or(Value::Null));
            if spec.is_array() { let _ = app.run_on_main_thread(move || { if let Err(e) = menu(&a, &spec) { eprintln!("Menu bar: {e}"); } }); }
            Value::Null
        }
        // a part of LAMP (server/parts.js) in a window of its own, or that window in front if it is open
        "openPart" => {
            let mut a = arg.as_str().unwrap_or("").split(' ');
            let (id, page) = (a.next().unwrap_or(""), a.next().unwrap_or(""));
            let word = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_lowercase());
            if !word(id) || !page.strip_suffix(".html").is_some_and(word) { return json!(false); }
            let label = format!("part-{id}");
            if let Some(w) = app.get_webview_window(&label) { let _ = w.unminimize(); return json!(w.set_focus().is_ok()); }
            json!(open(app, port, &label, page, None))
        }
        // the main window in front, from a part that has a window of its own
        "front" => json!(app.get_webview_window("main").map(|w| { let _ = w.unminimize(); w.set_focus().is_ok() }).unwrap_or(false)),
        // Settings > General > Accessibility: the size of everything in the main window
        "setZoom" => {
            let z = arg.as_str().and_then(|s| s.parse::<f64>().ok()).unwrap_or(1.0).clamp(0.5, 2.0);
            json!(app.get_webview_window("main").map(|w| w.set_zoom(z).is_ok()).unwrap_or(false))
        }
        "checkUpdate" => { tauri::async_runtime::spawn(update(app.clone(), true)); Value::Null }
        "escape" => {
            for w in app.webview_windows().values() {
                if w.is_focused().unwrap_or(false) { let _ = w.set_fullscreen(false); }
            }
            Value::Null
        }
        "confirm" | "alert" => {
            let buttons = if cmd == "confirm" { MessageDialogButtons::OkCancel } else { MessageDialogButtons::Ok };
            json!(app.dialog().message(arg.as_str().unwrap_or("")).title("LAMP").buttons(buttons).blocking_show())
        }
        _ => Value::Null,
    }
}

// The Mac's menu bar, as public/menu.js describes it
#[cfg(target_os = "macos")]
fn menu(app: &AppHandle, spec: &Value) -> tauri::Result<()> {
    use tauri::menu::{AboutMetadata, Menu, MenuItemBuilder, PredefinedMenuItem as P, Submenu};
    let bar = Menu::new(app)?;
    for top in spec.as_array().into_iter().flatten() {
        let sub = Submenu::new(app, top["t"].as_str().unwrap_or(""), true)?;
        for x in top["items"].as_array().into_iter().flatten() {
            let t = x["t"].as_str();
            if let Some(id) = x["id"].as_str() {
                let mut b = MenuItemBuilder::with_id(id, t.unwrap_or(""));
                if let Some(k) = x["k"].as_str() { b = b.accelerator(k); }
                sub.append(&b.build(app)?)?;
                continue;
            }
            sub.append(&match x["p"].as_str().unwrap_or("") {
                "about" => P::about(app, t, Some(AboutMetadata {
                    name: Some("LAMP".into()), version: Some(app.package_info().version.to_string()),
                    copyright: Some("© 2026 Ben Too. Free software: GPL-3.0".into()), ..Default::default()
                }))?,
                "services" => P::services(app, t)?, "hide" => P::hide(app, t)?, "others" => P::hide_others(app, t)?, "all" => P::show_all(app, t)?, "quit" => P::quit(app, t)?,
                "undo" => P::undo(app, t)?, "redo" => P::redo(app, t)?, "cut" => P::cut(app, t)?, "copy" => P::copy(app, t)?, "paste" => P::paste(app, t)?, "select" => P::select_all(app, t)?,
                "min" => P::minimize(app, t)?, "max" => P::maximize(app, t)?, "full" => P::fullscreen(app, t)?,
                _ => P::separator(app)?,
            })?;
        }
        bar.append(&sub)?;
        match top["id"].as_str() { Some("window") => sub.set_as_windows_menu_for_nsapp()?, Some("help") => sub.set_as_help_menu_for_nsapp()?, _ => {} }
    }
    app.set_menu(bar)?;
    Ok(())
}

// Something in the menu bar was chosen: the main window does it
fn chosen(app: &AppHandle, id: &str) {
    if id == "update" { tauri::async_runtime::spawn(update(app.clone(), true)); return; }
    #[cfg(target_os = "macos")]
    if id == "reload" { again(app); return; }
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
        let _ = w.eval(&format!("window.__lamp&&__lamp('menu',{})", json!(id)));
    }
}

fn stop(app: &AppHandle) {
    if let Some(s) = app.try_state::<Server>() {
        if let Some(mut c) = s.0.lock().ok().and_then(|mut g| g.take()) { let _ = c.kill(); let _ = c.wait(); }
    }
}

// Offers a newer release at launch; the download is checked against the updater's public key
async fn update(app: AppHandle, asked: bool) {
    // At launch a failed check stays quiet; "Check for updates" always says what happened
    let say = |m: String| { if asked { app.dialog().message(m).title("LAMP update").blocking_show(); } };
    let updater = match app.updater() { Ok(u) => u, Err(e) => { say(format!("Updates are not set up in this copy.\n\n{e}")); return; } };
    let new = match updater.check().await {
        Ok(Some(n)) => n,
        Ok(None) => { say(format!("LAMP {} is the newest version.", app.package_info().version)); return; }
        Err(e) => { say(format!("Could not check for updates.\n\n{e}")); return; }
    };
    let ask = format!("LAMP {} is available. Install it now? LAMP will restart.", new.version);
    if !app.dialog().message(ask).title("LAMP update").buttons(MessageDialogButtons::OkCancel).blocking_show() { return; }
    let fail = |e: String| { app.dialog().message(format!("The update did not install.\n\n{e}")).title("LAMP update").blocking_show(); };
    let ui = app.clone();
    let progress = move |pct: i64| { if let Some(w) = ui.get_webview_window("main") { let _ = w.eval(&format!("window.__lampUpdate&&__lampUpdate({pct})")); } };
    progress(0);
    let (mut got, mut shown, show) = (0u64, 0i64, progress.clone());
    let done = new.download(move |n, total| {
        got += n as u64;
        let pct = total.map_or(0, |t| (got * 100 / t.max(1)).min(99) as i64);
        if pct != shown { shown = pct; show(pct); }
    }, || {}).await;
    let bytes = match done { Ok(b) => b, Err(e) => { progress(-1); fail(e.to_string()); return; } };
    progress(100);
    stop(&app); // Windows cannot replace a running node.exe
    match new.install(bytes) { Ok(()) => app.restart(), Err(e) => { fail(e.to_string()); app.exit(1); } }
}

fn start(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    // the loading window shows at once, while the server starts
    let began = std::time::Instant::now();
    WebviewWindowBuilder::new(app, "splash", WebviewUrl::App("index.html".into()))
        .title("LAMP").inner_size(420.0, 300.0).decorations(false).resizable(false).center().build()?;
    match_dock_icon(app);
    let res = app.path().resource_dir()?.join("payload");
    // Node cannot read Windows "\\?\" paths
    let res = std::path::PathBuf::from(res.to_string_lossy().trim_start_matches(r"\\?\").to_string());
    let data = app.path().config_dir()?.join("LAMP"); // same folder the Electron version used
    let mut c = Command::new(res.join(if cfg!(windows) { "node.exe" } else { "node" }));
    c.arg(res.join("app").join("desktop.js")).arg(data).stdin(Stdio::piped()).stdout(Stdio::piped());
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    let mut child = c.spawn()?;
    let (out, mut input) = (child.stdout.take().ok_or("no output")?, child.stdin.take().ok_or("no input")?);
    app.manage(Server(Mutex::new(Some(child))));
    let app = app.clone();
    std::thread::spawn(move || {
        let mut port = 0;
        for line in BufReader::new(out).lines().map_while(Result::ok) {
            let Some(msg) = line.strip_prefix("@@").and_then(|s| serde_json::from_str::<Value>(s).ok()) else { continue };
            match msg["cmd"].as_str().unwrap_or("") {
                "ready" => { port = msg["arg"].as_u64().unwrap_or(0); PORT.store(port, Ordering::Relaxed); open(&app, port, "main", "operator.html", None);
                    let a = app.clone();
                    std::thread::spawn(move || {
                        std::thread::sleep(SPLASH.saturating_sub(began.elapsed()));
                        if let Some(w) = a.get_webview_window("main") { let _ = w.show(); let _ = w.set_focus(); }
                        close_splash(&a);
                        match_dock_icon(&a);
                        tauri::async_runtime::spawn(update(a, false));
                    });
                }
                "fail" => {
                    close_splash(&app);
                    app.dialog().message(format!("Your library has not been changed.\n\n{}", msg["arg"].as_str().unwrap_or(""))).title("LAMP could not start").blocking_show();
                    app.exit(1);
                }
                cmd => {
                    let r = run(&app, port, cmd, &msg["arg"]);
                    let _ = writeln!(input, "{}", json!({ "id": msg["id"], "r": r }));
                }
            }
        }
        if port == 0 { app.exit(1); }
    });
    Ok(())
}

fn main() {
    let b = tauri::Builder::default();
    #[cfg(target_os = "macos")]   // only the Mac has this: a page that macOS ended, for want of memory or after a fault, starts again by itself
    let b = b.on_web_content_process_terminate(|w| { let _ = w.reload(); });
    b.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") { let _ = w.unminimize(); let _ = w.set_focus(); }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .on_menu_event(|app, e| chosen(app, e.id().as_ref()))
        .setup(|app| start(app.handle()))
        .build(tauri::generate_context!())
        .expect("LAMP could not start")
        .run(|app, e| {
            match e {
                RunEvent::Ready => {
                    match_dock_icon(app); // after Tauri sets its own icon in development
                    #[cfg(target_os = "macos")]
                    watch_keys(app);
                }
                RunEvent::Exit => stop(app),
                RunEvent::ExitRequested { api, .. } if AGAIN.load(Ordering::Relaxed) => api.prevent_exit(), // a window that hung is being opened again
                _ => {}
            }
        });
}
