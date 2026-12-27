export default function UsersModal() {
  return (
    <div id="users-modal" className="cal-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="users-modal-title">
      <div className="cal-modal users-modal-card">
        <div className="users-modal-head">
          <div>
            <h3 id="users-modal-title" style={{ fontSize: '16px', fontWeight: '900', color: '#f8fafc', margin: 0 }}>
              Team Access &amp; Roles
            </h3>
            <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', margin: '3px 0 0' }}>
              Admins can edit everything. Viewers get read-only access to the 7 public sections.
            </p>
          </div>
          <button id="users-modal-close" className="tool-btn" type="button" style={{ height: '28px', padding: '0 10px' }}>&times;</button>
        </div>

        <div id="users-modal-error" className="users-modal-error" role="alert"></div>
        <div id="users-modal-list" className="users-modal-list">
          <div className="users-modal-empty">Loading accounts...</div>
        </div>
      </div>
    </div>
  );
}
