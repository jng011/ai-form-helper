chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== "CAPTURE_SCREENSHOT") return;

  (async () => {
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          mandatory: {
            chromeMediaSource: "desktop",
            chromeMediaSourceId: msg.streamId
          }
        },
        audio: false
      });

      const video = document.createElement("video");
      video.playsInline = true;
      video.srcObject = stream;

      await new Promise((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error("Video load failed"));
      });

      await video.play();

      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);

      sendResponse({ dataUrl });
    } catch (err) {
      sendResponse({ error: err?.message || "Capture failed" });
    } finally {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    }
  })();

  return true;
});
