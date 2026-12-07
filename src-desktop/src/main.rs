#![windows_subsystem = "windows"]

use base64::Engine;
use rust_embed::RustEmbed;
use std::borrow::Cow;
use tao::{
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    window::WindowBuilder,
};
use wry::{
    http::{header::CONTENT_TYPE, Request, Response},
    WebViewBuilder,
};

#[derive(RustEmbed)]
#[folder = "../dist"]
struct Assets;

fn serve_asset(request: Request<Vec<u8>>) -> Response<Cow<'static, [u8]>> {
    let raw_path = request.uri().path().trim_start_matches('/');
    let path = if raw_path.is_empty() { "index.html" } else { raw_path };

    match Assets::get(path) {
        Some(content) => {
            let mime = mime_guess::from_path(path).first_or_octet_stream();
            Response::builder()
                .status(200)
                .header(CONTENT_TYPE, mime.as_ref())
                .body(content.data)
                .unwrap()
        }
        None => match Assets::get("index.html") {
            Some(index) => Response::builder()
                .status(200)
                .header(CONTENT_TYPE, "text/html; charset=utf-8")
                .body(index.data)
                .unwrap(),
            None => Response::builder()
                .status(404)
                .body(Cow::Borrowed(b"Not Found" as &[u8]))
                .unwrap(),
        },
    }
}

fn handle_ipc(body: &str) {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(body) else {
        return;
    };
    if val.get("action").and_then(|v| v.as_str()) != Some("save") {
        return;
    }
    let Some(filename) = val.get("filename").and_then(|v| v.as_str()) else {
        return;
    };
    let Some(data_url) = val.get("dataUrl").and_then(|v| v.as_str()) else {
        return;
    };
    let Some((_, b64)) = data_url.split_once(",") else {
        return;
    };
    let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(b64) else {
        return;
    };

    let ext = if filename.ends_with(".jpg") || filename.ends_with(".jpeg") {
        "jpg"
    } else {
        "png"
    };

    if let Some(path) = rfd::FileDialog::new()
        .set_file_name(filename)
        .add_filter("Изображение", &[ext])
        .save_file()
    {
        let _ = std::fs::write(path, bytes);
    }
}

fn load_window_icon() -> Option<tao::window::Icon> {
    let bytes = include_bytes!("../icon.png");
    let decoder = png::Decoder::new(std::io::Cursor::new(bytes));
    let mut reader = decoder.read_info().ok()?;
    let mut buf = vec![0; reader.output_buffer_size()];
    let info = reader.next_frame(&mut buf).ok()?;
    buf.truncate(info.buffer_size());
    tao::window::Icon::from_rgba(buf, info.width, info.height).ok()
}

fn main() -> wry::Result<()> {
    let event_loop = EventLoop::new();
    let window = WindowBuilder::new()
        .with_title("Безумие — Генератор постеров для рейдов")
        .with_window_icon(load_window_icon())
        .with_inner_size(tao::dpi::LogicalSize::new(1360.0, 840.0))
        .build(&event_loop)
        .expect("Failed to create window");

    let _webview = WebViewBuilder::new()
        .with_custom_protocol("app".into(), |_webview_id, request| serve_asset(request))
        .with_ipc_handler(|req| {
            handle_ipc(req.body());
        })
        .with_url("app://localhost/")
        .build(&window)?;

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        if let Event::WindowEvent {
            event: WindowEvent::CloseRequested,
            ..
        } = event
        {
            *control_flow = ControlFlow::Exit;
        }
    });
}
