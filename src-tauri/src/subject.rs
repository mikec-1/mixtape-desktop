static HTTP: std::sync::LazyLock<reqwest::Client> = std::sync::LazyLock::new(|| {
    reqwest::Client::builder().timeout(std::time::Duration::from_secs(5)).build().unwrap_or_else(|_| reqwest::Client::new())
});

// Where the artist stands in their banner, 0 (left) to 1 (right), from Apple's on-device Vision: the faces if it finds any, else the people, else where the eye goes first.
// None elsewhere (or when it finds nobody), and the page falls back to reading the pixels itself.
#[tauri::command]
pub async fn subject_x(url: String) -> Option<f64> {
    if !url.starts_with("https://") {
        return None;
    }
    let bytes = HTTP.get(&url).send().await.ok()?.error_for_status().ok()?.bytes().await.ok()?.to_vec();
    tauri::async_runtime::spawn_blocking(move || find(&bytes)).await.ok()?
}

#[cfg(target_os = "macos")]
fn find(bytes: &[u8]) -> Option<f64> {
    use objc2::AnyThread;
    use objc2_foundation::{NSArray, NSData, NSDictionary};
    use objc2_vision::*;
    let handler = VNImageRequestHandler::initWithData_options(VNImageRequestHandler::alloc(), &NSData::with_bytes(bytes), &NSDictionary::new());
    let (faces, people, eye) = unsafe { (VNDetectFaceRectanglesRequest::new(), VNDetectHumanRectanglesRequest::new(), VNGenerateAttentionBasedSaliencyImageRequest::new()) };
    handler.performRequests_error(&NSArray::from_slice(&[faces.as_ref() as &VNRequest, people.as_ref(), eye.as_ref()])).ok()?;
    // The middle of everyone found, leaving out anyone under a quarter the size of the biggest (a face in the crowd behind).
    let middle = |boxes: Vec<(f64, f64, f64)>| {
        let big = boxes.iter().map(|b| b.2).fold(0.0, f64::max);
        let kept: Vec<_> = boxes.into_iter().filter(|b| b.2 >= big / 4.0).collect();
        (!kept.is_empty()).then(|| (kept.iter().map(|b| b.0).fold(1.0, f64::min) + kept.iter().map(|b| b.1).fold(0.0, f64::max)) / 2.0)
    };
    let read = |r: Option<objc2::rc::Retained<NSArray<VNDetectedObjectObservation>>>| r.map(|a| a.iter().map(|o| { let b = unsafe { o.boundingBox() }; (b.origin.x, b.origin.x + b.size.width, b.size.width * b.size.height) }).collect()).unwrap_or_default();
    unsafe {
        middle(read(faces.results().map(|a| objc2::rc::Retained::cast_unchecked(a))))
            .or_else(|| middle(read(people.results().map(|a| objc2::rc::Retained::cast_unchecked(a)))))
            .or_else(|| middle(read(eye.results().and_then(|r| r.firstObject()).and_then(|o| o.salientObjects()).map(|a| objc2::rc::Retained::cast_unchecked(a)))))
    }
}

#[cfg(not(target_os = "macos"))]
fn find(_: &[u8]) -> Option<f64> { None }
