export default function NotificationsModal() {
  return (
    <>
        {/* Mobile Notifications & Reminders Center */}
        <div id="notif-modal" className="cal-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="notif-modal-title">
          <div className="cal-modal" style={{ maxWidth: '460px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
              <div>
                <h3 id="notif-modal-title" style={{ fontSize: '16px', fontWeight: '900', color: '#f8fafc' }}>Notifications &amp; Reminders</h3>
                <p id="notif-perm-status" style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>Checking permission status...</p>
              </div>
              <button id="notif-modal-close" className="tool-btn" type="button" style={{ height: '28px', padding: '0 10px' }}>&times;</button>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button id="notif-enable-btn" className="btn btn-primary" type="button" style={{ height: '35px', padding: '0 14px', flex: '1' }}>Enable Notifications</button>
              <button id="notif-test-btn" className="tool-btn" type="button" style={{ height: '35px', padding: '0 12px' }}>Send Test Alert</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label className="notif-pref-row"><span><strong>Match &amp; Calendar Reminders</strong><br /><span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>1 hr before kickoff/events (works offline on Android APK)</span></span><input id="notif-pref-reminders" type="checkbox" /></label>
              <label className="notif-pref-row"><span><strong>Squad &amp; Availability Alerts</strong><br /><span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>When a player is marked FIT / INJURED / DOUBTFUL or edited</span></span><input id="notif-pref-players" type="checkbox" /></label>
              <label className="notif-pref-row"><span><strong>Lineup &amp; Board Updates</strong><br /><span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>When a teammate saves a formation or lineup</span></span><input id="notif-pref-board" type="checkbox" /></label>
              <label className="notif-pref-row"><span><strong>Practice Session Slides</strong><br /><span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>When someone saves a new training slide</span></span><input id="notif-pref-practice" type="checkbox" /></label>
              <label className="notif-pref-row"><span><strong>Calendar Changes</strong><br /><span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>When matches or dates are added/updated</span></span><input id="notif-pref-calendar" type="checkbox" /></label>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
              <span className="pb-title" style={{ fontSize: '11.5px' }}>Recent Alerts</span>
              <button id="notif-clear-btn" className="tool-btn" type="button" style={{ height: '24px', padding: '0 8px', fontSize: '10.5px' }}>Clear All</button>
            </div>
            <div id="notif-feed-list" style={{ display: 'flex', flexDirection: 'column', gap: '7px', maxHeight: '240px', overflowY: 'auto' }}></div>
          </div>
        </div>
    </>
  );
}
