export default function ExportPreviewModal() {
  return (
    <>
        {/* Export PNG Preview & Mobile Save Modal */}
        <div id="export-preview-modal" className="cal-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="export-preview-title">
          <div className="cal-modal" style={{ maxWidth: '520px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
              <div>
                <h3 id="export-preview-title" style={{ fontSize: '15.5px', fontWeight: '900', color: '#f8fafc' }}>PNG Ready</h3>
                <p id="export-preview-hint" style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>Tap Share / Save, or press &amp; hold the image to save to Gallery.</p>
              </div>
              <button id="export-preview-close" className="tool-btn" type="button" style={{ height: '28px', padding: '0 10px' }}>&times;</button>
            </div>
            <img id="export-preview-img" className="export-preview-img" src="" alt="Exported PNG preview" />
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button id="export-preview-share" className="btn btn-primary" type="button" style={{ height: '36px', padding: '0 14px' }}>Share / Save</button>
              <button id="export-preview-download" className="tool-btn" type="button" style={{ height: '36px', padding: '0 14px' }}>Download PNG</button>
              <button id="export-preview-done" className="tool-btn" type="button" style={{ height: '36px', padding: '0 12px' }}>Close</button>
            </div>
          </div>
        </div>
    </>
  );
}
