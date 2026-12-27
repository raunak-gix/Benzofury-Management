export default function LightboxOverlay() {
  return (
    <>
        {/* Fullscreen Photo Lightbox */}
        <div id="lightbox-overlay" className="lightbox-overlay" role="dialog" aria-modal="true">
          <img id="lightbox-img" src="" alt="Season photo" />
          <div id="lightbox-caption" className="lightbox-caption"></div>
          <button id="lightbox-close" className="btn" type="button">Close</button>
        </div>
    </>
  );
}
