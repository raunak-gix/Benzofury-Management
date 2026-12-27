export default function WhatsAppCardModal() {
  return (
    <>
        {/* ================= WHATSAPP MATCHDAY CARD MODAL (#7) ================= */}
        <div id="wa-modal" className="wa-modal-backdrop" role="dialog" aria-modal="true" aria-label="WhatsApp Matchday Card">
          <div className="wa-modal">
            <div className="wa-modal-head">
              <span className="wa-modal-title">WhatsApp Matchday Graphic (1080&times;1350)</span>
              <button id="wa-close-btn" className="ai-icon-btn" type="button" aria-label="Close">&times;</button>
            </div>
            <div className="profile-field">
              <label htmlFor="wa-opponent">Opponent</label>
              <input id="wa-opponent" className="profile-input" type="text" maxLength={40} placeholder="e.g. Jager" />
            </div>
            <div className="profile-grid-2">
              <div className="profile-field">
                <label htmlFor="wa-kickoff">Date &amp; Kickoff</label>
                <input id="wa-kickoff" className="profile-input" type="text" maxLength={40} placeholder="e.g. Sun, 4:00 PM" />
              </div>
              <div className="profile-field">
                <label htmlFor="wa-round">Round / Competition</label>
                <input id="wa-round" className="profile-input" type="text" maxLength={40} defaultValue="MSL 2027" />
              </div>
            </div>
            <div className="profile-field">
              <label htmlFor="wa-venue">Venue / Ground</label>
              <input id="wa-venue" className="profile-input" type="text" maxLength={50} placeholder="e.g. Main Football Ground" />
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: '1.45' }}>
              Exports a crisp portrait PNG with your <strong>Benzofury FC logo</strong>, active <strong>formation &amp; pitch XI</strong>, <strong>bench</strong>, <strong>coaching staff</strong>, and kickoff info — sized cleanly for WhatsApp.
            </div>
            <button id="wa-download-btn" className="btn wa-btn-green" type="button" style={{ height: '40px', justifyContent: 'center' }}>Download WhatsApp PNG</button>
          </div>
        </div>
    </>
  );
}
