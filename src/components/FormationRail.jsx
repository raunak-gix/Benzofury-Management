export default function FormationRail() {
  return (
    <>
          {/* ================= FORMATION PICKER RAIL ================= */}
          <section className="card formation-strip" aria-label="Formation Selector">
            <div className="cat-tabs-row">
              <div id="cat-tabs" className="cat-tabs"></div>
              <div className="kbd-hint">
                <span><kbd className="kbd">&larr;</kbd> <kbd className="kbd">&rarr;</kbd> Cycle</span>
                <span><kbd className="kbd">L</kbd> Links</span>
                <span><kbd className="kbd">Z</kbd> Zones</span>
                <span><kbd className="kbd">Esc</kbd> Cancel</span>
              </div>
            </div>
            <div id="formation-rail" className="formation-rail"></div>
          </section>
    </>
  );
}
